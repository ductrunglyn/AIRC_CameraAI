import { raw, Request, Response } from "express";
import { LocationService } from "../services/location.service";
import { CreateLocationSchema, UpdateLocationSchema } from "../validation/location.validation";
import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";

export class LocationController {
    private readonly locationService: LocationService;

    constructor() {
        this.locationService = new LocationService();
    }

    getAllLocations = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;

        const { total, locations } = await this.locationService.getAllLocations(
            filter,
            page,
            limit
        );

        res.status(200).json({
            page,
            limit,
            total,
            pages: Math.ceil(total / limit),
            data: locations,
            success: true,
        });
    };

    getLocationById = async (req: Request, res: Response): Promise<void> => {
        const { id } = idSchema.parse(req.params);

        const location = await this.locationService.getLocationById(id);

        res.status(200).json({
            data: location,
            success: true,
        });
    };

    getLocationDropdown = async (req: Request, res: Response): Promise<void> => {
        const locations = await this.locationService.getLocationDropdown();

        res.status(200).json({
            data: locations,
            success: true,
        });
    };
    
    createLocation = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;

        const locationData = CreateLocationSchema.parse(req.body);
        const location = await this.locationService.createLocation(
            userId,
            locationData
        );

        res.status(201).json({
            message: "Location created successfully",
            success: true,
            data: location,
        });
    };

    updateLocation = async (req: Request, res: Response): Promise<void> => {
        const userId = req.userData ? req.userData.userId : null;
        

        const { id } = idSchema.parse(req.params);
        

        const locationData = UpdateLocationSchema.parse(req.body);

        const location = await this.locationService.updateLocation(
            userId,
            id,
            locationData
        );

        if (!location) {
            throw new NotFoundError("Location not found");
        }

        res.status(200).json({
            message: "Location updated successfully",
            success: true,
            data: location,
        });
    };

    deleteLocation = async (req: Request, res: Response) => {
        const { id } = idSchema.parse(req.params);

        await this.locationService.deleteLocation(id);

        res.status(200).json({
            message: "Location deleted successfully",
            success: true,
        });
    };

    advancedQuery = async (req: Request, res: Response): Promise<void> => {
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const filter = req.query;
        const { total, data } = await this.locationService.advancedQuery(
        filter,
        page,
        limit
        );
        res
        .status(200)
        .json({
            page,
            limit,
            pages: Math.ceil(total / limit),
            total,
            data: data,
            success: true,
        });
    };
}
