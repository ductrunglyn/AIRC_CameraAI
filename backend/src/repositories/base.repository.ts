import {
    FilterQuery,
    UpdateQuery,
    Model,
    PopulateOptions,
    ClientSession,
    QueryOptions,
} from "mongoose";

export class BaseRepository<T> {
    protected readonly model: Model<T>;

    constructor(model: Model<T>) {
        this.model = model;
    }

    // Tìm tất cả tài liệu với tùy chọn phân trang và populate
    findAll(
        filter: FilterQuery<T> = {},
        page?: number,
        limit?: number,
        populateOptions?: PopulateOptions | PopulateOptions[]
    ) {
        const query = this.model
            .find(filter)
            .populate({
                path: "createdBy",
                select: "id username",
                strictPopulate: false,
            })
            .populate({
                path: "updatedBy",
                select: "id username",
                strictPopulate: false,
            });

        // Thêm populate nếu có
        if (populateOptions) {
            query.populate(populateOptions);
        }

        // Mới nhất lên trang 1.
        //
        // Trước đây không sắp xếp gì cả, MongoDB trả về theo thứ tự tự nhiên tức
        // gần đúng thứ tự chèn vào — bản ghi cũ nhất nằm trang 1, bản ghi vừa
        // sinh ra nằm tận trang 151. Mọi trang danh sách đều dùng findAll nên sửa
        // ở đây là đổi được cho toàn hệ thống.
        //
        // Sắp theo _id chứ không theo created_at: ObjectId đã chứa sẵn mốc thời
        // gian tạo, luôn tồn tại (kể cả collection không bật timestamps), luôn duy
        // nhất — nên thứ tự ổn định, không có hai bản ghi "bằng điểm" nhảy qua lại
        // giữa các trang. Và _id có sẵn chỉ mục, không tốn thêm gì.
        query.sort({ _id: -1 });

        // Xử lý phân trang
        if (page && limit) {
            const startIndex = (page - 1) * limit;
            query.skip(startIndex).limit(limit);
        }

        return query;
    }

    // Tìm một tài liệu theo ID với tùy chọn populate
    findById(
        id: string,
        populateOptions?: PopulateOptions | PopulateOptions[]
    ) {
        const query = this.model.findById(id);
        if (populateOptions) {
            query.populate(populateOptions);
        }
        return query;
    }

    findByIds(ids: string[]) {
        const query = this.model.find({ _id: { $in: ids } });
        return query;
    }

    find(query: FilterQuery<T>, options: QueryOptions = { lean: true }) {
        return this.model.findOne(query, {}, options);
    }

    create(data: Partial<T>) {
        return this.model.create(data);
    }

    createWithTransaction(data: Partial<T>, session: ClientSession) {
        return this.model.create([data], { session });
    }

    createMany(data: Partial<T>[], session?: ClientSession) {
        return this.model.insertMany(data, { session });
    }

    updateById(id: string, update: UpdateQuery<T>, session?: ClientSession) {
        return this.model.findByIdAndUpdate(id, update, {
            new: true,
            session,
        });
    }

    updateByIds(
        ids: string[],
        update: UpdateQuery<T>,
        session?: ClientSession
    ) {
        return this.model.updateMany({ _id: { $in: ids } }, update, {
            session,
        });
    }

    deleteById(id: string, session?: ClientSession) {
        return this.model.deleteOne({ _id: id }, { session });
    }

    count(filter: FilterQuery<T> = {}) {
        return this.model.countDocuments(filter);
    }
}
