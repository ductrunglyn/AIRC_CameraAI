import { raw, Request, Response } from "express";
import { CameraService } from "../services/camera.service";
import { CreateCameraSchema, UpdateCameraSchema } from "../validation/camera.validation";
import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";
import { createClient, RESP_TYPES } from "redis";
import { logger } from "../config/logger";

export class CameraController {
    private readonly cameraService: CameraService;
    private redisClient: any;
    private isRedisConnected: boolean = false;
    private redisReconnectAttempts: number = 0;
    private maxReconnectAttempts: number = 5;

    constructor() {
        this.cameraService = new CameraService();
        this.connectToRedis();
    }

    private connectToRedis = async () => {
        try {
            // Initialize Redis client with connection options
            this.redisClient = createClient({
                url: process.env.REDIS_URL || 'redis://localhost:6379',
                socket: {
                    reconnectStrategy: (retries) => {
                        this.redisReconnectAttempts = retries;
                        if (retries >= this.maxReconnectAttempts) {
                            logger.error(`Maximum Redis reconnection attempts (${this.maxReconnectAttempts}) reached`);
                            return new Error('Maximum reconnection attempts reached');
                        }
                        // Reconnect after increasing delay (exponential backoff)
                        return Math.min(retries * 100, 3000);
                    },
                    connectTimeout: 10000, // 10 seconds
                }
            }).withTypeMapping({
                [RESP_TYPES.BLOB_STRING]: Buffer
            });

            // Set up event handlers
            this.redisClient.on('connect', () => {
                logger.info('Redis: Connection established');
            });

            this.redisClient.on('ready', () => {
                logger.info('Redis: Client is ready');
                this.isRedisConnected = true;
                this.redisReconnectAttempts = 0;
            });

            this.redisClient.on('error', (err: Error) => {
                logger.error('Redis Error:', err);
                this.isRedisConnected = false;
            });

            this.redisClient.on('end', () => {
                logger.info('Redis: Connection ended');
                this.isRedisConnected = false;
            });

            this.redisClient.on('reconnecting', () => {
                logger.info(`Redis: Reconnecting... Attempt ${this.redisReconnectAttempts + 1}`);
            });

            // Connect to Redis
            await this.redisClient.connect();
        } catch (err) {
            logger.error('Failed to connect to Redis:', err);
            this.isRedisConnected = false;
        }
    };

    getAllCameras = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;

