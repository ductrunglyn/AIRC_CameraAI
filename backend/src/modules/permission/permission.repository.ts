import { FilterQuery, QueryOptions, UpdateQuery } from "mongoose";
import { IPermission } from "./permission.interface";
import { PermissionModel } from "./permission.model";
import { BaseRepository } from "../../shared/base/base.repository";

export class PermissionRepository extends BaseRepository<IPermission> {
    constructor() {
        super(PermissionModel);
    }

    findPermissionByName(name: string) {
        return PermissionModel.findOne({ name });
    }
}
