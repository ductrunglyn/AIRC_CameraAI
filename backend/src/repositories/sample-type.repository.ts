import { ISampleType } from "../interfaces/sample-type.interface";
import { SampleTypeModel } from "../models/sample-type.model";
import { BaseRepository } from "./base.repository";

export class SampleTypeRepository extends BaseRepository<ISampleType> {
    constructor() {
        super(SampleTypeModel);
    }
}