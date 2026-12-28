import { Router, Request, Response } from "express";
import mongoose from "mongoose";
import { createClient } from "redis";

/**
 * Kiểm tra sức khoẻ THẬT của backend.
 *
 * Vì sao cần: trước đây cách duy nhất để biết backend còn sống là gọi
 * `/api/cameras/health`. Endpoint đó lại đi hỏi máy chủ AI dò từng camera, mất
 * tới 5 giây khi bộ đệm nguội — quá thời gian chờ của mọi công cụ giám sát, nên
 * một backend hoàn toàn khoẻ mạnh bị báo là đã chết. Ngày 15/8 tôi đã chẩn đoán
 * nhầm đúng theo kiểu đó.
 *
 * Endpoint này chỉ kiểm tra những phụ thuộc mà backend TỰ chịu trách nhiệm —
 * MongoDB và Redis — và phải luôn trả lời dưới 100 ms. Tình trạng camera là việc
 * của máy chủ AI, thuộc một endpoint khác.
 *
 * Trả 200 khi dùng được, 503 khi không. Công cụ giám sát chỉ cần đọc mã trạng
 * thái; phần thân giúp con người biết bộ phận nào hỏng.
 */
const healthRouter: Router = Router();

const MONGO_STATES: Record<number, string> = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
};

let redisProbe: ReturnType<typeof createClient> | null = null;

async function checkRedis(): Promise<{ ok: boolean; detail: string }> {
    try {
        if (!redisProbe) {
            redisProbe = createClient({ url: process.env.REDIS_URL || "redis://127.0.0.1:6379" });
            redisProbe.on("error", () => {
                /* nuốt ở đây, kết quả ping bên dưới mới là thứ quyết định */
            });
        }
        if (!redisProbe.isOpen) await redisProbe.connect();
        const pong = await redisProbe.ping();
        return { ok: pong === "PONG", detail: pong };
    } catch (e: any) {
        return { ok: false, detail: e?.message || "không kết nối được" };
    }
}

healthRouter.get("/", async (_req: Request, res: Response) => {
    const started = Date.now();

    const mongoState = mongoose.connection.readyState;
    const mongo = {
        ok: mongoState === 1,
        detail: MONGO_STATES[mongoState] ?? String(mongoState),
    };

    const redis = await checkRedis();

    // Chỉ những phụ thuộc BẮT BUỘC mới quyết định trạng thái chung. Redis hỏng thì
    // luồng xem trực tiếp mất, nhưng API dữ liệu vẫn dùng được — nên hạ xuống mức
    // "degraded" thay vì báo chết hẳn.
    const healthy = mongo.ok;
    const degraded = healthy && !redis.ok;

    res.status(healthy ? 200 : 503).json({
        status: !healthy ? "down" : degraded ? "degraded" : "ok",
        uptime_seconds: Math.round(process.uptime()),
        checks: { mongo, redis },
        response_ms: Date.now() - started,
    });
});

export default healthRouter;
