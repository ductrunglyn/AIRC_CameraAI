import express from "express";
import morgan from "morgan";
import helmet from "helmet";
import cors from "cors";
import ExpressMongoSanitize from "express-mongo-sanitize";
import bodyParser from "body-parser";
import cookieParser from "cookie-parser";
import { corsOptions } from "./cors-options";
import { logger } from "./morgan";

export const configureMiddleware = (app: express.Express) => {
    // 1. CORS BẮT BUỘC ĐỨNG ĐẦU TIÊN
    app.use(cors(corsOptions));

    // 2. Logging
    app.use(logger);
    app.use(morgan("dev"));

    // 3. Security (Helmet)
    app.use(helmet({
        crossOriginResourcePolicy: { policy: "cross-origin" },
        crossOriginEmbedderPolicy: false,
        hsts: false, // 🔴 QUAN TRỌNG: Tắt HSTS vì bạn đang chạy HTTP thuần
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                imgSrc: ["'self'", "data:", "blob:", "*"],
                mediaSrc: ["'self'", "data:", "blob:", "*"],
                scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                connectSrc: ["'self'", "*"],
            },
        },
    }));

    // 4. Parsing (Phải nằm trên Sanitize)
    app.use(express.json({ limit: "10mb" }));
    app.use(bodyParser.urlencoded({ extended: true, limit: "10mb" }));
    app.use(cookieParser());

    // 5. Sanitize (Phải nằm dưới Parsing để có req.body mà dọn dẹp)
    app.use(ExpressMongoSanitize());
};