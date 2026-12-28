// src/modules/reports/severity.report.service.ts
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import tz from "dayjs/plugin/timezone";
import { PersonAppearanceModel } from "../../../models/person-appearance.model";

dayjs.extend(utc);
dayjs.extend(tz);

const TZ = "Asia/Bangkok";

export type Preset =
  | "last_24h"
  | "today_hourly"
  | "month_daily"
  | "year_monthly"
  | "custom_hourly"
  | "custom_daily";

type Granularity = "hour" | "day" | "month";

export type Point = { bucket: string; count: number };
export type SeriesBySeverityLevel = { level: number; data: Point[] };

export type CountsBySeverityParams = {
  preset: Preset;
  from?: string;
  to?: string;
  top?: number;
  levels?: number[];
  excludeNullLevel?: boolean;
};

export class SeverityReportService {
  async getCountsBySeverityLevel(params: CountsBySeverityParams): Promise<{
    granularity: Granularity;
    range: { from: string; to: string };
    series: SeriesBySeverityLevel[];
  }> {
    const { start, end, granularity } = this.#getRange(params);
    const unit: Granularity = granularity;
    const mongoFmt = this.#mongoFmt(unit);
    const jsFmt = this.#jsFmt(unit);

    const excludeNullLevel = params.excludeNullLevel ?? true;

    const baseProject = {
      _id: 0,
      ap: {
        $cond: [
          { $isArray: "$appearances" },
          "$appearances",
          {
            $cond: [
              { $gt: [{ $type: "$appearances" }, "missing"] },
              ["$appearances"],
              []
            ]
          }
        ]
      }
    } as const;

    // ---- (1) xác định whitelist levels nếu có top ----
    let whitelistLevels: number[] | undefined;
    if (Array.isArray(params.levels) && params.levels.length > 0) {
      whitelistLevels = [...new Set(params.levels)];
    } else if (params.top && params.top > 0) {
      const topRows = await PersonAppearanceModel.aggregate<{ level: number; total: number }>([
        { $project: baseProject },
        { $unwind: "$ap" },
        { $unwind: "$ap.behaviors" },
        {
          $addFields: {
            __aStart: { $toDate: "$ap.start_time" },
            __aEnd: { $toDate: "$ap.end_time" }
          }
        },
        { $match: { __aStart: { $lte: end.toDate() }, __aEnd: { $gte: start.toDate() } } },
        { $project: { level: "$ap.behaviors.severity.level" } },
        ...(excludeNullLevel ? [{ $match: { level: { $type: "number" } } }] : []),
        { $group: { _id: "$level", total: { $sum: 1 } } },
        { $sort: { total: -1 } },
        { $limit: params.top },
        { $project: { _id: 0, level: "$_id", total: 1 } }
      ]).exec();
      whitelistLevels = topRows.map(r => r.level);
    }

    // ---- (2) pipeline chính ----
    const mainPipeline: any[] = [
      { $project: baseProject },
      { $unwind: "$ap" },
      { $unwind: "$ap.behaviors" },
      {
        $addFields: {
          __aStart: { $toDate: "$ap.start_time" },
          __aEnd: { $toDate: "$ap.end_time" }
        }
      },
      { $match: { __aStart: { $lte: end.toDate() }, __aEnd: { $gte: start.toDate() } } },
      {
        $project: {
          level: "$ap.behaviors.severity.level",
          bucket: {
            $dateToString: {
              format: mongoFmt,
              date: { $toDate: "$__aStart" },
              timezone: TZ
            }
          }
        }
      },
      ...(excludeNullLevel ? [{ $match: { level: { $type: "number" } } }] : []),
      ...(Array.isArray(whitelistLevels) && whitelistLevels.length
        ? [{ $match: { level: { $in: whitelistLevels } } }]
        : []),
      { $group: { _id: { bucket: "$bucket", level: "$level" }, count: { $sum: 1 } } },
      { $project: { _id: 0, bucket: "$_id.bucket", level: "$_id.level", count: 1 } },
      { $sort: { bucket: 1, level: 1 } }
    ];

    const rows = await PersonAppearanceModel
      .aggregate<{ bucket: string; level: number; count: number }>(mainPipeline)
      .exec();

    if (!rows.length) {
      return {
        granularity: unit,
        range: { from: start.toISOString(), to: end.toISOString() },
        series: []
      };
    }

    // ---- build danh sách bucket đầy đủ để fill 0 ----
    const allBuckets: string[] = [];
    {
      let cur = start.startOf(unit === "hour" ? "hour" : unit);
      const endAligned = end.endOf(unit === "hour" ? "hour" : unit);
      while (cur.isBefore(endAligned) || cur.isSame(endAligned)) {
        allBuckets.push(cur.format(jsFmt));
        cur = this.#step(cur, unit);
      }
    }

    // ---- gom theo level ----
    const byLevel = new Map<number, Map<string, number>>();
    for (const r of rows) {
      if (!byLevel.has(r.level)) byLevel.set(r.level, new Map());
      byLevel.get(r.level)!.set(r.bucket, r.count);
    }

    const series: SeriesBySeverityLevel[] = [];
    for (const [level, dict] of byLevel.entries()) {
      const data: Point[] = allBuckets.map(b => ({ bucket: b, count: dict.get(b) ?? 0 }));
      series.push({ level, data });
    }
    series.sort((a, b) => a.level - b.level);

    return {
      granularity: unit,
      range: { from: start.toISOString(), to: end.toISOString() },
      series
    };
  }

