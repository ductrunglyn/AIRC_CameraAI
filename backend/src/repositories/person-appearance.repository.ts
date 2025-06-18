import { IPersonAppearance } from "../interfaces/person-appearance.interface";
import { PersonAppearanceModel } from "../models/person-appearance.model";
import { BaseRepository } from "./base.repository";

export class PersonAppearanceRepository extends BaseRepository<IPersonAppearance> {
    constructor() {
        super(PersonAppearanceModel);
    }
}
