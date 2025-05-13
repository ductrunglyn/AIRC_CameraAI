import { z } from "zod";
import NotFoundError from "../errors/not-found.error";
import { DeviceTestIndexRepository } from "../repositories/device-test-index.repository";
import { CreateDeviceTestIndexWithCodeSchema } from "../validation/device-test-index.validation";

export class DeviceTestIndexService {
    private readonly deviceTestIndexRepository: DeviceTestIndexRepository;

    constructor() {
        this.deviceTestIndexRepository = new DeviceTestIndexRepository();
    }

    createDeviceTestIndex = async (
        userId: any,
        data: z.infer<typeof CreateDeviceTestIndexWithCodeSchema>
    ) => {
        // TODO: Check xem cặp device code và test index đã tồn tại hay chưa

        return await this.deviceTestIndexRepository.create({
            ...data,
            createdBy: userId,
        });
    };

    listAllDeviceTestIndices = async (page: number, limit: number) => {
        const total = await this.deviceTestIndexRepository.count();

        const data = await this.deviceTestIndexRepository.findAll(
            {},
            page,
            limit
        );

        return { total, data };
    };

    getDeviceTestIndexById = async (id: string) => {
        const data = await this.deviceTestIndexRepository.findById(id);
        if (!data) {
            throw new NotFoundError("Device test index not found");
        }
        return data;
    };
}
