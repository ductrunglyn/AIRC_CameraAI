import { FilterQuery } from "mongoose";
import { IUser } from "../interfaces/user.interface";
import { UserModel } from "../models/user.model";
import { BaseRepository } from "./base.repository";

// Số phiên đăng nhập đồng thời tối đa mỗi tài khoản (máy, trình duyệt).
const MAX_PHIEN = 10;

export class UserRepository extends BaseRepository<IUser> {
    constructor() {
        super(UserModel);
    }

    override findAll(
        filter?: FilterQuery<IUser>,
        page?: number,
        limit?: number
    ) {
        return super.findAll(filter, page, limit, {
            path: "roles",
            select: "id name",
        });
    }

    findUserWithPasswordById(id: string) {
        return UserModel.findById(id).select("+password");
    }

    private findExtendedUser(
        filter: FilterQuery<IUser>,
        includePassword: boolean,
        activeOnly: boolean
    ) {
        const match = activeOnly ? { status: true } : {};
        const options = includePassword ? { select: "+password" } : {};
        return UserModel.findOne(filter, {}, options).populate({
            path: "roles",
            match,
            populate: {
                path: "permissions",
                match,
            },
        });
    }

    findExtendedUserById(
        id: string,
        includePassword: boolean = false,
        activeOnly: boolean = false
    ) {
        return this.findExtendedUser({ _id: id }, includePassword, activeOnly);
    }

    findExtendedUserByUsername(
        username: string,
        includePassword: boolean = false,
        activeOnly: boolean = false
    ) {
        return this.findExtendedUser({ username }, includePassword, activeOnly);
    }

    findUserByUsername(username: string) {
        return UserModel.findOne({ username });
    }

    /**
     * Refresh token theo PHIÊN (21/10/2026). Trước đây mỗi tài khoản chỉ giữ một token,
     * đăng nhập ở máy khác là ghi đè: phiên đang mở hết hạn token truy cập (60 phút) thì
     * không làm mới được nữa, trang nào bắt đăng nhập cũng báo lỗi. Giờ mỗi lần đăng
     * nhập thêm một phiên, giữ MAX_PHIEN phiên gần nhất.
     */
    findUserByRefreshToken(refreshToken: string) {
        return UserModel.findOne({ status: true, $or: [{ refreshTokens: refreshToken }, { refreshToken }] });
    }

    /** Đăng nhập: thêm một phiên. */
    addUserRefreshToken(id: string, refreshToken: string) {
        return UserModel.findByIdAndUpdate(
            id,
            { $push: { refreshTokens: { $each: [refreshToken], $slice: -MAX_PHIEN } } },
            { timestamps: false }
        );
    }

    /** Làm mới: đổi token của ĐÚNG phiên đó, các phiên khác giữ nguyên. */
    async replaceUserRefreshToken(id: string, oldToken: string, newToken: string) {
        const r = await UserModel.updateOne({ _id: id, refreshTokens: oldToken }, { $set: { "refreshTokens.$": newToken } }, { timestamps: false });
        if (r.matchedCount === 0) {
            // Token cấp theo cách cũ (trường refreshToken): chuyển sang danh sách phiên.
            await UserModel.updateOne({ _id: id }, { $unset: { refreshToken: 1 } }, { timestamps: false });
            await this.addUserRefreshToken(id, newToken);
        }
    }

    /** Đăng xuất: chỉ bỏ phiên này. */
    async removeUserRefreshToken(id: string, refreshToken: string) {
        await UserModel.updateOne({ _id: id }, { $pull: { refreshTokens: refreshToken } }, { timestamps: false });
        await UserModel.updateOne({ _id: id, refreshToken }, { $unset: { refreshToken: 1 } }, { timestamps: false });
    }
}
