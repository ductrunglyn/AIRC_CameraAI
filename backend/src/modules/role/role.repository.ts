import { FilterQuery, QueryOptions, UpdateQuery } from "mongoose";
import { IRole } from "./role.interface";
import { RoleModel } from "./role.model";
import { count } from "console";
import { BaseRepository } from "../../shared/base/base.repository";

export class RoleRepository extends BaseRepository<IRole> {
    constructor() {
        super(RoleModel);
    }

    findRoleByName(name: string) {
        return RoleModel.findOne({ name });
    }
}
