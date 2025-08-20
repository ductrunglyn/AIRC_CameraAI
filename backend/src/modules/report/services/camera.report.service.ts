import { z } from "zod";
import ConflictError from "../../../errors/conflict.error";
import NotFoundError from "../../../errors/not-found.error";
import { LocationRepository } from "../../../repositories/location.repository";
import { CreateLocationSchema } from "../../../validation/location.validation";
import { CameraModel } from "../../../models/camera.model";

export class CameraReportService {

    getCameras = async () => {
        const result = await CameraModel.aggregate([
            {
              $group: {
                _id: "$status",
                count: { $sum: 1 },
                names: {
                  $push: {
                    $concat: ["$camera_code", " - ", "$camera_name"]
                  }
                }
              }
            },
            {
              $project: {
                _id: 0,
                status: "$_id",
                count: 1,
                names: 1
              }
            }
          ]);
      
        const allStatuses = ["Active", "Offline", "Maintenance", "Error"];
        return allStatuses.map(status => {
          const found = result.find(r => r.status === status);
          return {
            status,
            count: found?.count || 0,
            camera_names: found?.names || []
          };
        });
      };
      
    
    
}