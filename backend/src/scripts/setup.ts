import mongoose, { Types } from "mongoose";
import { PermissionRepository } from "../repositories/permission.repository";
import { RoleRepository } from "../repositories/role.repository";
import { UserRepository } from "../repositories/user.repository";
import { CameraRepository } from "../repositories/camera.repository";
import { LocationRepository } from "../repositories/location.repository";
import { SeverityRepository } from "../repositories/severity.repository";
import { BehaviorRepository } from "../repositories/behavior.repository";
import { AbnormalSettingRepository } from "../repositories/abnormal-setting.repository";
import { PersonRepository } from "../repositories/person.repository";
import { PositionRepository } from "../repositories/position.repository";
import { Permissions } from "../enums/permissions.enum";
import { connectToDB } from "../config/mongoose";
import readline from "readline";
import bcrypt from "bcryptjs";
import { CameraStatus } from "../enums/camera.enum";
import { Gender } from "../enums/gender.enum";

// Icons display on console
const ICONS = {
    success: "✅",
    info: "ℹ️",
    error: "❌",
    question: "❓",
};

const permissionRepository = new PermissionRepository();
const roleRepository = new RoleRepository();
const userRepository = new UserRepository();
const cameraRepository = new CameraRepository();
const locationRepository = new LocationRepository();
const severityRepository = new SeverityRepository();
const behaviorRepository = new BehaviorRepository();
const abnormalSettingRepository = new AbnormalSettingRepository();
const personRepository = new PersonRepository();
const positionRepository = new PositionRepository();

let locationIds: Types.ObjectId[] = []
let severityIds: Types.ObjectId[] = []
let behaviorIds: Types.ObjectId[] = []
let positionIds: Types.ObjectId[] = []

// Yes/No question function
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

// Add Permissions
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

// Add Roles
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

// Add Users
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

// Add Locations
const addLocations = async () => {
    const add = await askQuestion("Do you want to add Locations?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Locations.`);
        return;
    }

    const locations = [
        {
            location_code: "LOC001",
            location_name: "AIRC",
            description: "Artificial Intelligence Research Center."
        },
        {
            location_code: "LOC002",
            location_name: "Central Server Room",
            description: "Area housing main servers."
        },
        {
            location_code: "LOC003",
            location_name: "Staff Parking Lot",
            description: "Parking area for staff."
        },
        {
            location_code: "LOC004",
            location_name: "Main Building Lobby",
            description: "The main entrance and lobby of the building."
        },
        {
            location_code: "LOC005",
            location_name: "Specialized Equipment Room",
            description: "Room containing high-value research equipment."
        },
        {
            location_code: "LOC006",
            location_name: "Data Storage Room",
            description: "Storage room for important documents and data."
        }
    ];
    

    for (const location of locations) {
        try {
            const existingLocation = await locationRepository.findLocationByCode(
                location.location_code
            );
            if (existingLocation) {
                console.log(
                    `${ICONS.info} Location '${location.location_code}' already exists.`
                );
                continue;
            }

            const locationToSave = await locationRepository.create(location);
            locationIds.push(locationToSave._id);
            console.log(
                `${ICONS.success} Location '${location.location_code}' added successfully.`
            );
        } catch (err: any) {
            console.error(
                `${ICONS.error} Error adding location '${location.location_code}':`,
                err.message
            );
        }
    }
};

// Add Cameras
const addCameras = async () => {
    const add = await askQuestion("Do you want to add Cameras?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Cameras.`);
        return;
    }

    const cameras = [
        {
            camera_code: "CAM001",
            camera_name: "AIRC Lab - Camera 1",
            ip_address: "192.168.1.10",
            port: 8080,
            connection_string: "192.168.1.10:8080",
            resolution: "1920x1080",
            fps: 30,
            location_id: locationIds[0],
            status: CameraStatus.ACTIVE
        },
        {
            camera_code: "CAM002",
            camera_name: "Central Server Room - Camera 1",
            ip_address: "192.168.1.11",
            port: 8081,
            connection_string: "192.168.1.11:8081",
            resolution: "1920x1080",
            fps: 30,
            location_id: locationIds[1],
            status: CameraStatus.ACTIVE
        },
        {
            camera_code: "CAM003",
            camera_name: "Staff Parking Lot - Camera 1",
            ip_address: "192.168.1.12",
            port: 8082,
            connection_string: "192.168.1.12:8082",
            resolution: "1920x1080",
            fps: 30,
            location_id: locationIds[2],
            status: CameraStatus.ACTIVE
        },
        {
            camera_code: "CAM004",
            camera_name: "Main Building Lobby - Camera 1",
            ip_address: "192.168.1.13",
            port: 8083,
            connection_string: "192.168.1.13:8083",
            resolution: "1920x1080",
            fps: 30,
            location_id: locationIds[3],
            status: CameraStatus.ACTIVE
        },
        {
            camera_code: "CAM005",
            camera_name: "Specialized Equipment Room - Camera 1",
            ip_address: "192.168.1.14",
            port: 8084,
            connection_string: "192.168.1.14:8084",
            resolution: "1920x1080",
            fps: 30,
            location_id: locationIds[4],
            status: CameraStatus.ACTIVE
        },
        {
            camera_code: "CAM006",
            camera_name: "Data Storage Room - Camera 1",
            ip_address: "192.168.1.15",
            port: 8085,
            connection_string: "192.168.1.15:8085",
            resolution: "1920x1080",
            fps: 30,
            location_id: locationIds[5],
            status: CameraStatus.ACTIVE
        }
    ];
    
    for (const camera of cameras) {
        try {
            const existingCamera = await cameraRepository.findCameraByName(
                camera.camera_code
            );
            if (existingCamera) {
                console.log(
                    `${ICONS.info} Camera '${camera.camera_code}' already exists.`
                );
                continue;
            }

            await cameraRepository.create(camera);
            console.log(
                `${ICONS.success} Camera '${camera.camera_code}' added successfully.`
            );
        } catch (err: any) {
            console.error(
                `${ICONS.error} Error adding camera '${camera.camera_code}':`,
                err.message
            );
        }
    }
}

