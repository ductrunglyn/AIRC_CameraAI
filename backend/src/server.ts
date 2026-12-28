import express, { Express } from "express";
import { Server, createServer } from "http";
import { logger } from "./config/logger";
import { validateEnv } from "./config/env.config";
import mongoose from "mongoose";
import { bootstrap } from "./bootstrap";

let isShuttingDown = false; // Prevent multiple shutdown calls

/**
 * In nguyên nhân sập ra stderr NGAY LẬP TỨC, đồng bộ.
 *
 * Vì sao không dùng logger: winston ghi bất đồng bộ và `logger.error(msg, err)`
 * không trải ngăn xếp của Error ra. Tiến trình thoát trước khi winston kịp ghi
 * xong, nên nhật ký vận hành chỉ còn đúng dòng "app crashed" trống trơn. Ngày
 * 14-15/8 backend sập ba lần và cả ba lần đều không truy được nguyên nhân.
 *
 * process.stderr.write là đồng bộ với tệp và ống dẫn, nên chắc chắn ra được nhật
 * ký trước khi tiến trình chết.
 */
const reportFatal = (label: string, error: unknown) => {
    const line = "=".repeat(78);
    const err = error instanceof Error ? error : new Error(String(error));
    process.stderr.write(
        `\n${line}\n` +
        `LOI NGHIEM TRONG (${label}) luc ${new Date().toISOString()}\n` +
        `${line}\n` +
        `${err.name}: ${err.message}\n` +
        `${err.stack ?? "(khong co ngan xep loi)"}\n` +
        `${line}\n\n`
    );
    try {
        logger.error(`Fatal (${label}): ${err.message}`, { stack: err.stack });
    } catch {
        /* winston hỏng thì stderr ở trên đã đủ */
    }
};

// Exit handler to gracefully shut down the server
// `code` mặc định 0 cho lần dừng có chủ ý; đường lỗi PHẢI truyền mã khác 0.
const exitHandler = async (server: Server | null, code = 0) => {
    if (isShuttingDown) return;
    isShuttingDown = true;

    try {
        if (server) {
            await new Promise<void>((resolve) => server.close(() => resolve()));
            logger.info("HTTP server closed");
        }
        await mongoose.connection.close();
        logger.info("Database connection closed");
        process.exit(code);
    } catch (error) {
        reportFatal("shutdown", error);
        process.exit(1);
    }
};

// Error handler for unexpected exceptions or rejections
const unExpectedErrorHandler = (server: Server, label: string) => {
    return (error: Error) => {
        reportFatal(label, error);
        // Thoát với mã 1. Trước đây đường này gọi exitHandler() mặc định mã 0,
        // nghĩa là một lần SẬP trông y hệt một lần dừng có chủ ý — script giám sát
        // và nodemon --exitcrash đều không phân biệt được.
        exitHandler(server, 1);
    };
};

const startServer = async () => {
    const app: Express = express();

    // CỐ Ý KHÔNG đặt `app.set("trust proxy", ...)`.
    //
    // Cần biết địa chỉ IP thật của người dùng để giới hạn tần suất đăng nhập —
    // qua tunnel thì req.ip của mọi người đều là 127.0.0.1. Nhưng bật trust proxy
    // ở mức ứng dụng bắt Express phân tích header proxy trên MỌI request, kể cả
    // hàng nghìn lượt đọc chẳng cần tới nó.
    //
    // Đo ngày 27/8/2026, 500 người đồng thời duyệt trang:
    //     bật  -> 584 req/s, 11,5% lỗi kết nối
    //     tắt  -> 881 req/s, 0% lỗi
    // Tức là trả 30% năng suất của toàn hệ thống để phục vụ một endpoint hiếm khi
    // được gọi. Không đáng.
    //
    // Thay vào đó, phần giới hạn tần suất tự đọc header ở ĐÚNG route đăng nhập —
    // xem middleware/rate-limit.middleware.ts.

    // Initialize app configurations
    await bootstrap(app);

    // Create HTTP server
    const httpServer = createServer(app);
    const port = validateEnv()!.port;

    // Start listening
    const server: Server = httpServer.listen(port, '0.0.0.0', () => {
        logger.info(`Server listening on http://0.0.0.0:${port}`);
    });

    // Handle process events for graceful shutdown
    process.on("uncaughtException", unExpectedErrorHandler(server, "uncaughtException"));
    process.on("unhandledRejection", unExpectedErrorHandler(server, "unhandledRejection"));
    process.on("SIGTERM", () => {
        logger.info("SIGTERM received. Closing server...");
        exitHandler(server);
    });

    // Handle database connection errors
    mongoose.connection.on("error", (err) => {
        logger.error(`Database error: ${err.message}`);
        console.log(`${err.no}: ${err.code}\t${err.syscall}\t${err.hostname}`);
    });
};

// Run the server
startServer().catch((error) => {
    logger.error("Failed to start server: ", error);
    process.exit(1);
});
