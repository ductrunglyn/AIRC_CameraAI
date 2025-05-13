import NotFoundError from "../errors/not-found.error";
import { SampleTypeRepository } from "../repositories/sample-type.repository";

export class SampleTypeService {
    private readonly sampleTypeRepository: SampleTypeRepository;

    constructor() {
        this.sampleTypeRepository = new SampleTypeRepository();
    }

    listAllSampleTypes = async (page: number, limit: number) => {
        const total = await this.sampleTypeRepository.count();

        const sampleTypes = await this.sampleTypeRepository.findAll(
            {},
            page,
            limit
        );

        return { total, sampleTypes };
    };

    getSampleTypeById = async (id: string) => {
        const sampleType = await this.sampleTypeRepository.findById(id);
        if (!sampleType) {
            throw new NotFoundError("Sample type not found");
        }
        return sampleType;
    };
}
