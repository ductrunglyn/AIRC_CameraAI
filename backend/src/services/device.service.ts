import { z } from "zod";
import { DeviceRepository } from "../repositories/device.repository";
import {
  CreateDeviceSchema,
  DeviceTestSchema,
} from "../validation/device.validation";
import ConflictError from "../errors/conflict.error";
import mongoose, { Types } from "mongoose";
import { DeviceTestIndexRepository } from "../repositories/device-test-index.repository";
import { TestIndexRepository } from "../repositories/test-index.repository";
import NotFoundError from "../errors/not-found.error";
import { WorkstationRepository } from "../repositories/workstation.repository";
import BadGatewayError from "../errors/bad-gateway.error";
import BadRequestError from "../errors/bad-request.error";
import { SampleTypeRepository } from "../repositories/sample-type.repository";
import { DeviceStatus } from "../enums/device.enum";
import { connect } from "mongoose";
import { IWorkstation } from "../interfaces/workstation.interface";

export class DeviceService {
  private readonly deviceRepository: DeviceRepository;
  private readonly deviceTestIndexRepository: DeviceTestIndexRepository;
  private readonly testIndexRepository: TestIndexRepository;
  private readonly workstationRepository: WorkstationRepository;
  private readonly sampleTypeRepository: SampleTypeRepository;

  constructor() {
    this.deviceRepository = new DeviceRepository();
    this.deviceTestIndexRepository = new DeviceTestIndexRepository();
    this.testIndexRepository = new TestIndexRepository();
    this.workstationRepository = new WorkstationRepository();
    this.sampleTypeRepository = new SampleTypeRepository();
  }

  createDevice = async (
    userId: any,
    deviceData: z.infer<typeof CreateDeviceSchema>
  ) => {
    const {
      workstation,
      device_code,
      device_name,
      sample_type_id,
      technical_link,
    } = deviceData;

    const existingWorkstation = await this.workstationRepository.findById(
      workstation
    );

    if (!existingWorkstation) {
      throw new NotFoundError("Workstation not found");
    }

    const existingDeviceCode = await this.deviceRepository.findDeviceByCode(
      device_code
    );

    if (existingDeviceCode) {
      throw new ConflictError("Device code already exists");
    }

    const existingDeviceName = await this.deviceRepository.findDeviceByName(
      device_name
    );

    if (existingDeviceName) {
      throw new ConflictError("Device name already exists");
    }

    const existingSampleType = await this.sampleTypeRepository.findById(
      sample_type_id
    );

    if (!existingSampleType) {
      throw new NotFoundError("Sample type not found");
    }

    const { serial, tcp_client, tcp_server } = technical_link;

    const ip_address = tcp_client?.ip_address || tcp_server?.ip_address;

    if (ip_address) {
      const existingTcpIp = await this.deviceRepository.findDeviceByTcpIp(
        ip_address
      );

      if (existingTcpIp) {
        throw new ConflictError("TCP IP address already exists");
      }
    }

    return await this.deviceRepository.create({
      ...deviceData,
      sample_type_id: deviceData.sample_type_id as any,
      workstation: deviceData.workstation as any,
      createdBy: userId,
      updatedBy: userId,
    });
  };

  listAllDevices = async (page: number, limit: number) => {
    const total = await this.deviceRepository.count();
    const devices = await this.deviceRepository.findAll({}, page, limit);
    return { total, devices };
  };

  getDeviceById = async (id: string) => {
    const device = await this.deviceRepository.findById(id, [
      {
        path: "workstation",
      },
      {
        path: "sample_type_id",
      },
    ]);
    if (!device) {
      throw new NotFoundError("Device not found");
    }
    return device;
  };

  updateDevice = async (userId: any, id: string, deviceData: any) => {
    if (deviceData.device_code) {
      const existingDevice = await this.deviceRepository.findDeviceByCode(
        deviceData.device_code
      );

      if (existingDevice && !existingDevice._id.equals(id)) {
        throw new ConflictError("Device code already exists");
      }
    }

    // Kiểm tra xem sample_type_id có tồn tại không
    if (deviceData.sample_type_id) {
      const existingSampleType = await this.sampleTypeRepository.findById(
        deviceData.sample_type_id
      );

      if (!existingSampleType) {
        throw new NotFoundError("Sample type not found");
      }
    }

    return await this.deviceRepository.updateById(id, {
      ...deviceData,
      updatedBy: userId,
    });
  };