  // ================= helpers =================
  #getRange(params: { preset: Preset; from?: string; to?: string }): {
    start: dayjs.Dayjs;
    end: dayjs.Dayjs;
    granularity: Granularity;
  } {
    const now = dayjs().tz(TZ);
    switch (params.preset) {
      // 24 GIỜ GẦN NHẤT — cửa sổ trượt, không phải "hôm nay".
      //
      // "today_hourly" bắt đầu lại từ 0 giờ mỗi ngày: mở trang lúc 1 giờ sáng thì
      // biểu đồ gần như trống dù đêm qua có đầy dữ liệu, và không so được hôm nay
      // với hôm qua ở cùng khung giờ. Cửa sổ trượt luôn cho cùng một lượng dữ liệu
      // bất kể xem lúc nào.
      //
      // Lấy tròn giờ hai đầu để các cột thẳng hàng với nhau; không làm tròn thì
      // cột đầu và cột cuối chỉ chứa một phần giờ nên luôn thấp hơn thực tế.
      //
      // LÙI 24 GIỜ, KHÔNG PHẢI 23. Bản trước lùi 23 giờ rồi mới làm tròn xuống,
      // nên cửa sổ thật chỉ dài 23–24 giờ tuỳ phút hiện tại. Hệ quả đo được ngày
      // 27/8/2026: Do Thi Chung xuất hiện lúc 11:44:59 ngày 26/8 nhưng đến
      // 11:00 hôm sau — mới 23 giờ 15 phút — đã rơi khỏi biểu đồ, trong khi nhãn
      // vẫn ghi "24 giờ gần nhất". Lùi 24 giờ cho ra 25 cột: thừa tối đa một giờ
      // còn hơn nuốt mất dữ liệu thật ngay trước mắt người xem.
      case "last_24h":
        return {
          start: now.subtract(24, "hour").startOf("hour"),
          end: now.endOf("hour"),
          granularity: "hour",
        };
      case "today_hourly":
        return { start: now.startOf("day"), end: now.endOf("day"), granularity: "hour" };
      case "month_daily":
        return { start: now.startOf("month"), end: now.endOf("month"), granularity: "day" };
      case "year_monthly":
        return { start: now.startOf("year"), end: now.endOf("year"), granularity: "month" };
      case "custom_hourly":
        if (!params.from || !params.to) throw new Error("custom_hourly needs from & to");
        return {
          start: dayjs.tz(params.from, TZ).tz(TZ),
          end: dayjs.tz(params.to, TZ).tz(TZ),
          granularity: "hour",
        };
      case "custom_daily":
        if (!params.from || !params.to) throw new Error("custom_daily needs from & to");
        return {
          start: dayjs.tz(params.from, TZ).tz(TZ).startOf("day"),
          end: dayjs.tz(params.to, TZ).tz(TZ).endOf("day"),
          granularity: "day",
        };
      default:
        throw new Error("Invalid preset");
    }
  }

  #mongoFmt(g: Granularity) {
    return g === "hour" ? "%Y-%m-%d %H:00" : g === "day" ? "%Y-%m-%d" : "%Y-%m";
  }
  #jsFmt(g: Granularity) {
    return g === "hour" ? "YYYY-MM-DD HH:00" : g === "day" ? "YYYY-MM-DD" : "YYYY-MM";
  }
  #step(d: dayjs.Dayjs, g: Granularity) {
    return g === "hour" ? d.add(1, "hour") : g === "day" ? d.add(1, "day") : d.add(1, "month");
  }
}
