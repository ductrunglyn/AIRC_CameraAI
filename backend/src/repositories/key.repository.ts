import { IKey } from "../interfaces/key.interface";
import { IWorkstation } from "../interfaces/workstation.interface";
import { KeyModel } from "../models/key.model";
import { BaseRepository } from "./base.repository";

export class KeyRepository extends BaseRepository<IKey> {
    constructor() {
        super(KeyModel);
    }

    findKeyByKeyValue(keyValue: string) {
        return KeyModel.findOne({ key_value: keyValue }).populate<{
            assigned_workstation: IWorkstation;
        }>("assigned_workstation");
    }

    updateByKeyValue(keyValue: string, data: Partial<IKey>) {
        return KeyModel.findOneAndUpdate({ key_value: keyValue }, data, {
            new: true,
        });
    }
}
