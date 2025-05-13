import { ITestResult } from "../interfaces/test-result.interface";
import { TestResultModel } from "../models/test-result.model";
import { BaseRepository } from "./base.repository";

export class TestResultRepository extends BaseRepository<ITestResult> {
    constructor() {
        super(TestResultModel);
    }
}
