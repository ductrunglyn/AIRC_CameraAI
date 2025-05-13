import { ISample } from "../interfaces/sample.interface";
import { SampleModel } from "../models/sample.model";
import { BaseRepository } from "./base.repository";

export class SampleRepository extends BaseRepository<ISample> {
    constructor() {
        super(SampleModel);
    }
}