// Add Severities
const addSeverities = async () => {
    const add = await askQuestion("Do you want to add Severities?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Severities.`);
        return;
    }

    const severities = [
        {
            severity_code: "SEV001",
            severity_name: "Low",
            level: 1,
            description: "Minor security incident with minimal impact."
        },
        {
            severity_code: "SEV002",
            severity_name: "Moderate",
            level: 2,
            description: "Noticeable security event that requires attention."
        },
        {
            severity_code: "SEV003",
            severity_name: "High",
            level: 3,
            description: "Serious incident with potential consequences."
        },
        {
            severity_code: "SEV004",
            severity_name: "Critical",
            level: 4,
            description: "Severe incident posing immediate threat to safety or assets."
        }
    ];

    for (const severity of severities) {
        try {
            const existingSeverity = await severityRepository.findSeverityByCode(
                severity.severity_code
            );
            if (existingSeverity) {
                console.log(
                    `${ICONS.info} Severity '${severity.severity_code}' already exists.`
                );
                continue;
            }

            const severityToSave = await severityRepository.create(severity);
            severityIds.push(severityToSave._id);
            console.log(
                `${ICONS.success} Severity '${severity.severity_code}' added successfully.`
            );
        } catch (err: any) {
            console.error(
                `${ICONS.error} Error adding severity '${severity.severity_code}':`,
                err.message
            );
        }
    }
}

// Add Behaviors
const addBehaviors = async () => {
    const add = await askQuestion("Do you want to add Behaviors?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Behaviors.`);
        return;
    }

    const behaviors = [
        {
            behavior_code: "BEH001",
            behavior_name: "Loitering",
            description: "A person lingering or remaining in an area for an unusually long period without a clear purpose."
        },
        {
            behavior_code: "BEH002",
            behavior_name: "Fighting",
            description: "Physical altercation or aggressive interaction between two or more individuals."
        },
        {
            behavior_code: "BEH003",
            behavior_name: "Running",
            description: "A person running in a restricted or sensitive area, which may indicate an emergency or suspicious activity."
        },
        {
            behavior_code: "BEH004",
            behavior_name: "Falling Down",
            description: "A person collapsing or falling, possibly indicating a health emergency or accident."
        }
    ];

    for (const behavior of behaviors) {
        try {
            const existingBehavior = await behaviorRepository.findBehaviorByCode(
                behavior.behavior_code
            );
            if (existingBehavior) {
                console.log(
                    `${ICONS.info} Behavior '${behavior.behavior_code}' already exists.`
                );
                continue;
            }

            const behaviorToSave = await behaviorRepository.create(behavior);
            behaviorIds.push(behaviorToSave._id);
            console.log(
                `${ICONS.success} Behavior '${behavior.behavior_code}' added successfully.`
            );
        } catch (err: any) {
            console.error(
                `${ICONS.error} Error adding behavior '${behavior.behavior_code}':`,
                err.message
            );
        }
    }
}

