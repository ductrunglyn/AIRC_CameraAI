import { IDeviceTestIndex } from "../interfaces/device-test-index.interface";
import { DeviceTestIndexModel } from "../models/device-test-index.model";
import { BaseRepository } from "./base.repository";

export class DeviceTestIndexRepository extends BaseRepository<IDeviceTestIndex> {
    constructor() {
        super(DeviceTestIndexModel);
    }
}
