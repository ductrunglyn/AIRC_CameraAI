import { z } from "zod";
import { CameraRepository } from "../repositories/camera.repository";
import {
  CreateCameraSchema,
  CameraTestSchema,
} from "../validation/camera.validation";
import ConflictError from "../errors/conflict.error";
import { CameraTestIndexRepository } from "../repositories/camera-test-index.repository";
// import { TestIndexRepository } from "../repositories/test-index.repository";
import NotFoundError from "../errors/not-found.error";
import { WorkstationRepository } from "../repositories/workstation.repository";
import BadGatewayError from "../errors/bad-gateway.error";
import BadRequestError from "../errors/bad-request.error";
import { SampleTypeRepository } from "../repositories/sample-type.repository";
import { CameraStatus } from "../enums/camera.enum";
import { connect } from "mongoose";
import { IWorkstation } from "../interfaces/workstation.interface";

export class CameraService {
  private readonly cameraRepository: CameraRepository;
  private readonly cameraTestIndexRepository: CameraTestIndexRepository;
  // private readonly testIndexRepository: TestIndexRepository;
  private readonly workstationRepository: WorkstationRepository;
  private readonly sampleTypeRepository: SampleTypeRepository;

  constructor() {
    this.cameraRepository = new CameraRepository();
    this.cameraTestIndexRepository = new CameraTestIndexRepository();
    // this.testIndexRepository = new TestIndexRepository();
    this.workstationRepository = new WorkstationRepository();
    this.sampleTypeRepository = new SampleTypeRepository();
  }

  createCamera = async (
    userId: any,
    cameraData: z.infer<typeof CreateCameraSchema>
  ) => {
    const {
        camera_code,
        camera_name,
        ip_address
    } = cameraData;

    const existingCameraCode = await this.cameraRepository.findCameraByCode(
      camera_code
    );

    if (existingCameraCode) {
      throw new ConflictError("Camera code already exists");
    }

    const existingCameraName = await this.cameraRepository.findCameraByName(
      camera_name
    );

    if (existingCameraName) {
      throw new ConflictError("Camera name already exists");
    }

    if (ip_address) {
      const existingTcpIp = await this.cameraRepository.findCameraByTcpIp(
        ip_address
      );

      if (existingTcpIp) {
        throw new ConflictError("TCP IP address already exists");
      }
    }

    return await this.cameraRepository.create({
      ...cameraData,
      createdBy: userId,
      updatedBy: userId,
    });
  };

  listAllCameras = async (filterParams: any, page: number, limit: number) => {
    const filter: any = {};

    

    if (filterParams.camera_code) {
      filter.camera_code = filterParams.camera_code;
    }

    const total = await this.cameraRepository.count();
    const cameras = await this.cameraRepository.findAll({}, page, limit);
    return { total, cameras };
  };

  getCameraById = async (id: string) => {
    const camera = await this.cameraRepository.findById(id);
    if (!camera) {
      throw new NotFoundError("Camera not found");
    }
    return camera;
  };

  updateCamera = async (userId: any, id: string, cameraData: any) => {
    if (cameraData.camera_code) {
      const existingCamera = await this.cameraRepository.findCameraByCode(
        cameraData.camera_code
      );

      if (existingCamera && !existingCamera._id.equals(id)) {
        throw new ConflictError("Camera code already exists");
      }
    }
    return await this.cameraRepository.updateById(id, {
      ...cameraData,
      updatedBy: userId,
    });
  };

  // testConnection = async (
  //   userId: any,
  //   cameraData: z.infer<typeof CreateCameraSchema>
  // ) => {
  //   const {
  //     camera_code,
  //     camera_name,
  //     ip_address,
  //     connection_url,
  //   } = cameraData;

  //   const existingCameraCode = await this.cameraRepository.findCameraByCode(
  //     camera_code
  //   );

  //   if (existingCameraCode) {
  //     throw new ConflictError("Camera code already exists");
  //   }

  //   const existingCameraName = await this.cameraRepository.findCameraByName(
  //     camera_name
  //   );

  //   if (existingCameraName) {
  //     throw new ConflictError("Camera name already exists");
  //   }

  //   if (ip_address) {
  //     const existingTcpIp = await this.cameraRepository.findCameraByTcpIp(
  //       ip_address
  //     );