  testConnection = async (
    userId: any,
    deviceData: z.infer<typeof CreateDeviceSchema>
  ) => {
    const {
      workstation,
      device_code,
      device_name,
      sample_type_id,
      technical_link,
    } = deviceData;

    const existingWorkstation = await this.workstationRepository.findById(
      workstation
    );

    if (!existingWorkstation) {
      throw new NotFoundError("Workstation not found");
    }

    const existingDeviceCode = await this.deviceRepository.findDeviceByCode(
      device_code
    );

    if (existingDeviceCode) {
      throw new ConflictError("Device code already exists");
    }

    const existingDeviceName = await this.deviceRepository.findDeviceByName(
      device_name
    );

    if (existingDeviceName) {
      throw new ConflictError("Device name already exists");
    }

    const existingSampleType = await this.sampleTypeRepository.findById(
      sample_type_id
    );

    if (!existingSampleType) {
      throw new NotFoundError("Sample type not found");
    }

    const { serial, tcp_client, tcp_server } = technical_link;

    const ip_address = tcp_client?.ip_address || tcp_server?.ip_address;

    if (ip_address) {
      const existingTcpIp = await this.deviceRepository.findDeviceByTcpIp(
        ip_address
      );

      if (existingTcpIp) {
        throw new ConflictError("TCP IP address already exists");
      }
    }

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

    try {
      if (serial) {
        const serialConfig = {
          portName: serial.port,
          baudRate: serial.baud_rate,
          parity: serial.parity,
          dataBit: serial.data_bits,
          stopBits: serial.stop_bits,
          deviceName: device_name,
        };

        // Cấu hình thiết bị Serial mới trong hệ thống.
        await sendRequest(
          `${existingWorkstation.workstation_link}/api/configsys/serial/listdevice`,
          serialConfig,
          "Invalid serial configuration"
        );

        // Mở cổng Serial.
        await sendRequest(
          `${existingWorkstation.workstation_link}/api/SerialPort/open/${serial.port}`,
          {},
          "The serial port is not available. It may be used by another device"
        );
      }

      if (tcp_client) {
        const tcpConfig = {
          ip: tcp_client.ip_address,
          deviceName: device_name,
        };

        // Cấu hình thiết bị TCP mới trong hệ thống.
        await sendRequest(
          `${existingWorkstation.workstation_link}/api/configsys/tcp/listdevice`,
          tcpConfig,
          "Invalid TCP configuration"
        );

        // Kết nối đến client TCP.
        await sendRequest(
          `${existingWorkstation.workstation_link}/api/tcp/connect`,
          {
            server: tcp_client.ip_address,
            port: tcp_client.port,
          },
          "Failed to connect to the TCP client"
        );
      }

      if (tcp_server) {
        const tcpConfig = {
          ip: tcp_server.ip_address,
          deviceName: device_name,
        };

        // Cấu hình thiết bị TCP mới trong hệ thống.
        await sendRequest(
          `${existingWorkstation.workstation_link}/api/configsys/tcp/listdevice`,
          tcpConfig,
          "Invalid TCP configuration"
        );

        // Lắng nghe kết nối từ server TCP
        await sendRequest(
          `${existingWorkstation.workstation_link}/api/TcpServer/listen`,
          { ports: [tcp_server.port] },
          "TCP server is not running"
        );
      }
    } catch (error) {
      throw new BadGatewayError("Timeout when connecting to the workstation");
    }

    return await this.deviceRepository.create({
      ...deviceData,
      status: DeviceStatus.CHECKING,
      sample_type_id: deviceData.sample_type_id as any,
      workstation: deviceData.workstation as any,
      createdBy: userId,
      updatedBy: userId,
    });
  };

  connectDevice = async (id: string) => {
    const device = await this.deviceRepository
      .findById(id)
      .populate<{ workstation: IWorkstation }>("workstation");

    if (!device) {
      throw new NotFoundError("Device not found");
    }

    const { device_name, workstation, technical_link } = device;

    const { serial, tcp_client, tcp_server } = technical_link;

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

    try {
      if (serial) {
        const serialConfig = {
          portName: serial.port,
          baudRate: serial.baud_rate,
          parity: serial.parity,
          dataBit: serial.data_bits,
          stopBits: serial.stop_bits,
          deviceName: device_name,
        };

        // Cấu hình thiết bị Serial mới trong hệ thống.
        await sendRequest(
          `${workstation.workstation_link}/api/configsys/serial/listdevice`,
          serialConfig,
          "Invalid serial configuration"
        );

        // Mở cổng Serial.
        await sendRequest(
          `${workstation.workstation_link}/api/SerialPort/open/${serial.port}`,
          {},
          "The serial port is not available. It may be used by another device"
        );
      }

      if (tcp_client) {
        const tcpConfig = {
          ip: tcp_client.ip_address,
          deviceName: device_name,
        };

        // Cấu hình thiết bị TCP mới trong hệ thống.
        await sendRequest(
          `${workstation.workstation_link}/api/configsys/tcp/listdevice`,
          tcpConfig,
          "Invalid TCP configuration"
        );

        // Kết nối đến client TCP.
        await sendRequest(
          `${workstation.workstation_link}/api/tcp/connect`,
          {
            server: tcp_client.ip_address,
            port: tcp_client.port,
          },
          "Failed to connect to the TCP client"
        );
      }

      if (tcp_server) {
        const tcpConfig = {
          ip: tcp_server.ip_address,
          deviceName: device_name,
        };

        // Cấu hình thiết bị TCP mới trong hệ thống.
        await sendRequest(
          `${workstation.workstation_link}/api/configsys/tcp/listdevice`,
          tcpConfig,
          "Invalid TCP configuration"
        );

        // Lắng nghe kết nối từ server TCP
        await sendRequest(
          `${workstation.workstation_link}/api/TcpServer/listen`,
          { ports: [tcp_server.port] },
          "TCP server is not running"
        );
      }

      return await this.deviceRepository.updateById(id, {
        status: DeviceStatus.ACTIVE,
      });
    } catch (error) {
      throw new BadGatewayError("Timeout when connecting to the workstation");
    }
  };

  disconnectDevice = async (id: string) => {
    const device = await this.deviceRepository
      .findById(id)
      .populate<{ workstation: IWorkstation }>("workstation");

    if (!device) {
      throw new NotFoundError("Device not found");
    }

    const { device_name, workstation, technical_link } = device;

    const { serial, tcp_client, tcp_server } = technical_link;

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

    try {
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

      return await this.deviceRepository.updateById(id, {
        status: DeviceStatus.INACTIVE,
      });
    } catch (error) {
      throw new BadGatewayError("Timeout when connecting to the workstation");
    }
  };

  deleteDevice = async (id: string) => {
    const device = await this.deviceRepository.findById(id);

    if (!device) {
      throw new NotFoundError("Device not found");
    }

    return await this.deviceRepository.deleteById(id);
  };
}
