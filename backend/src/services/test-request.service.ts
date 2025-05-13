import mongoose from "mongoose";

import { z } from "zod";

import NotFoundError from "../errors/not-found.error";

import { CreateTestRequestSchema } from "../validation/test-request.validation";

import { TestRequestRepository } from "../repositories/test-request.repository";
import { TestRequestTestListRepository } from "../repositories/test-request-test-list.repository";
import { TestListRepository } from "../repositories/test-list.repository";

export class TestRequestService {
    private readonly testRequestRepository: TestRequestRepository;
    private readonly testRequestTestListRepository: TestRequestTestListRepository;
    private readonly testListRepository: TestListRepository;

    constructor() {
        this.testRequestRepository = new TestRequestRepository();
        this.testRequestTestListRepository =
            new TestRequestTestListRepository();
        this.testListRepository = new TestListRepository();
    }

    createTestRequest = async (
        userId: any,
        data: z.infer<typeof CreateTestRequestSchema>
    ) => {
        const { test_request, test_lists } = data;

        const session = await mongoose.startSession();
        session.startTransaction();

        try {
            const testRequestDoc =
                await this.testRequestRepository.createWithTransaction(
                    {
                        ...test_request,
                        createdBy: userId,
                    },
                    session
                );

            // Kiểm tra tính hợp lệ của test_list_code
            const testListDocs = await this.testListRepository.findAll({
                _id: { $in: test_lists },
            });

            if (testListDocs.length !== test_lists.length) {
                throw new NotFoundError("Some test lists are not found");
            }

            const testRequestTestListData = testListDocs.map((testList) => ({
                test_list_code: testList._id,
                test_list_name: testList.test_list_name,
                test_request_code: testRequestDoc[0]._id,
            }));

            const testRequestTestListDocs =
                await this.testRequestTestListRepository.createMany(
                    testRequestTestListData,
                    session
                );

            await this.testRequestRepository.updateById(
                testRequestDoc[0]._id.toString(),
                {
                    test_request_test_list_array: testRequestTestListDocs.map(
                        (doc) => doc._id
                    ),
                },
                session
            );

            await session.commitTransaction();
        } catch (error) {
            await session.abortTransaction();
            throw error;
        } finally {
            session.endSession();
        }

        // this.TestRequestTestListRepository.
    };

    listAllTestRequests = async (page: number, limit: number) => {
        const total = await this.testRequestRepository.count();

        const testRequests = await this.testRequestRepository.findAll(
            {},
            page,
            limit
        ).populate({
            path: "test_request_test_list_array",
            populate: {
                path: "test_list_code",
            },
        });

        return { total, testRequests };
    };
}
