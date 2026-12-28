import { Schema, model } from "mongoose";
import { IDetailUser, IUser } from "../interfaces/user.interface";

const detailSchema = new Schema<IDetailUser>(
    {
        user_code: { type: String, required: [true, "User code is required"] },
        name: { type: String, required: [true, "Name is required"] },
        avatar: { type: String, default: null },
        birth_date: { type: Date, required: [true, "Birth date is required"] },
        address: { type: String, required: [true, "Address is required"] },
        gender: {
            type: String,
            enum: ["Male", "Female", "Other"],
            required: [true, "Gender is required"],
        },
    },
    { _id: false }
);

const userSchema = new Schema<IUser>(
    {
        username: {
            type: String,
            required: [true, "Username is required"],
            unique: true,
        },
        password: {
            type: String,
            required: [true, "Password is required"],
            select: false,
        },
        roles: [{ type: Schema.Types.ObjectId, ref: "Role" }],
        createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        updatedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
        status: { type: Boolean, default: true },
        // Bản cũ: MỘT token/tài khoản — mỗi lần đăng nhập (ở bất kỳ máy nào) ghi đè và
        // đá văng mọi phiên khác. Giữ lại để đọc token đã cấp trước 21/10/2026.
        refreshToken: { type: String, default: null, select: false },
        // Mỗi phiên đăng nhập một token (tối đa MAX_PHIEN trong user.repository.ts).
        refreshTokens: { type: [String], default: [], select: false },
        detail_user: { type: detailSchema, required: true },
    },
    { 
        timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
        versionKey: false
    }
);

export const UserModel = model<IUser>("User", userSchema);
