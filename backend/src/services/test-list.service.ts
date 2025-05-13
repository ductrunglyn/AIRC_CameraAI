import NotFoundError from "../errors/not-found.error";
import { TestListRepository } from "../repositories/test-list.repository";

export class TestListService {
    private readonly testListRepository: TestListRepository;

    constructor() {
        this.testListRepository = new TestListRepository();
    }

    listAllTestIndices = async (page: number, limit: number) => {
        const total = await this.testListRepository.count();

        const testIndices = await this.testListRepository.findAll(
            {},
            page,
            limit
        );

        return { total, testIndices };
    };

    getTestListById = async (id: string) => {
        const testList = await this.testListRepository.findById(id);
        if (!testList) {
            throw new NotFoundError("Sample type not found");
        }
        return testList;
    };
}
