// bcrypt NATIVE, không phải bcryptjs.
//
// Chi phí CPU của hai thư viện gần như y hệt (đo 27/8/2026: 58,4ms so với 59ms
// mỗi lần so khớp, cost 10). Khác biệt nằm ở CHỖ CHẠY:
//
//   · bcryptjs viết thuần JavaScript -> chạy trên chính luồng chính của Node.
//     Trong lúc nó băm, máy chủ không làm được gì khác. Đo được: 17 lượt đăng
//     nhập/giây dù có bao nhiêu người cùng gọi, và người chỉ đang XEM trang cũng
//     phải chờ tới 15 giây vì kết nối mới xếp hàng phía sau.
//   · bcrypt native đẩy việc băm sang bể luồng của libuv -> luồng chính rảnh để
//     phục vụ người khác, và nhiều lượt băm chạy song song thật.
//
// Định dạng hash tương thích hai chiều ($2a$ và $2b$), đã kiểm chứng, nên mật
// khẩu cũ trong CSDL vẫn đăng nhập được bình thường.
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";

import { validateEnv } from "../config/env.config";
import ForbiddenError from "../errors/forbidden.error";
import NotFoundError from "../errors/not-found.error";
import BadRequestError from "../errors/bad-request.error";
import { IRole } from "../interfaces/role.interface";
import { UserRepository } from "../repositories/user.repository";
import { signJwt } from "../utils/jwt";
import { addTokenToBlockList } from "../utils/token-cache";
import { Types } from "mongoose";
import { randomUUID } from "crypto";

export class AuthService {
    private readonly userRepository: UserRepository;
    private readonly accessSecret: string;
    private readonly accessExpiration: string;
    private readonly refreshAccessSecret: string;
    private readonly refreshAccessExpiration: string;

    constructor() {
        this.userRepository = new UserRepository();
        const envConfig = validateEnv()?.jwtconfig || {};
        this.accessSecret = envConfig.accessSecret;
        this.accessExpiration = envConfig.accessExpiration;
        this.refreshAccessSecret = envConfig.refreshAccessSecret;
        this.refreshAccessExpiration = envConfig.refreshAccessExpiration;
    }

    private generateTokens(userId: string | Types.ObjectId) {
        const accessToken = signJwt({ userId }, this.accessSecret, {
            expiresIn: this.accessExpiration,
        });

        // `sid` cho mỗi phiên một token riêng: hai lần đăng nhập trong cùng một giây
        // (cùng iat) sẽ ra hai token y hệt nhau nếu chỉ có userId.
        const refreshToken = signJwt({ userId, sid: randomUUID() }, this.refreshAccessSecret, {
            expiresIn: this.refreshAccessExpiration,
        });

        return { accessToken, refreshToken };
    }

    refreshToken = async (refreshToken: string) => {
        try {
            jwt.verify(refreshToken, this.refreshAccessSecret);
        } catch {
            // Hỏng hoặc hết hạn (7 ngày): 403 như token đã bị thay, không phải lỗi máy chủ 500.
            throw new ForbiddenError("Invalid refresh token");
        }

        const user = await this.userRepository.findUserByRefreshToken(
            refreshToken
        );
        if (!user) {
            throw new ForbiddenError("Invalid refresh token");
        }

        const { accessToken, refreshToken: newRefreshToken } =
            this.generateTokens(user._id);
        await this.userRepository.replaceUserRefreshToken(
            user._id.toString(),
            refreshToken,
            newRefreshToken
        );

        return { accessToken, newRefreshToken };
    };

    login = async (username: string, password: string) => {
        const user = await this.userRepository.findExtendedUserByUsername(
            username,
            true,
            true
        );

        if (!user) {
            throw new ForbiddenError("User does not exist");
        }

        const match = await bcrypt.compare(password, user.password);
        if (!match) {
            throw new ForbiddenError("Invalid credentials");
        }

        const { accessToken, refreshToken } = this.generateTokens(user._id);
        await this.userRepository.addUserRefreshToken(
            user._id.toString(),
            refreshToken
        );

        return {
            userData: {
                _id: user._id,
                username: user.username,
                detail_user: user.detail_user,
                grantAll: user.roles.some((role: IRole) => role.grantAll),
                permissions: Array.from(
                    new Set(
                        user.roles.flatMap((role) =>
                            role.permissions.map((perm) => perm.name)
                        )
                    )
                ),
            },
            accessToken,
            refreshToken,
        };
    };

    logout = async (token: string | boolean, refreshToken: string) => {
        try {
            let userId: any;
            if (token) {
                await addTokenToBlockList(
                    token as string,
                    validateEnv()?.jwtconfig?.accessExpiration as string
                );
                const payload = jwt.verify(
                    token as string,
                    this.accessSecret
                ) as any;
                userId = payload.userId;
            }

            if (refreshToken) {
                await addTokenToBlockList(
                    refreshToken,
                    validateEnv()?.jwtconfig?.refreshAccessExpiration as string
                );
                const payload = jwt.verify(
                    refreshToken,
                    this.refreshAccessSecret
                ) as any;
                userId = payload.userId;
            }
            if (userId && refreshToken) {
                await this.userRepository.removeUserRefreshToken(userId, refreshToken);
            }
        } catch (error) {
            throw new BadRequestError("Invalid token");
        }
    };

    changePassword = async (
        userId: any,
        oldPassword: string,
        newPassword: string
    ) => {
        const user = await this.userRepository.findUserWithPasswordById(userId);

        if (!user) {
            throw new NotFoundError("User not found");
        }

        const match = await bcrypt.compare(oldPassword, user.password);

        if (!match) {
            throw new BadRequestError("Incorrect password");
        }

        // Generate a new hashed password
        const salt = await bcrypt.genSalt(10);
        const hashPassword = await bcrypt.hash(newPassword, salt);

        await this.userRepository.updateById(userId, {
            password: hashPassword,
            updatedBy: userId,
        });

        return true;
    };

    checkPassword = async (userId: any, password: string) => {
        const user = await this.userRepository.findUserWithPasswordById(userId);

        if (!user) {
            throw new NotFoundError("User not found");
        }

        const match = await bcrypt.compare(password, user.password);

        if (!match) {
            throw new BadRequestError("Incorrect password");
        }
    };

    changeAvatar = async (userId: any, avatar: string) => {
        await this.userRepository.updateById(userId, {
            detail_user: { avatar },
            updatedBy: userId,
        });
    };
}
