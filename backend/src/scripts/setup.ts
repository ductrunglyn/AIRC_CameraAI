import mongoose from "mongoose";
import { PermissionRepository } from "../repositories/permission.repository";
import { RoleRepository } from "../repositories/role.repository";
import { UserRepository } from "../repositories/user.repository";
import { Permissions } from "../enums/permissions.enum";
import { connectToDB } from "../config/mongoose";
import readline from "readline";
import bcrypt from "bcryptjs";
import { TestIndexRepository } from "../repositories/test-index.repository";
import csv from "csv-parser";
import * as fs from "fs";
import { SampleTypeRepository } from "../repositories/sample-type.repository";
import { add } from "winston";
import test from "node:test";
import { TestListRepository } from "../repositories/test-list.repository";

// Các icon hiển thị trên console
const ICONS = {
    success: "✅",
    info: "ℹ️",
    error: "❌",
    question: "❓",
};

const testIndexRepository = new TestIndexRepository();
const sampleTypeRepository = new SampleTypeRepository();
const testListRepository = new TestListRepository();
const permissionRepository = new PermissionRepository();
const roleRepository = new RoleRepository();
const userRepository = new UserRepository();

// Hàm hỏi Yes/No
const askQuestion = (question: string): Promise<boolean> => {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    return new Promise((resolve) => {
        rl.question(`${ICONS.question} ${question} (y/n): `, (answer) => {
            rl.close();
            resolve(answer.toLowerCase() === "y");
        });
    });
};

const isNumeric = (value: string): boolean => {
    return !isNaN(parseFloat(value)) && isFinite(Number(value));
};

// Thêm các Test Index
const addTestIndexes = async () => {
    const add = await askQuestion("Do you want to add Test Indexes?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Test Indexes.`);
        return;
    }

    const results: any[] = [];
    const csvFilePath = "src/data/test_indices_data.csv";

    if (!fs.existsSync(csvFilePath)) {
        console.error(`❌ File ${csvFilePath} không tồn tại`);
        process.exit(1);
    }

    fs.createReadStream(csvFilePath)
        .pipe(csv({ mapHeaders: ({ header }) => header.trim() }))
        .on("data", (data) => {
            // Thêm từng dòng vào mảng results
            results.push(data);
        })
        .on("end", async () => {
            console.log(
                `${ICONS.info} Đã đọc ${results.length} dòng dữ liệu từ file CSV`
            );

            // console.log(results);

            // Chuyển đổi và lưu dữ liệu
            try {
                for (const row of results) {
                    const isManNumeric = isNumeric(row["BT Nam"]);
                    const isWomanNumeric = isNumeric(row["BT Nữ"]);
                    const testIndexData = {
                        test_index_code: row["Mã"],
                        index_name: row["Tên"],
                        alias: row["Viết tắt"],
                        unit: row["ĐVT"],
                        limit: parseFloat(row["Phần Lẻ"]) || 0,
                        value_type:
                            isManNumeric && isWomanNumeric
                                ? "Number"
                                : "String",
                        normal_values: {
                            man: row["BT Nam"],
                            woman: row["BT Nữ"],
                            baby: "",
                        },
                    };

                    // console.log(testIndexData);

                    // Lưu vào MongoDB
                    await testIndexRepository.create(testIndexData);
                }
            } catch (err) {
                console.error(`${ICONS.error} Error adding Test Indexes:`, err);
            }
        });
};

// Thêm các Sample Types

const addSampleTypes = async () => {
    const add = await askQuestion("Do you want to add Sample Types?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Sample Types.`);
        return;
    }

    const sampleTypes = [
        {
            sample_type_code: "S001",
            type_name: "Máu",
            storage_conditions: "Bảo quản ở nhiệt độ thấp",
        },
        {
            sample_type_code: "S002",
            type_name: "Nước tiểu",
            storage_conditions: "Bảo quản ở nhiệt độ thường",
        },
        {
            sample_type_code: "S003",
            type_name: "Nước dãi",
            storage_conditions: "Bảo quản ở nhiệt độ thấp",
        },
        {
            sample_type_code: "S004",
            type_name: "Phân",
            storage_conditions: "Bảo quản ở nhiệt độ thấp",
        },
    ];

    for (const sampleType of sampleTypes) {
        try {
            await sampleTypeRepository.create(sampleType);
        } catch (err) {
            console.log(
                `${ICONS.info} Sample Type '${sampleType.type_name}' already exists.`
            );
        }
    }
    console.log(
        `${ICONS.success} Sample Types added or verified successfully.`
    );
};

// Thêm Test List
const addTestLists = async () => {
    const add = await askQuestion("Do you want to add Test Lists?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Test Lists.`);
        return;
    }

    const samples = await sampleTypeRepository.findAll();
    const sampleMap = Object.fromEntries(
        samples.map((sample) => [sample.type_name, sample])
    );

    const testIndices = await testIndexRepository.findAll();

    const testLists = [
        {
            test_list_name: "Xét nghiệm máu cơ bản",
            description:
                "Kiểm tra các chỉ số cơ bản trong máu bao gồm hồng cầu, bạch cầu, tiểu cầu.",
            status: true,
            sample_type_id: sampleMap["Máu"]._id,
            test_index_array: [
                {
                    test_index_code:
                        testIndices[
                            Math.floor(Math.random() * testIndices.length)
                        ]._id,
                    display_order: 1,
                },
                {
                    test_index_code:
                        testIndices[
                            Math.floor(Math.random() * testIndices.length)
                        ]._id,
                    display_order: 2,
                },
            ],
        },
        {
            test_list_name: "Xét nghiệm nước tiểu",
            description:
                "Kiểm tra các thành phần hóa học và tế bào trong nước tiểu.",
            status: true,
            sample_type_id: sampleMap["Nước tiểu"]._id,
            test_index_array: [
                {
                    test_index_code:
                        testIndices[
                            Math.floor(Math.random() * testIndices.length)
                        ]._id,
                    display_order: 1,
                },
            ],
        },
        {
            test_list_name: "Xét nghiệm nước dãi",
            description: "Phân tích nước dãi để kiểm tra tình trạng sức khỏe.",
            status: false,
            sample_type_id: sampleMap["Nước dãi"]._id,
            test_index_array: [
                {
                    test_index_code:
                        testIndices[
                            Math.floor(Math.random() * testIndices.length)
                        ]._id,
                    display_order: 1,
                },
                {
                    test_index_code:
                        testIndices[
                            Math.floor(Math.random() * testIndices.length)
                        ]._id,
                    display_order: 2,
                },
            ],
        },
    ];

    for (const testList of testLists) {
        try {
            await testListRepository.create(testList);
        } catch (err) {
            console.log(
                `${ICONS.info} Test List '${testList.test_list_name}' already exists.`
            );
        }
    }
};

