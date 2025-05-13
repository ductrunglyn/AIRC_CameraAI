import { Request, Response, NextFunction } from "express";
import UnauthenticatedError from "../errors/unauthenticated.error";
import { KeyRepository } from "../repositories/key.repository";
import { extractKeyFromHeader } from "../utils/util";
import { validate as validateUUID } from "uuid";
import { KeyStatus } from "../enums/key.enum";
import { WorkstationStatus } from "../enums/workstation.enum";

const keyRepository = new KeyRepository();

export const keyAuthMiddleware = (create: boolean) => {
    return async (req: Request, res: Response, next: NextFunction) => {
        try {
            // Extract and validate the API key
            const key = extractKeyFromHeader(req);
            if (!key) {
                // return next(new UnauthenticatedError("Key is required");
                throw new UnauthenticatedError("Key is required");
            }

            if (!validateUUID(key)) {
                throw new UnauthenticatedError("Invalid API Key");
            }

            // Check if the key exists
            const keyExists = await keyRepository.findKeyByKeyValue(key);
            if (!keyExists) {
                throw new UnauthenticatedError("Invalid API Key");
            }

            // Validate key status based on `create` flag
            if (create && keyExists.status === KeyStatus.USED) {
                throw new UnauthenticatedError("The provided key is already used");
            }

            if (!create) {
                if (keyExists.status === KeyStatus.UNUSED) {
                    throw new UnauthenticatedError("The provided key is not used");
                }

                // Validate workstation IP and status
                if (
                    !keyExists.assigned_workstation ||
                    keyExists.assigned_workstation.status !== WorkstationStatus.ACTIVE
                ) {
                    throw new UnauthenticatedError("Workstation is not active or undefined");
                }

                // !!! Giải pháp không phù hợp !!!

                // const clientIP = req.ip || req.headers["x-forwarded-for"] || "unknown";
                // const workstationIP = keyExists.assigned_workstation.workstation_link;

                // if (clientIP !== workstationIP) {
                //     throw new UnauthenticatedError("The provided key is not for this workstation");
                // }

                if (keyExists.end_at && keyExists.end_at < new Date()) {
                    throw new UnauthenticatedError("The provided key is expired");
                }
            }

            // Attach key data to the request object
            req.keyData = {
                key_value: keyExists.key_value,
                status: keyExists.status,
                exp: keyExists.exp,
                end_at: keyExists.end_at,
            };

            next();
        } catch (error) {
            next(error);
        }
    };
};