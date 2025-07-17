import NotFoundError from "../errors/not-found.error";
import { idSchema } from "../validation/objectid.validation";
import { raw, Request, Response } from "express";
//service
import BadRequestError from "../errors/bad-request.error";
import { SqlQueryService } from "../services/sql-query.service";
//schema validation

export class SqlQueryController {
  private readonly sqlQueryService: SqlQueryService;

  constructor() {
    this.sqlQueryService = new SqlQueryService();
  }

  sqlQuery = async (req: Request, res: Response): Promise<void> => {
    try {
      const parsedSQL = req.body.sql;
      if (!parsedSQL) {
        throw new BadRequestError("SQL query is required");
      }

      const result = await this.sqlQueryService.sqlQuery(parsedSQL);
      res.status(200).json({
        data: result,
        success: true,
      });
    } catch (error) {
      if (error instanceof NotFoundError) {
        res.status(404).json({ error: error.message, success: false });
      } else {
        res
          .status(500)
          .json({ error: "Internal Server Error", success: false });
      }
    }
  };
}
