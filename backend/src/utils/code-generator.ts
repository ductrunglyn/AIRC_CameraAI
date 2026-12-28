import { Model } from "mongoose";

/**
 * Sinh mã tuần tự cho các thực thể: PER001, CAM002, LOC003…
 *
 * Vì sao cần: `video_code` vốn đã được tự sinh (`VID-A1B2C3D4`), nhưng mã người,
 * camera, địa điểm, hành vi, mức độ, chức vụ thì bắt người dùng gõ tay — dù chúng
 * đều là `unique: true`. Người dùng phải tự nhớ mã cuối cùng đã dùng là gì, tự
 * tránh trùng, và nhận lỗi "đã tồn tại" khi đoán sai. Đó là việc của máy.
 *
 * Chọn kiểu tuần tự thay vì mã ngẫu nhiên vì dữ liệu sẵn có đang dùng PER001,
 * CAM001, LOC002 — người vận hành đọc và gọi tên theo mã này, nên giữ nguyên dạng
 * quen thuộc quan trọng hơn là sinh mã ngẫu nhiên cho tiện lập trình.
 *
 * Về tranh chấp khi tạo đồng thời: hai yêu cầu cùng lúc có thể cùng đọc ra số lớn
 * nhất và cùng đề xuất một mã. Ta KHÔNG khoá bảng — chỉ số duy nhất ở tầng cơ sở
 * dữ liệu mới là chốt chặn thật. Người gọi bắt lỗi trùng khoá rồi gọi lại hàm này;
 * xem `withGeneratedCode` bên dưới.
 */
export async function nextCode(
    model: Model<any>,
    field: string,
    prefix: string,
    width = 3
): Promise<string> {
    // Chỉ xét những mã đúng dạng PREFIX + chữ số. Mã do người dùng nhập tay từ
    // trước có thể ở dạng khác (vd. "001202031301") — bỏ qua để không suy ra một
    // số kế tiếp vô nghĩa.
    const pattern = new RegExp(`^${prefix}\\d+$`);
    const rows = await model
        .find({ [field]: { $regex: pattern } }, { [field]: 1, _id: 0 })
        .lean();

    let max = 0;
    for (const row of rows) {
        const value = String((row as any)[field] ?? "");
        const num = parseInt(value.slice(prefix.length), 10);
        if (!Number.isNaN(num) && num > max) max = num;
    }

    return `${prefix}${String(max + 1).padStart(width, "0")}`;
}

/**
 * Chạy `create` với mã tự sinh, thử lại khi đụng chỉ số duy nhất.
 *
 * Lý do có vòng thử lại: giữa lúc đọc số lớn nhất và lúc ghi, một yêu cầu khác có
 * thể đã chiếm mất mã đó. Cơ sở dữ liệu sẽ từ chối với mã lỗi 11000; ta chỉ cần
 * tính lại mã mới rồi ghi lại, thay vì ném lỗi "mã đã tồn tại" ra cho người dùng
 * vốn còn không biết mã đó từ đâu ra.
 */
export async function withGeneratedCode<T>(
    model: Model<any>,
    field: string,
    prefix: string,
    create: (code: string) => Promise<T>,
    attempts = 5
): Promise<T> {
    let lastError: any;
    for (let i = 0; i < attempts; i++) {
        const code = await nextCode(model, field, prefix);
        try {
            return await create(code);
        } catch (e: any) {
            const duplicate = e?.code === 11000 && JSON.stringify(e?.keyPattern ?? {}).includes(field);
            if (!duplicate) throw e;
            lastError = e;
        }
    }
    throw lastError;
}
