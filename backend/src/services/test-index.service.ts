import NotFoundError from "../errors/not-found.error";
import { TestIndexRepository } from "../repositories/test-index.repository";

export class TestIndexService {
    private readonly testIndexRepository: TestIndexRepository;

    constructor() {
        this.testIndexRepository = new TestIndexRepository();
    }

    listAllTestIndices = async (page: number, limit: number) => {
        const total = await this.testIndexRepository.count();

        const testIndices = await this.testIndexRepository.findAll(
            {},
            page,
            limit
        );

        return { total, testIndices };
    };

    getTestIndexById = async (id: string) => {
        const testIndex = await this.testIndexRepository.findById(id);
        if (!testIndex) {
            throw new NotFoundError("Sample type not found");
        }
        return testIndex;
    };
}
