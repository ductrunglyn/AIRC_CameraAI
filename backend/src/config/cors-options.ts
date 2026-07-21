import cors from "cors";

const FE_BASE_URL = process.env.FE_BASE_URL;

// List of allowed origins
const allowedOrigins: string[] = [
    "http://localhost:3001",
    "http://a36a0a125b14.sn.mynetname.net:3001",
    ...(FE_BASE_URL ? [FE_BASE_URL] : []),
];
// console.log("Allowed Frontend URL 2:", allowedOrigins); // Debugging

// Check if origin is allowed
const isOriginAllowed = (origin: string | undefined): boolean => {
    // If no origin (e.g., non-browser requests) or origin is in the list, allow
    return !origin || allowedOrigins.includes(origin);
};

// CORS options
export const corsOptions: cors.CorsOptions = {
    origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
            callback(null, true);
        } else {
            callback(new Error(`CORS policy does not allow access from origin: ${origin}`));
        }
    },
    methods: ["GET", "POST", "PATCH", "DELETE", "PUT", "OPTIONS"],
    credentials: true, // Allow credentials (e.g., cookies)
    optionsSuccessStatus: 200, // Set success status for OPTIONS preflight
    exposedHeaders: ['Content-Type', 'Content-Length', 'Content-Disposition'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
    maxAge: 86400 // Cache preflight requests for 24 hours
};
