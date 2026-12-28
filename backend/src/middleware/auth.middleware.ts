import jwt from "jsonwebtoken";
import { NextFunction, Request, Response } from "express";

import { validateEnv } from "../config/env.config";

import UnAuthenticatedError from "../errors/unauthenticated.error";
import ForbiddenError from "../errors/forbidden.error";
import NotFoundError from "../errors/not-found.error";

import { IUser } from "../interfaces/user.interface";
import { IRole } from "../interfaces/role.interface";
import { IPermission } from "../interfaces/permission.interface";

import { PermissionService } from "../services/permission.service";
import { UserRepository } from "../repositories/user.repository";

import { extractTokenFromHeader } from "../utils/util";
import { UserDataType } from "../types/express";
import { isTokenBlocked } from "../utils/token-cache";

const userRepository = new UserRepository();

// Tài khoản + vai trò đọc từ CSDL, giữ 15 giây. Từ 11/12/2026 MỌI lệnh gọi API
// (trừ phần công khai) đều qua đây — trang Xem camera hỏi lời chào mỗi giây —
// nên không thể mỗi lần một truy vấn populate vai trò. Đổi vai trò hay khoá tài
// khoản thì tối đa 15 giây sau có hiệu lực.
const BO_NHO_MS = 15_000;
type NguoiDung = Awaited<ReturnType<UserRepository["findExtendedUserById"]>>;
const boNhoNguoiDung = new Map<string, { luc: number; user: NguoiDung }>();
const layNguoiDung = async (userId: string): Promise<NguoiDung> => {
    const daCo = boNhoNguoiDung.get(userId);
    if (daCo && Date.now() - daCo.luc < BO_NHO_MS) return daCo.user;
    const user = await userRepository.findExtendedUserById(userId);
    if (boNhoNguoiDung.size > 500) boNhoNguoiDung.clear();
    boNhoNguoiDung.set(userId, { luc: Date.now(), user });
    return user;
};

export const authMiddleware = async (
    req: Request,
    res: Response,
    next: NextFunction
) => {
    // Đã xác thực bằng khoá nội bộ ở chinhSachTruyCap (máy AI, script trên máy này).
    if ((req as any).dichVuNoiBo) return next();

    const jwtconfig = validateEnv()?.jwtconfig;
    const token = extractTokenFromHeader(req);
    if (!token) {
        return next(
            new UnAuthenticatedError(
                "Something went wrong when extracting tokens. Did you forget Bearer?"
            )
        );
    }
    
    const tokenBlocked = await isTokenBlocked(token as string);
    if (tokenBlocked) {
        return next(new ForbiddenError("Token expires"));
    }

    try {
        const payload = jwt.verify(
            token as string,
            jwtconfig?.accessSecret as string
        ) as any;

        const user = await layNguoiDung(String(payload.userId));

        if (!user) {
            return next(new UnAuthenticatedError("User not found"));
        }
        // Tài khoản đã bị khoá trên trang Người dùng: token cũ hết tác dụng luôn,
        // không đợi tới lúc hết hạn.
        if (user.status === false) {
            return next(new ForbiddenError("Account disabled"));
        }

        req.userData = {
            userId: payload?.userId,
            username: user.username,
            detail_user: user.detail_user,
        };

        const hasGrantAll = user?.roles.some((role: IRole) => role.grantAll);
        if (hasGrantAll) {
            req.userData.grantAll = true;
        } else {
            req.userData.permissions = new Set(
                user?.roles.flatMap((role) =>
                    role.permissions.map((permission) => permission.name)
                )
            );
        }

        next();
    } catch (err) {
        next(
            new UnAuthenticatedError(
                "Something went wrong when verifying tokens"
            )
        );
    }
};
