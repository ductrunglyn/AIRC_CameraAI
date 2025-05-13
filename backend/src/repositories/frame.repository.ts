import { IFrame } from "../interfaces/frame.interface";
import { FrameModel } from "../models/frame.model";
import { BaseRepository } from "./base.repository";

export class FrameRepository extends BaseRepository<IFrame> {
    constructor() {
        super(FrameModel);
    }
}