  //     if (existingTcpIp) {
  //       throw new ConflictError("TCP IP address already exists");
  //     }
  //   }

  //   const sendRequest = async (
  //     url: string,
  //     config: any,
  //     errorMessage: string
  //   ) => {
  //     const response = await fetch(url, {
  //       method: "POST",
  //       headers: { "Content-Type": "application/json" },
  //       body: JSON.stringify(config),
  //     });
  //     if (!response.ok) throw new BadRequestError(errorMessage);
  //   };

  //   try {
  //     if (serial) {
  //       const serialConfig = {
  //         portName: serial.port,
  //         baudRate: serial.baud_rate,
  //         parity: serial.parity,
  //         dataBit: serial.data_bits,
  //         stopBits: serial.stop_bits,
  //         cameraName: camera_name,
  //       };

  //       // Cấu hình thiết bị Serial mới trong hệ thống.
  //       await sendRequest(
  //         `${existingWorkstation.workstation_link}/api/configsys/serial/listcamera`,
  //         serialConfig,
  //         "Invalid serial configuration"
  //       );

  //       // Mở cổng Serial.
  //       await sendRequest(
  //         `${existingWorkstation.workstation_link}/api/SerialPort/open/${serial.port}`,
  //         {},
  //         "The serial port is not available. It may be used by another camera"
  //       );
  //     }

  //     if (tcp_client) {
  //       const tcpConfig = {
  //         ip: tcp_client.ip_address,
  //         cameraName: camera_name,
  //       };

  //       // Cấu hình thiết bị TCP mới trong hệ thống.
  //       await sendRequest(
  //         `${existingWorkstation.workstation_link}/api/configsys/tcp/listcamera`,
  //         tcpConfig,
  //         "Invalid TCP configuration"
  //       );

  //       // Kết nối đến client TCP.
  //       await sendRequest(
  //         `${existingWorkstation.workstation_link}/api/tcp/connect`,
  //         {
  //           server: tcp_client.ip_address,
  //           port: tcp_client.port,
  //         },
  //         "Failed to connect to the TCP client"
  //       );
  //     }

  //     if (tcp_server) {
  //       const tcpConfig = {
  //         ip: tcp_server.ip_address,
  //         cameraName: camera_name,
  //       };

  //       // Cấu hình thiết bị TCP mới trong hệ thống.
  //       await sendRequest(
  //         `${existingWorkstation.workstation_link}/api/configsys/tcp/listcamera`,
  //         tcpConfig,
  //         "Invalid TCP configuration"
  //       );

  //       // Lắng nghe kết nối từ server TCP
  //       await sendRequest(
  //         `${existingWorkstation.workstation_link}/api/TcpServer/listen`,
  //         { ports: [tcp_server.port] },
  //         "TCP server is not running"
  //       );
  //     }
  //   } catch (error) {
  //     throw new BadGatewayError("Timeout when connecting to the workstation");
  //   }

  //   return await this.cameraRepository.create({
  //     ...cameraData,
  //     status: CameraStatus.CHECKING,
  //     sample_type_id: cameraData.sample_type_id as any,
  //     workstation: cameraData.workstation as any,
  //     createdBy: userId,
  //     updatedBy: userId,
  //   });
  // };

  // connectCamera = async (id: string) => {
  //   const camera = await this.cameraRepository
  //     .findById(id)
  //     .populate<{ workstation: IWorkstation }>("workstation");

  //   if (!camera) {
  //     throw new NotFoundError("Camera not found");
  //   }

  //   const { camera_name, workstation, technical_link } = camera;

  //   const { serial, tcp_client, tcp_server } = technical_link;

  //   const sendRequest = async (
  //     url: string,
  //     config: any,
  //     errorMessage: string
  //   ) => {
  //     const response = await fetch(url, {
  //       method: "POST",
  //       headers: { "Content-Type": "application/json" },
  //       body: JSON.stringify(config),
  //     });
  //     if (!response.ok) throw new BadRequestError(errorMessage);
  //   };

  //   try {
  //     if (serial) {
  //       const serialConfig = {
  //         portName: serial.port,
  //         baudRate: serial.baud_rate,
  //         parity: serial.parity,
  //         dataBit: serial.data_bits,
  //         stopBits: serial.stop_bits,
  //         cameraName: camera_name,
  //       };

