import { IAccessHistory } from "./access-history.interface";
import { AccessHistoryModel } from "./access-history.model";
import { BaseRepository } from "../../shared/base/base.repository";

export class AccessHistoryRepository extends BaseRepository<IAccessHistory> {
    constructor() {
        super(AccessHistoryModel);
    }
}
