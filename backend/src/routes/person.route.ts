import { Router } from "express";
import { PersonController } from "../controllers/person.controller";
import asyncHandler from "express-async-handler";

const personRouter: Router = Router();
const personController = new PersonController();

personRouter.get(
    "/:id",
    [
        // authMiddleware, accessHistoryMiddleware,
        // permissionMiddleware([Permissions.GET_USER]),
    ],
    asyncHandler(personController.getPersonById)
);

personRouter.get(
    "/",
    [
        // authMiddleware, accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_USERS]),
    ],
    asyncHandler(personController.listAllPersons)
);

// personRouter.post(
//     "/",
//     [
//         authMiddleware, accessHistoryMiddleware,
//         permissionMiddleware([Permissions.ADD_USER]),
//     ],
//     asyncHandler(personController.createPerson)
// );

// personRouter.put(
//     "/change-many-status",
//     [
//         authMiddleware, accessHistoryMiddleware,
//         permissionMiddleware([Permissions.CHANGE_STATUS_USER]),
//     ],
//     asyncHandler(personController.changeManyPersonStatus)
// );

// personRouter.put(
//     "/:id",
//     [
//         authMiddleware, accessHistoryMiddleware,
//         permissionMiddleware([Permissions.EDIT_USER]),
//     ],
//     asyncHandler(personController.updatePerson)
// );

// personRouter.put(
//     "/:id/change-status",
//     [
//         authMiddleware, accessHistoryMiddleware,
//         permissionMiddleware([Permissions.CHANGE_STATUS_USER]),
//     ],
//     asyncHandler(personController.changePersonStatus)
// );

export default personRouter;
