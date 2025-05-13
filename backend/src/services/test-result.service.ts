import { z } from "zod";
import { TestResultRepository } from "../repositories/test-result.repository";
import { CreateTestResultSchema } from "../validation/test-result.validation";
import { TestRequestTestListRepository } from "../repositories/test-request-test-list.repository";
import { DeviceRepository } from "../repositories/device.repository";
import NotFoundError from "../errors/not-found.error";
import { DeviceStatus } from "../enums/device.enum";
import { IWorkstation } from "../interfaces/workstation.interface";
import BadRequestError from "../errors/bad-request.error";

export class TestResultService {
    private readonly testResultRepository: TestResultRepository;
    private readonly testRequestTestListRepository: TestRequestTestListRepository;
    private readonly deviceRepository: DeviceRepository;

    constructor() {
        this.testResultRepository = new TestResultRepository();
        this.testRequestTestListRepository =
            new TestRequestTestListRepository();
        this.deviceRepository = new DeviceRepository();
    }

    createTestResult = async (data: z.infer<typeof CreateTestResultSchema>) => {
        if (data.check) {
            const existingDevice = await this.deviceRepository
                .findDeviceByCode(data.device_code)
                .populate<{ workstation: IWorkstation }>("workstation");

            if (!existingDevice) {
                throw new NotFoundError("Device not found");
            }

            const { technical_link, workstation } = existingDevice;

            const { serial, tcp_server, tcp_client } = technical_link;

            const sendRequest = async (
                url: string,
                config: any,
                errorMessage: string
            ) => {
                const response = await fetch(url, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(config),
                });
                if (!response.ok) throw new BadRequestError(errorMessage);
            };

            if (serial) {
                await sendRequest(
                    `${workstation.workstation_link}/api/SerialPort/close/${serial.port}`,
                    {},
                    "Failed to close serial port"
                );
            }

            if (tcp_client) {
                await sendRequest(
                    `${workstation.workstation_link}/api/tcpip/disconnect`,
                    { server: tcp_client.ip_address, port: tcp_client.port },
                    "Failed to disconnect TCP client"
                );
            }

            if (tcp_server) {
                await sendRequest(
                    `${workstation.workstation_link}“/api/TcpServer/stop/`,
                    {},
                    "Failed to stop TCP server"
                );
            }

            return existingDevice;
        }

        // TODO: Kiểm tra barcode
        const test_request_test_list_array = null;

        // TODO: Kiểm tra device_code

        const count = await this.testResultRepository.count();

        return await this.testResultRepository.create({
            status: "Chưa duyệt",
            raw_value: data.data,
            ordinal_number: 1,
            // test_request_test_list_array,
            device_code: data.device_code,
        });
    };
}