// Thêm các Permission
const addPermissions = async () => {
    const add = await askQuestion("Do you want to add Permissions?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Permissions.`);
        return;
    }

    const permissions = Object.values(Permissions).map((permission) => ({
        name: permission,
        description: `Description for ${permission}`,
    }));

    for (const permission of permissions) {
        try {
            await permissionRepository.create(permission);
        } catch (err) {
            console.log(
                `${ICONS.info} Permission '${permission.name}' already exists.`
            );
        }
    }
    console.log(`${ICONS.success} Permissions added or verified successfully.`);
};

// Tạo các Role
const addRoles = async () => {
    const add = await askQuestion("Do you want to add Roles?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Roles.`);
        return;
    }

    const allPermissions = await permissionRepository.findAll();
    const permissionsMap = Object.fromEntries(
        allPermissions.map((perm) => [perm.name, perm])
    );

    const roles = [
        {
            name: "Admin",
            permissions: [],
            description: "Đây là role Admin, có tất cả các quyền.",
            grantAll: true,
        },
        {
            name: "Bác Sỹ CNXN",
            permissions: [
                permissionsMap[Permissions.LIST_ALL_USERS],
                permissionsMap[Permissions.GET_USER],
                permissionsMap[Permissions.EDIT_USER],
            ],
            description: "Đây là role Bác Sỹ CNXN",
            grantAll: false,
        },
        {
            name: "KTV lấy mẫu",
            permissions: [permissionsMap[Permissions.LIST_ALL_ACCESS_HISTORY]],
            description: "Đây là role KTV lấy mẫu",
            grantAll: false,
        },
        {
            name: "KTV xét nghiệm",
            permissions: [
                permissionsMap[Permissions.LIST_ALL_PERMISSIONS],
                permissionsMap[Permissions.GET_PERMISSION],
            ],
            description: "Đây là role KTV xét nghiệm",
            grantAll: false,
        },
    ];

    for (const role of roles) {
        try {
            await roleRepository.create(role);
        } catch (err) {
            console.log(`${ICONS.info} Role '${role.name}' already exists.`);
        }
    }
    console.log(`${ICONS.success} Roles added or verified successfully.`);
};

// Tạo các User
const addUsers = async () => {
    const add = await askQuestion("Do you want to add Users?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Users.`);
        return;
    }

    const roles = await roleRepository.findAll();
    const roleMap = Object.fromEntries(roles.map((role) => [role.name, role]));

    const users = [
        {
            username: "admin",
            password: "123456",
            roles: [roleMap["Admin"]],
            detail_user: {
                user_code: "ADMIN001",
                name: "Admin User",
                birth_date: new Date("1980-01-01"),
                address: "Admin Address",
                gender: "Male",
            },
        },
        {
            username: "doctor",
            password: "123456",
            roles: [roleMap["Bác Sỹ CNXN"]],
            detail_user: {
                user_code: "DOCTOR001",
                name: "Doctor User",
                birth_date: new Date("1985-02-02"),
                address: "Doctor Address",
                gender: "Female",
            },
        },
        {
            username: "ktv_sample",
            password: "123456",
            roles: [roleMap["KTV lấy mẫu"]],
            detail_user: {
                user_code: "SAMPLE001",
                name: "Sample Technician",
                birth_date: new Date("1990-03-03"),
                address: "Technician Address",
                gender: "Male",
            },
        },
        {
            username: "ktv_test",
            password: "123456",
            roles: [roleMap["KTV xét nghiệm"]],
            detail_user: {
                user_code: "TEST001",
                name: "Testing Technician",
                birth_date: new Date("1995-04-04"),
                address: "Testing Address",
                gender: "Other",
            },
        },
    ];

    for (const user of users) {
        try {
            const existingUser = await userRepository.findUserByUsername(
                user.username
            );
            if (existingUser) {
                console.log(
                    `${ICONS.info} User '${user.username}' already exists.`
                );
                continue;
            }

            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(user.password, salt);
            user.password = hashedPassword;

            await userRepository.create(user);
            console.log(
                `${ICONS.success} User '${user.username}' added successfully.`
            );
        } catch (err: any) {
            console.error(
                `${ICONS.error} Error adding user '${user.username}':`,
                err.message
            );
        }
    }
};

// Main function
const main = async () => {
    await connectToDB();
    await addTestIndexes();
    await addSampleTypes();
    await addTestLists();
    await addPermissions();
    await addRoles();
    await addUsers();
    console.log(`${ICONS.success} Setup completed.`);
    process.exit(0);
};

main().catch((err) => {
    console.error(`${ICONS.error} Error in setup:`, err.message);
    process.exit(1);
});
