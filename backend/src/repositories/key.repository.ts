import { IKey } from "../interfaces/key.interface";
import { KeyModel } from "../models/key.model";
import { BaseRepository } from "./base.repository";

export class KeyRepository extends BaseRepository<IKey> {
    constructor() {
        super(KeyModel);
    }

    updateByKeyValue(keyValue: string, data: Partial<IKey>) {
        return KeyModel.findOneAndUpdate({ key_value: keyValue }, data, {
            new: true,
        });
    }

    findKeyByKeyValue(keyValue: string) {
        return KeyModel.findOne({ key_value: keyValue });
    }
}
