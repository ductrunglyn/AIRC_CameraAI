import { Router } from "express";
import { CameraController } from "../controllers/camera.controller";
import { permissionMiddleware } from "../middleware/permission.middleware";
import { Permissions } from "../enums/permissions.enum";
import asyncHandler from "express-async-handler";
import { authMiddleware } from "../middleware/auth.middleware";
import accessHistoryMiddleware from "../middleware/access_log.middleware";

const cameraRouter: Router = Router();
const cameraController = new CameraController();

cameraRouter.get(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
    ],
    asyncHandler(cameraController.getAllCameras)
);

// New route for video streaming - no ID needed since there's only one stream
cameraRouter.get(
    "/stream",
    [],
    asyncHandler(cameraController.streamVideo)
);

// Khung SẠCH cho app điện thoại (mobile/) tự nhận diện. Bắt buộc đăng nhập.
cameraRouter.get(
    "/frame",
    [authMiddleware],
    asyncHandler(cameraController.frameForApp)
);

// Xem truoc trong luc quay khuon mat de ghi danh (khung hinh chua ve gi len).
cameraRouter.get(
    "/enroll-stream",
    [],
    asyncHandler(cameraController.streamEnrollment)
);

cameraRouter.get(
    "/dropdown",
    [],
    asyncHandler(cameraController.getCameraDropdown)
);

cameraRouter.get(
    "/check-connection",
    [],
    asyncHandler(cameraController.checkConnection)
);

// Danh sách camera kèm tình trạng kết nối (chấm xanh/đỏ ở trang Watch Stream)
cameraRouter.get(
    "/health",
    [],
    asyncHandler(cameraController.getCameraHealth)
);

// Công tắc bật/tắt từng phần mô hình AI (nhận diện khuôn mặt / người / hành động)
cameraRouter.get(
    "/ai-features",
    [],
    asyncHandler(cameraController.getAiFeatures)
);

cameraRouter.post(
    "/ai-features",
    [],
    asyncHandler(cameraController.setAiFeatures)
);

// Chào bằng giọng nói khi nhận ra người có trong CSDL.
// Phải khai báo TRƯỚC "/:id", nếu không Express coi "greetings" là một id camera.
cameraRouter.get(
    "/greetings",
    [],
    asyncHandler(cameraController.getGreetings)
);

cameraRouter.get(
    "/greetings/audio/:token",
    [],
    asyncHandler(cameraController.getGreetingAudio)
);

// Thời gian chờ trước khi chào lại cùng một người. Cũng phải khai TRƯỚC "/:id".
cameraRouter.get(
    "/greetings/settings",
    [],
    asyncHandler(cameraController.getGreetingSettings)
);

cameraRouter.post(
    "/greetings/settings",
    [],
    asyncHandler(cameraController.updateGreetingSettings)
);

cameraRouter.post(
    "/greetings/test",
    [],
    asyncHandler(cameraController.testGreeting)
);

cameraRouter.get(
    "/advanced",
    [],
    asyncHandler(cameraController.advancedQuery)
);

cameraRouter.get(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_DEVICE]),
    ],
    asyncHandler(cameraController.getCameraById)
);

cameraRouter.post(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.ADD_DEVICE]),
    ],
    asyncHandler(cameraController.createCamera)
);

cameraRouter.post(
    "/start",
    [],
    asyncHandler(cameraController.startCamera)
);

cameraRouter.post(
    "/stop",
    [],
    asyncHandler(cameraController.stopCamera)
);





// cameraRouter.post(
//     "/test-connection",
//     [
//         authMiddleware,
//         accessHistoryMiddleware,
//         permissionMiddleware([Permissions.TEST_DEVICE_CONNECTION]),
//     ],
//     asyncHandler(cameraController.testConnection)
// );

// cameraRouter.post(
//     "/:id/connect",
//     [
//         authMiddleware,
//         accessHistoryMiddleware,
//         permissionMiddleware([Permissions.CONNECT_DEVICE]),
//     ],
//     asyncHandler(cameraController.connectCamera)
// );

// cameraRouter.post(
//     "/:id/disconnect",
//     [
//         authMiddleware,
//         accessHistoryMiddleware,
//         permissionMiddleware([Permissions.CONNECT_DEVICE]),
//     ],
//     asyncHandler(cameraController.disconnectCamera)
// );

cameraRouter.put(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.EDIT_DEVICE]),
    ],
    asyncHandler(cameraController.updateCamera)
);

cameraRouter.delete(
    "/:id",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.DELETE_DEVICE]),
    ],
    asyncHandler(cameraController.deleteCamera)
);

export default cameraRouter;