// Add Abnormal Settings
const addAbnormalSettings = async () => {
    const add = await askQuestion("Do you want to add Abnormal Settings?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Abnormal Settings.`);
        return;
    }

    const abnormalSettings = [
        {
            location_id: locationIds[0],
            severity_id: severityIds[3],
            behavior_id: behaviorIds[1],
            description: "",
            is_active: true
        },
        {
            location_id: locationIds[1],
            severity_id: severityIds[2],
            behavior_id: behaviorIds[0],
            description: "",
            is_active: true
        },
        {
            location_id: locationIds[2],
            severity_id: severityIds[1],
            behavior_id: behaviorIds[2],
            description: "",
            is_active: true
        },
        {
            location_id: locationIds[3],
            severity_id: severityIds[0],
            behavior_id: behaviorIds[3],
            description: "",
            is_active: true
        }
    ];

    for (const abnormalSetting of abnormalSettings) {
        try {
            await abnormalSettingRepository.create(abnormalSetting);
            console.log(
                `${ICONS.success} Abnormal Setting '${abnormalSetting.severity_id}' and '${abnormalSetting.behavior_id}' added successfully.`
            );
        } catch (err: any) {
            console.error(
                `${ICONS.error} Error adding abnormal setting '${abnormalSetting.severity_id}' and '${abnormalSetting.behavior_id}':`,
                err.message
            );
        }
    }
}

// Add Positions
const addPositions = async () => {
    const add = await askQuestion("Do you want to add Positions?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Positions.`);
        return;
    }

    const positions = [
        {
            position_code: "POS001",
            position_name: "Director",
            description: "The highest level of authority in the organization."
        },
        {
            position_code: "POS002",
            position_name: "Leader",
            description: "Responsible for overseeing specific departments or functions."
        },  
        {
            position_code: "POS003",
            position_name: "Staff",
            description: "Responsible for overseeing specific departments or functions."
        },
        {
            position_code: "POS004",
            position_name: "Intern",
            description: "Responsible for overseeing specific departments or functions."
        },

    ];  

    for (const position of positions) {
        try {
            const positionToSave = await positionRepository.create(position);
            positionIds.push(positionToSave._id);
            console.log(
                `${ICONS.success} Position '${position.position_code}' added successfully.`
            );
        } catch (err: any) {
            console.error(
                `${ICONS.error} Error adding position '${position.position_code}':`,
                err.message
            );
        }
    }
}

// Add Persons
const addPerson = async () => {
    const add = await askQuestion("Do you want to add Person?");
    if (!add) {
        console.log(`${ICONS.info} Skipped adding Person.`);
        return;
    }

    const people = [
        {
            person_code: "PER001",
            full_name: "Nguyen Van An",
            birth_date: new Date("1980-03-15"),
            gender: Gender.MALE,
            position_id: positionIds[0],
            phone_number: "0912345678",
            email: "an.nguyen@example.com",
            address: "Thanh Xuan District, Hanoi",
            latest_image_version: 1
        },
        {
            person_code: "PER002",
            full_name: "Tran Thi Bich",
            birth_date: new Date("1992-07-22"),
            gender: Gender.FEMALE,   
            position_id: positionIds[2],
            phone_number: "0987654321",
            email: "bich.tran@example.com",
            address: "Hoan Kiem District, Hanoi",
            latest_image_version: 1
        },
        {
            person_code: "PER003",
            full_name: "Le Minh Tuan",
            birth_date: new Date("1998-11-05"),
            gender: Gender.MALE,
            position_id: positionIds[3],
            phone_number: "0909123456",
            email: "tuan.le@example.com",
            address: "Cau Giay District, Hanoi",
            latest_image_version: 1
        },
        {
            person_code: "PER004",
            full_name: "Pham Thao My",
            birth_date: new Date("1987-05-30"),
            gender: Gender.FEMALE,   
            position_id: positionIds[1],
            phone_number: "0934567890",
            email: "my.pham@example.com",
            address: "Dong Da District, Hanoi",
            latest_image_version: 1
        },
        {
            person_code: "PER005",
            full_name: "Vu Quoc Dung",
            birth_date: new Date("1995-02-14"),
            gender: Gender.MALE,
            position_id: positionIds[2],
            phone_number: "0945678901",
            email: "dung.vu@example.com",
            address: "Hai Ba Trung District, Hanoi",
            latest_image_version: 1
        }
    ];
    

    for (const person of people) {
        try {
            await personRepository.create(person);
            console.log(
                `${ICONS.success} Person '${person.person_code}' added successfully.`
            );
        } catch (err: any) {
            console.error(
                `${ICONS.error} Error adding person '${person.person_code}':`,
                err.message
            );
        }
    }
}

// Main function
const main = async () => {
    await connectToDB();
    await addPermissions();
    await addRoles();
    await addUsers();
    await addLocations();
    await addCameras();
    await addSeverities();
    await addBehaviors();
    await addAbnormalSettings();
    await addPositions();
    await addPerson();
    
    console.log(`${ICONS.success} Setup completed.`);
    process.exit(0);
};

main().catch((err) => {
    console.error(`${ICONS.error} Error in setup:`, err.message);
    process.exit(1);
});
