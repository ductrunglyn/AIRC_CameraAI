import { KeyRepository } from "../repositories/key.repository";
import { v4 as uuidv4 } from "uuid";

export class KeyService {
    private readonly keyRepository: KeyRepository;

    constructor() {
        this.keyRepository = new KeyRepository();
    }

    async listAllKeys(page: number, limit: number) {
        const total = await this.keyRepository.count();
        const keys = await this.keyRepository.findAll({}, page, limit);

        return { total, keys };
    }

    async createKey(userId: any, quantity: number) {
        let keys = [];
        for (let i = 0; i < quantity; i++) {
            keys.push({
                key_value: uuidv4(),
                createdBy: userId,
            });
        }

        return await this.keyRepository.createMany(keys);
    }
}
