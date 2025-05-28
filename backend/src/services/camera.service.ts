import { z } from "zod";
import { CameraRepository } from "../repositories/camera.repository";
import { CreateCameraSchema, CameraTestSchema, UpdateCameraSchema } from "../validation/camera.validation";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import BadGatewayError from "../errors/bad-gateway.error";
import BadRequestError from "../errors/bad-request.error";
import { CameraStatus } from "../enums/camera.enum";
import { connect, Types } from "mongoose";

export class CameraService {
  private readonly cameraRepository: CameraRepository;

  constructor() {
    this.cameraRepository = new CameraRepository();
  }

  createCamera = async (
    userId: any,
    cameraData: z.infer<typeof CreateCameraSchema>
  ) => {
    const {
        camera_code,
        camera_name,
        ip_address,
        port,
        connection_string,
        resolution,
        fps,
        location_id,
        status,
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
      location_id: new Types.ObjectId(location_id),
      created_by: userId,
    });
  };

  getAllCameras = async (filterParams: any, page: number, limit: number) => {
    const filter: any = {};

    if (filterParams.camera_code) {
      filter.camera_code = { $regex: filterParams.camera_code, $options: "i" };
    }

    if (filterParams.camera_name) {
      filter.camera_name = { $regex: filterParams.camera_name, $options: "i" };
    }

    if (filterParams.ip_address) {
      filter.ip_address = { $regex: filterParams.ip_address, $options: "i" };
    }

    if (filterParams.port) {
      filter.port = filterParams.port;
    }

    if (filterParams.connection_string) {
      filter.connection_string = { $regex: filterParams.connection_string, $options: "i" };
    }

    if (filterParams.resolution) {
      filter.resolution = { $regex: filterParams.resolution, $options: "i" };
    }

    if (filterParams.fps) {
      filter.fps = filterParams.fps;
    }

    if (filterParams.location_id) {
      filter.location_id = new Types.ObjectId(filterParams.location_id);
    }

    if (filterParams.status) {
      filter.status = filterParams.status;
    }

    const total = await this.cameraRepository.count(filter);
    const cameras = await this.cameraRepository.findAll(filter, page, limit);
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

  deleteCamera = async (id: string) => {
    const camera = await this.cameraRepository.findById(id);
    
    if (!camera) {
      throw new NotFoundError("Camera not found");
    }

    return await this.cameraRepository.deleteById(id);
  };
}
