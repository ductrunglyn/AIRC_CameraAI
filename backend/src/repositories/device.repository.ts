import { ClientSession, Document, PopulateOptions, Types, UpdateQuery } from "mongoose";
import { IDevice } from "../interfaces/device.interface";
import { DeviceModel } from "../models/device.model";
import { BaseRepository } from "./base.repository";
import { IWorkstation } from "../interfaces/workstation.interface";

export class DeviceRepository extends BaseRepository<IDevice> {
    constructor() {
        super(DeviceModel);
    }

    findDeviceByCode(device_code: string) {
        return DeviceModel.findOne({ device_code });
    }

    findDeviceByName(device_name: string) {
        return DeviceModel.findOne({ device_name });
    }

    findDeviceByTcpIp(ip_address: string) {
        return DeviceModel.findOne({
            $or: [
                { "technical_link.tcp_server.ip_address": ip_address },
                { "technical_link.tcp_client.ip_address": ip_address },
            ],
        });
    }

    updateByCode(
        id: string,
        update: UpdateQuery<IDevice>,
        session?: ClientSession
    ) {
        return DeviceModel.findByIdAndUpdate(id, update, {
            new: true,
            session,
        }).exec();
    }
}