        const { total, cameras } = await this.cameraService.getAllCameras(
            filter,
            page,
            limit
        );

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: cameras,
            success: true,
        });
    };

    getCameraById = async (req: Request, res: Response): Promise<void> => {
        const { id } = idSchema.parse(req.params);

        const camera = await this.cameraService.getCameraById(id);

        res.status(200).json({
            data: camera,
            success: true,
        });
    };

    getCameraDropdown = async (req: Request, res: Response): Promise<void> => {
        const cameras = await this.cameraService.getCameraDropdown();

        res.status(200).json({
            data: cameras,
            success: true,
        });
    };
    
    createCamera = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;

        const cameraData = CreateCameraSchema.parse(req.body);
        const camera = await this.cameraService.createCamera(
            userId,
            cameraData
        );

        res.status(201).json({
            message: "Camera created successfully",
            success: true,
            data: camera,
        });
    };


    updateCamera = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;
        

        const { id } = idSchema.parse(req.params);
        

        const cameraData = UpdateCameraSchema.parse(req.body);

        const camera = await this.cameraService.updateCamera(
            userId,
            id,
            cameraData
        );

        if (!camera) {
            throw new NotFoundError("Camera not found");
        }

        res.status(200).json({
            message: "Camera updated successfully",
            success: true,
            data: camera,
        });
    };


    deleteCamera = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.cameraService.deleteCamera(id);

        res.status(200).json({
            message: "Camera deleted successfully",
            success: true,
        });
    };

    startCamera = async (req: Request, res: Response): Promise<void> => {
        const camera = await this.cameraService.startCamera(req.body.camera_id, req.body.connection_string);

        res.status(200).json({
            message: "Camera started successfully",
            success: true,
            data: camera,
        });
    }

    stopCamera = async (req: Request, res: Response): Promise<void> => {
        const camera = await this.cameraService.stopCamera();

        res.status(200).json({
            message: "Camera stopped successfully",
            success: true,
            data: camera,
        });
    }

    checkConnection = async (req: Request, res: Response): Promise<void> => {
        const url = req.query.url as string;

    // 1. Kiểm tra query param
    if (!url) {
        res.status(400).json({
            success: false,
            message: "Missing 'url' query parameter",
        });
        return;
    }

    try {
        // 2. Gọi đến service
        const camera = await this.cameraService.checkConnection(url);

        res.status(200).json({
            message: "Camera checked successfully",
            success: true,
            data: camera,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to check camera connection",
        });
    }
    }

    // testConnection = async (req: Request, res: Response): Promise<void> => {
    //     const cameraData = CreateCameraSchema.parse(req.body);
    //     const userId = req.userData.userId;

    //     const camera = await this.cameraService.testConnection(
    //         userId,
    //         cameraData
    //     );

    //     res.status(201).json({
    //         message: "Camera pending for connection test",
    //         success: true,
    //         data: camera,
    //     });
    // };

    // connectCamera = async (req: Request, res: Response) => {
    //     const { id } = idSchema.parse(req.params);

    //     await this.cameraService.connectCamera(id);

    //     res.status(200).json({
    //         message: "Camera connected successfully",
    //         success: true,
    //     });
    // };

    // disconnectCamera = async (req: Request, res: Response) => {
    //     const { id } = idSchema.parse(req.params);

    //     await this.cameraService.disconnectCamera(id);

    //     res.status(200).json({
    //         message: "Camera disconnected successfully",
    //         success: true,
    //     });
    // };

    streamVideo = async (req: Request, res: Response): Promise<void> => {
        try {
            // Check if Redis is connected
            if (!this.isRedisConnected) {
                logger.warn('Redis is not connected, attempting to reconnect...');
                try {
                    // Try to reconnect if not already at max attempts
                    if (this.redisReconnectAttempts < this.maxReconnectAttempts) {
                        await this.connectToRedis();
                    }
                    
                    // Even if not connected, we'll proceed with the streaming
                    // The generator will attempt to reconnect
                    if (!this.isRedisConnected) {
                        logger.warn('Proceeding with streaming despite Redis connection issues');
                    }
                } catch (err) {
                    logger.error('Failed to reconnect to Redis:', err);
                    // Still proceed with streaming
                    logger.warn('Proceeding with streaming despite Redis connection issues');
                }
            }

            // Set up headers for MJPEG streaming
            res.setHeader('Content-Type', 'multipart/x-mixed-replace; boundary=frame');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Transfer-Encoding', 'chunked');
            res.setHeader('X-Accel-Buffering', 'no'); // Disable Nginx buffering
            
            // Flag to track if client is still connected
            let isClientConnected = true;
            
            // Handle client disconnect
            req.on('close', () => {
                logger.info('Client disconnected from stream');
                isClientConnected = false;
            });
            
            logger.info('Starting video stream...');
            // Use generator function to yield frames
            const frameGenerator = this.createFrameGenerator();
            
            // Process frames as they become available
            for await (const frameBytes of frameGenerator) {
                // Break the loop if client disconnected
                if (!isClientConnected) {
                    logger.info('Client disconnected, stopping stream');
                    break;
                }
                
                if (frameBytes && !res.writableEnded) {

                    try {
                        // Send frame with proper MIME boundary
                        res.write('--frame\r\n');
                        res.write('Content-Type: image/jpeg\r\n\r\n');
                        res.write(frameBytes);
                        res.write('\r\n');
                        // logger.info('Frame sent to client');
                        // logger.debug(`Frame type: ${frameBytes instanceof Buffer ? 'Buffer' : typeof frameBytes}`);
                    } catch (writeError) {
                        logger.error('Error writing to response stream:', writeError);
                        break;
                    }
                }
            }
            
            // End response if not ended already
            if (!res.writableEnded) {
                logger.info('Ending video stream');
                res.end();
            }
        } catch (error) {
            logger.error('Error in video stream:', error);
            if (!res.writableEnded) {
                res.status(500).end();
            }
        }
    };
    
    // Generator function that yields frames from Redis
    private async *createFrameGenerator() {
        let reconnectAttempt = 0;
        const maxReconnectDelay = 5000; // Maximum reconnect delay in ms
        
        while (true) {
            try {
                // Check if Redis is still connected
                if (!this.isRedisConnected) {
                    // Instead of ending the generator, attempt to reconnect
                    logger.warn('Redis connection lost during streaming, attempting to reconnect...');
                    
                    try {
                        // Try to reconnect to Redis
                        await this.redisClient.connect();
                        this.isRedisConnected = true;
                        reconnectAttempt = 0;
                        logger.info('Successfully reconnected to Redis');
                    } catch (reconnectError) {
                        // If reconnection fails, delay with exponential backoff
                        reconnectAttempt++;
                        const reconnectDelay = Math.min(
                            100 * Math.pow(2, reconnectAttempt),
                            maxReconnectDelay
                        );
                        logger.error(`Failed to reconnect to Redis (attempt ${reconnectAttempt}), retrying in ${reconnectDelay}ms`);
                        
                        // Yield an empty frame or a "connection lost" placeholder image if available
                        // This keeps the stream alive but shows no content
                        
                        // Wait before next attempt
                        await new Promise(resolve => setTimeout(resolve, reconnectDelay));
                        continue; // Skip to the next iteration
                    }
                }
                
                // Get frame from Redis using the correct method for binary data
                const frameBuffer = await this.redisClient.get('latest_frame', { returnBuffers: true });
                
                if (!frameBuffer) {
                    // If no frame available, wait a bit and continue
                    await new Promise(resolve => setTimeout(resolve, 100));
                    continue;
                }
                
                // console.log('Buffer:', frameBuffer instanceof Buffer); // true
                // console.log('Hex:', frameBuffer.slice(0, 20).toString('hex'));
                
                yield frameBuffer;
                
                // Add a small delay between frames (20 FPS)
                await new Promise(resolve => setTimeout(resolve, 50));
            } catch (error: unknown) {
                logger.error('Error getting frame from Redis:', error);
                
                // If the error is related to Redis connection, mark as disconnected
                if (error instanceof Error && error.message.includes('connection')) {
                    this.isRedisConnected = false;
                }
                
                // Continue trying on error, but add a slightly longer delay
                await new Promise(resolve => setTimeout(resolve, 200));
            }
        }
    }

    advancedQuery = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;
        const { total, data } = await this.cameraService.advancedQuery(
        filter,
        page,
        limit
        );
        res
        .status(200)
        .json({
            page,
            limit,
            pages: Math.ceil(total / limit),
            total,
            data: data,
            success: true,
        });
    };
}
