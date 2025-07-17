import { Router } from 'express';
import asyncHandler from "express-async-handler";
//controller
import { SqlQueryController } from '../controllers/sql-query.controller';

const sqlQueryRouter: Router = Router();
const sqlQueryController = new SqlQueryController();

sqlQueryRouter.get(
    "/",
    [
        // authMiddleware,
        // accessHistoryMiddleware,
        // permissionMiddleware([Permissions.LIST_ALL_DEVICES]),
    ],
    asyncHandler(sqlQueryController.sqlQuery)
);

export default sqlQueryRouter;                                          