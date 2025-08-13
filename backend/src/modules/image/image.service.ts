import { z } from "zod";
import axios from "axios";
import { ImageRepository } from "./image.repository";
import ConflictError from "../../errors/conflict.error";
import NotFoundError from "../../errors/not-found.error";
import BadGatewayError from "../../errors/bad-gateway.error";
import BadRequestError from "../../errors/bad-request.error";
import cloudinary from "../../config/cloudinary.config";
import fs from "fs";
import { PersonModel } from "../../modules/person/person.model";
import { CreateImageSchema } from "./image.validation";

export class ImageService {
    private readonly imageRepository: ImageRepository;

    constructor() {
        this.imageRepository = new ImageRepository();
    }

    listAllImages = async (filterParams: any, page: number, limit: number) => {
      const filter: any = {};

      if (filterParams.person_id) {
        filter["person_id"] = filterParams.person_id;
      }

      if (filterParams.version) {
        filter["version"] = filterParams.version;
      }

      if (filterParams.public_id) {
        filter["public_id"] = filterParams.public_id;
      }

      if (filterParams.url) {
        filter["image_url"] = filterParams.url;
      }

      const total = await this.imageRepository.count(filter);
      const images = await this.imageRepository.findAll(filter, page, limit);

      return { total, images };
    }

    createImage = async (userId: any, imageData: z.infer<typeof CreateImageSchema>) => {

        return await this.imageRepository.create({
          ...imageData,
          created_by: userId,
        });
    }

    uploadImage = async (personId: string, version: number, files: Express.Multer.File[]) => {
        const person = await PersonModel.findById(personId);
        if (!person) {
          throw new NotFoundError("Person not found");
        }
    
        const personCode = person.person_code;
    
        let targetVersion = version;

        const folderPath = `people_images/${personCode}`;
    
        if (!version || version < 1) {
          try {
            const result = await cloudinary.api.sub_folders(folderPath);
    
            const versionNumbers = result.folders
              .map((f: { name: string }) => parseInt(f.name))
              .filter((v: number) => !isNaN(v));
    
            const max = versionNumbers.length > 0 ? Math.max(...versionNumbers) : 0;
            targetVersion = max + 1;

            await updateLatestImageVersion(personId, targetVersion);
            
          } catch (error: any) {
            if (error?.error?.http_code === 404) {
              targetVersion = 1;
            } else {
              throw error;
            }
          }
        }
    
        const targetPath = `people_images/${personCode}/${targetVersion}`;
        const results = await Promise.all(files.map(async (file) => {
          const uploadResult = await cloudinary.uploader.upload(file.path, {
            folder: targetPath,
            use_filename: true,
            unique_filename: false,
            overwrite: true,
          });
    
          fs.unlinkSync(file.path);

          return await this.imageRepository.create({
            person_id: personId,
            version: targetVersion,
            public_id: uploadResult.public_id,
            image_url: uploadResult.secure_url,
          });
        }));
    
        return { version: targetVersion, uploaded: results };
      };

      deleteImage = async (image_id: string) => {
        const image = await this.imageRepository.findById(image_id);

        if (!image) {
          throw new NotFoundError("Image not found");
        }
        
        await cloudinary.uploader.destroy(image.public_id);

        return this.imageRepository.deleteById(image_id);
      }

      deleteImageByVersion = async (personId: string, version: number) => {
        const images = await this.imageRepository.findAll({ person_id: personId, version: version });

        if (!images || images.length === 0) {
          return { success: false, message: "No images found for this version" };
        }

        const publicIds = images.map(img => img.image_url);
        if (publicIds.length) {
          await cloudinary.api.delete_resources(publicIds);
        }

        await this.imageRepository.deleteMany({ person_id: personId, version: version });

        return { success: true, deleted: publicIds.length };
      };
}

async function updateLatestImageVersion(personId: string, version: number) {
    try {
        const url = `${process.env.NEXT_PUBLIC_API_BASE_URL}/people/${personId}`;
        const data = { latest_image_version: version };

        const res = await axios.put(url, data);
        return res.data;
    } catch (error: any) {
        throw new BadGatewayError("Failed to update lastest image version");
    }
}
