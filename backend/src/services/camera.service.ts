import { z } from "zod";
import { CameraRepository } from "../repositories/camera.repository";
import { CreateCameraSchema } from "../validation/camera.validation";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import BadGatewayError from "../errors/bad-gateway.error";
import BadRequestError from "../errors/bad-request.error";
import { CameraStatus } from "../enums/camera.enum";
import { connect, Types } from "mongoose";

const SQLParser = require("@synatic/noql");

// Base URL of the Python AI server (FastAPI/uvicorn). Override via env if uvicorn
// is started on a different port. Must match the port uvicorn actually listens on.
const AI_SERVER_URL = process.env.AI_SERVER_URL || "http://127.0.0.1:1102";

export class CameraService {
  private readonly cameraRepository: CameraRepository;

  constructor() {
    this.cameraRepository = new CameraRepository();
  }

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
    const cameras = await this.cameraRepository.findAll(filter, page, limit).populate("location_id", "location_code location_name");

    const camerasWithLocation = cameras.map(camera => {
      const cam = camera.toObject ? camera.toObject() : camera;
    
      let location_display = null;
      let location_code = null;
      let location_name = null;
    
      if (
        cam.location_id &&
        typeof cam.location_id === 'object' &&
        'location_code' in cam.location_id &&
        'location_name' in cam.location_id
      ) {
        location_code = cam.location_id.location_code;
        location_name = cam.location_id.location_name;
        location_display = `${location_code} - ${location_name}`;
      } else { location_display = "Location does not exist or has been deleted."; }
    
      return {
        ...cam,
        location_id: cam.location_id && cam.location_id._id ? cam.location_id._id : cam.location_id,
        location_display
      };
    });
    
    return { total, cameras: camerasWithLocation };
  };

  getCameraById = async (id: string) => {
    const camera = await this.cameraRepository.findById(id);
    if (!camera) {
      throw new NotFoundError("Camera not found");
    }
    return camera;
  };
  
  getCameraDropdown = async () => {
    const cameras = await this.cameraRepository.findAll({}, 1, 1000);
    return cameras.map(camera => ({
      _id: camera._id,
      camera_display: `${camera.camera_code} - ${camera.camera_name}`,
      connection_string: camera.connection_string
    }));
  };

  createCamera = async (userId: any, cameraData: z.infer<typeof CreateCameraSchema>) => {
    const { camera_code, ip_address, connection_string, location_id } = cameraData;

    const existingCameraCode = await this.cameraRepository.findCameraByCode(camera_code);
    if (existingCameraCode) {
      throw new ConflictError("Camera code already exists");
    }

    const existingIpAddress = await this.cameraRepository.findCameraByIpAddress(ip_address);
    if (existingIpAddress) {
      throw new ConflictError("IP address already exists");
    }

    const existingConnectionString = await this.cameraRepository.findCameraByConnectionString(connection_string);
    if (existingConnectionString) {
      throw new ConflictError("Connection string already exists");
    }
    
    return await this.cameraRepository.create({
      ...cameraData,
      location_id: new Types.ObjectId(location_id),
      created_by: userId,
    });
  };

  updateCamera = async (userId: any, id: string, cameraData: any) => {
    if (cameraData.ip_address) {
      const existingIpAddress = await this.cameraRepository.findCameraByIpAddress(cameraData.ip_address);
      if (existingIpAddress && !existingIpAddress._id.equals(id)) {
        throw new ConflictError("IP address already exists");
      }
    }

    if (cameraData.connection_string) {
      const existingConnectionString = await this.cameraRepository.findCameraByConnectionString(cameraData.connection_string);
      if (existingConnectionString && !existingConnectionString._id.equals(id)) {
        throw new ConflictError("Connection string already exists");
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

  startCamera = async (camera_id: string, connection_string: string) => {
    try {
      const res = await fetch(`${AI_SERVER_URL}/start`, {
        method: 'POST',
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          camera_id: camera_id,
          connection_string: connection_string
        })
      });
      
      if (!res.ok) throw new Error(`AI Server responded with status: ${res.status}`);
      return await res.json();
      
    } catch (error) {
      console.error("Lỗi startCamera (AI Server):", error);
      throw new BadGatewayError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }
  };
  
  stopCamera = async () => {
    try {
      const res = await fetch(`${AI_SERVER_URL}/stop`, { method: 'POST' });
      
      if (!res.ok) throw new Error(`AI Server responded with status: ${res.status}`);
      return await res.json();

    } catch (error) {
      console.error("Lỗi stopCamera (AI Server):", error);
      throw new BadGatewayError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }
  };

  checkConnection = async (url: string) => {
    try {
      const res = await fetch(`${AI_SERVER_URL}/check_connection?url=${encodeURIComponent(url)}`, { method: 'GET' });
      
      if (!res.ok) throw new Error(`AI Server responded with status: ${res.status}`);
      return await res.json();

    } catch (error) {
      console.error("Lỗi checkConnection (AI Server):", error);
      throw new BadGatewayError("Không thể kết nối đến AI Server. Vui lòng kiểm tra lại Uvicorn.");
    }
  };

  advancedQuery = async (filter: any, page: number, limit: number) => {
    const sql = filter.sql as string;
    let parsed: ReturnType<typeof SQLParser.parseSQL>;
    try {
      parsed = SQLParser.parseSQL(sql);
    } catch (err) {
      throw new Error(`Invalid SQL: ${(err as Error).message}`);
    }

    if (parsed.collection !== "cameras") {
      throw new Error(`Invalid collection: ${parsed.collection}`);
    }

    // calculate skip for pagination
    const skip = (page - 1) * limit;

    let data: any[] = [];
    let total: number = 0;

    try {
      if (parsed.type === "query") {
        const maxLimit = parsed.limit ?? limit;
        data = await this.cameraRepository.findPaged(
          parsed.query || {},
          parsed.projection || {},
          skip,
          Math.min(maxLimit, limit)
        );

        total = await this.cameraRepository.countDoc(parsed.query || {});
      } else if (parsed.type === "aggregate") {
        data = await this.cameraRepository.aggregate([
          ...parsed.pipeline,
          { $skip: skip },
          { $limit: limit },
        ]);
        const [countObj] = await this.cameraRepository.aggregate([
          ...parsed.pipeline,
          { $count: "count" },
        ]);
        total = countObj?.count || 0;
      }
    } catch (exp) {
      console.error(exp);
      return { total, data };
    } finally {
      return { total, data };
    }
  };
}
