import { z } from "zod";
import ConflictError from "../errors/conflict.error";
import NotFoundError from "../errors/not-found.error";
import { Types } from "mongoose";
//repo
import { AbnormalSettingRepository } from "../repositories/abnormal-setting.repository";
import { BehaviorRepository } from "../repositories/behavior.repository";
import { PersonRepository } from "../repositories/person.repository";
import { PositionRepository } from "../repositories/position.repository";
import { CameraRepository } from "../repositories/camera.repository";
import { LocationRepository } from "../repositories/location.repository";
import { SeverityRepository } from "../repositories/severity.repository";
import { VideoRepository } from "../repositories/video.repository";

const SQLParser = require("@synatic/noql");
//schema validation

export class SqlQueryService {
  private readonly personRepository: PersonRepository;
  private readonly abnormalSettingRepository: AbnormalSettingRepository;
  private readonly behaviorRepository: BehaviorRepository;
  private readonly positionRepository: PositionRepository;
  private readonly cameraRepository: CameraRepository;
  private readonly locationRepository: LocationRepository;
  private readonly severityRepository: SeverityRepository;
  private readonly videoRepository: VideoRepository;

  constructor() {
    this.personRepository = new PersonRepository();
    this.abnormalSettingRepository = new AbnormalSettingRepository();
    this.behaviorRepository = new BehaviorRepository();
    this.positionRepository = new PositionRepository();
    this.cameraRepository = new CameraRepository();
    this.locationRepository = new LocationRepository();
    this.severityRepository = new SeverityRepository();
    this.videoRepository = new VideoRepository();
  }

  sqlQuery = async (parsedSQL: string) => {
    try {
      const mongo = SQLParser.parseSQL(parsedSQL);
      console.log(mongo);
      return mongo;
      // if (parsedSQL.type === "query") {
      //   console.log(
      //     await this.personRepository
      //       .find(parsedSQL.query || {}, parsedSQL.projection || {})
      //       .limit(parsedSQL.limit || 50)
      //   );
      // } else if (parsedSQL.type === "aggregate") {
      //   const [{ count = 0 } = {}] =
      //     await this.personRepository.model.aggregate([
      //       ...pipeline,
      //       { $count: "count" },
      //     ]);
      //   const persons = await this.personRepository.model.aggregate(pipeline);
      //   return { total: count, persons };
      // }
    } catch (exp) {
      console.error(exp);
    }
  };
}
