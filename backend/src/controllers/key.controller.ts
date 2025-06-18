import { Request, Response } from "express";
import { KeyService } from "../services/key.service";
import { CreateKeySchema } from "../validation/key.validation";

export class KeyController {
    private readonly keyService: KeyService;

    constructor() {
        this.keyService = new KeyService();
    }

    createKey = async (req: Request, res: Response) => {
        const { quantity } = CreateKeySchema.parse(req.body);
        const userId = req.userData.userId;

        const keys = await this.keyService.createKey(userId, quantity);

        res.status(201).json({ success: true, data: keys });
    };

    listAllKeys = async (req: Request, res: Response) => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;

        const { total, keys } = await this.keyService.listAllKeys(page, limit);

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: keys,
            success: true,
        });
    };
}