  //       // Cấu hình thiết bị Serial mới trong hệ thống.
  //       await sendRequest(
  //         `${workstation.workstation_link}/api/configsys/serial/listcamera`,
  //         serialConfig,
  //         "Invalid serial configuration"
  //       );

  //       // Mở cổng Serial.
  //       await sendRequest(
  //         `${workstation.workstation_link}/api/SerialPort/open/${serial.port}`,
  //         {},
  //         "The serial port is not available. It may be used by another camera"
  //       );
  //     }

  //     if (tcp_client) {
  //       const tcpConfig = {
  //         ip: tcp_client.ip_address,
  //         cameraName: camera_name,
  //       };

  //       // Cấu hình thiết bị TCP mới trong hệ thống.
  //       await sendRequest(
  //         `${workstation.workstation_link}/api/configsys/tcp/listcamera`,
  //         tcpConfig,
  //         "Invalid TCP configuration"
  //       );

  //       // Kết nối đến client TCP.
  //       await sendRequest(
  //         `${workstation.workstation_link}/api/tcp/connect`,
  //         {
  //           server: tcp_client.ip_address,
  //           port: tcp_client.port,
  //         },
  //         "Failed to connect to the TCP client"
  //       );
  //     }

  //     if (tcp_server) {
  //       const tcpConfig = {
  //         ip: tcp_server.ip_address,
  //         cameraName: camera_name,
  //       };

  //       // Cấu hình thiết bị TCP mới trong hệ thống.
  //       await sendRequest(
  //         `${workstation.workstation_link}/api/configsys/tcp/listcamera`,
  //         tcpConfig,
  //         "Invalid TCP configuration"
  //       );

  //       // Lắng nghe kết nối từ server TCP
  //       await sendRequest(
  //         `${workstation.workstation_link}/api/TcpServer/listen`,
  //         { ports: [tcp_server.port] },
  //         "TCP server is not running"
  //       );
  //     }

  //     return await this.cameraRepository.updateById(id, {
  //       status: CameraStatus.ACTIVE,
  //     });
  //   } catch (error) {
  //     throw new BadGatewayError("Timeout when connecting to the workstation");
  //   }
  // };

  // disconnectCamera = async (id: string) => {
  //   const camera = await this.cameraRepository
  //     .findById(id)
  //     .populate<{ workstation: IWorkstation }>("workstation");

  //   if (!camera) {
  //     throw new NotFoundError("Camera not found");
  //   }

  //   const { camera_name, workstation, technical_link } = camera;

  //   const { serial, tcp_client, tcp_server } = technical_link;

  //   const sendRequest = async (
  //     url: string,
  //     config: any,
  //     errorMessage: string
  //   ) => {
  //     const response = await fetch(url, {
  //       method: "POST",
  //       headers: { "Content-Type": "application/json" },
  //       body: JSON.stringify(config),
  //     });
  //     if (!response.ok) throw new BadRequestError(errorMessage);
  //   };

  //   try {
  //     if (serial) {
  //       await sendRequest(
  //         `${workstation.workstation_link}/api/SerialPort/close/${serial.port}`,
  //         {},
  //         "Failed to close serial port"
  //       );
  //     }

  //     if (tcp_client) {
  //       await sendRequest(
  //         `${workstation.workstation_link}/api/tcpip/disconnect`,
  //         { server: tcp_client.ip_address, port: tcp_client.port },
  //         "Failed to disconnect TCP client"
  //       );
  //     }

  //     if (tcp_server) {
  //       await sendRequest(
  //         `${workstation.workstation_link}“/api/TcpServer/stop/`,
  //         {},
  //         "Failed to stop TCP server"
  //       );
  //     }

  //     return await this.cameraRepository.updateById(id, {
  //       status: CameraStatus.INACTIVE,
  //     });
  //   } catch (error) {
  //     throw new BadGatewayError("Timeout when connecting to the workstation");
  //   }
  // };

  deleteCamera = async (id: string) => {
    const camera = await this.cameraRepository.findById(id);

    if (!camera) {
      throw new NotFoundError("Camera not found");
    }

    return await this.cameraRepository.deleteById(id);
  };
}
