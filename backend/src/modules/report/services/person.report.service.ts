// src/modules/reports/person.report.service.ts
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import tz from "dayjs/plugin/timezone";
import { PersonAppearanceModel } from "../../../models/person-appearance.model";

dayjs.extend(utc);
dayjs.extend(tz);

const TZ = "Asia/Bangkok";
// Nhãn người lạ do máy AI gán theo khuôn mặt (modules/multi_task/stranger_registry.py).
const STRANGER_LABEL = "^Stranger [0-9]+$";
const STRANGER_LABEL_RE = new RegExp(STRANGER_LABEL);
// const TZ = "UTC";

export type Preset =
  | "last_24h"
  | "today_hourly"
  | "month_daily"
  | "year_monthly"
  | "custom_hourly"
  | "custom_daily";

type Granularity = "hour" | "day" | "month";

export type Point = { bucket: string; count: number };
export type SeriesByName = { name: string; data: Point[] };

export type CountsByNameParams = {
  preset: Preset;
  from?: string; // ISO khi preset = custom_*
  to?: string;   // ISO khi preset = custom_*
  top?: number;  // chỉ lấy Top N tên theo tổng số lần xuất hiện trong khoảng
  includeUnknown?: boolean; // mặc định true
  excludeEmpty?: boolean;   // mặc định true: bỏ tên rỗng/blank
};

export class PersonReportService {
  async getCountsByName(params: CountsByNameParams): Promise<{
    granularity: Granularity;
    range: { from: string; to: string };
    series: SeriesByName[];
  }> {
    const { start, end, granularity } = this.#getRange(params);
    const unit: Granularity = granularity;
    const mongoFmt = this.#mongoFmt(unit);
    const jsFmt = this.#jsFmt(unit);
  
    const includeUnknown = params.includeUnknown ?? true;
    const excludeEmpty = params.excludeEmpty ?? true;
  
    // Chuẩn hoá: tạo nameTrim (string) & cờ hợp lệ nameValid
    const baseProject = {
      _id: 0,
      // Tên để gom: tên người quen, hoặc NHÃN NGƯỜI LẠ ("Stranger 14").
      //
      // Mọi lượt người lạ đều mang tên của bản ghi giữ chỗ ("Unknown"), nên trước
      // 2/10/2026 cả chục người lạ khác nhau dồn thành MỘT cột "Unknown" 78 lượt
      // trên biểu đồ "Người xuất hiện nhiều nhất" — không nói được gì. Nay dùng
      // nhãn mà máy AI gán theo khuôn mặt (display_name), giống trang Lịch sử xuất
      // hiện. Lượt cũ không có nhãn thì vẫn là "Unknown".
      nameTrim: {
        $let: {
          vars: {
            fn: { $trim: { input: { $ifNull: ["$person_info.full_name", ""] } } },
            dn: { $ifNull: ["$display_name", ""] },
          },
          in: {
            $cond: [
              {
                $and: [
                  { $in: ["$$fn", ["", "Unknown", "Guest"]] },
                  { $regexMatch: { input: "$$dn", regex: STRANGER_LABEL } },
                ],
              },
              "$$dn",
              "$$fn",
            ],
          },
        },
      },
      // appearances về mảng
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
  
    // -------- (1) Lấy topNames (nếu có top) với cùng luật lọc tên + overlap -------
    let topNames: string[] | undefined;
    if (params.top && params.top > 0) {
      const topRows = await PersonAppearanceModel.aggregate<{ name: string; total: number }>([
        { $project: baseProject },
        // tên hợp lệ: là string & không rỗng
        ...(excludeEmpty ? [{ $match: { nameTrim: { $ne: "" } } }] : []),
        ...(!includeUnknown ? [{ $match: { nameTrim: { $ne: "Unknown", $not: STRANGER_LABEL_RE } } }] : []),
  
        { $unwind: "$ap" },
        // ép thời gian về Date an toàn
        {
          $addFields: {
            __aStart: { $toDate: "$ap.start_time" },
            __aEndRaw: { $toDate: "$ap.end_time" }
          }
        },
        { $addFields: { __aEnd: { $ifNull: ["$__aEndRaw", "$__aStart"] } } },
  
        // Overlap thô
        { $match: { __aStart: { $lte: end.toDate() }, __aEnd: { $gte: start.toDate() } } },
  
        // Clip và loại interval không hợp lệ sau clip
        {
          $project: {
            nameTrim: 1,
            clipStart: { $max: ["$__aStart", start.toDate()] },
            clipEnd:   { $min: ["$__aEnd",   end.toDate()] }
          }
        },
        { $match: { $expr: { $lte: ["$clipStart", "$clipEnd"] } } },
  
        // tổng theo tên (mỗi interval = 1)
        { $group: { _id: "$nameTrim", total: { $sum: 1 } } },
        { $sort: { total: -1 } },
        { $limit: params.top },
        { $project: { _id: 0, name: "$_id", total: 1 } }
      ]).exec();
  
      topNames = topRows.map(r => r.name);
      if (!topNames.length) {
        return {
          granularity: unit,
          range: { from: start.toISOString(), to: end.toISOString() },
          series: []
        };
      }
    }
  
    // -------- (2) Pipeline chính: nhóm theo {bucket, nameTrim} -------
    const mainPipeline: any[] = [
      { $project: baseProject },
      // lọc tên hợp lệ ngay từ đầu
      ...(excludeEmpty ? [{ $match: { nameTrim: { $ne: "" } } }] : []),
      ...(!includeUnknown ? [{ $match: { nameTrim: { $ne: "Unknown", $not: STRANGER_LABEL_RE } } }] : []),
  
      { $unwind: "$ap" },
  
      // ép thời gian về Date
      {
        $addFields: {
          __aStart: { $toDate: "$ap.start_time" },
          __aEndRaw: { $toDate: "$ap.end_time" }
        }
      },
      { $addFields: { __aEnd: { $ifNull: ["$__aEndRaw", "$__aStart"] } } },
  
      // Overlap thô với [start, end]
      { $match: { __aStart: { $lte: end.toDate() }, __aEnd: { $gte: start.toDate() } } },
  
      // Nếu có top: chỉ giữ các tên trong top
      ...(topNames ? [{ $match: { nameTrim: { $in: topNames } } }] : []),
  
      // ✅ Clip trước khi cắt bucket
      {
        $project: {
          name: "$nameTrim",
          clipStart: { $max: ["$__aStart", start.toDate()] },
          clipEnd:   { $min: ["$__aEnd",   end.toDate()] }
        }
      },
      // bỏ interval không hợp lệ sau clip
      { $match: { $expr: { $lte: ["$clipStart", "$clipEnd"] } } },
  
      // ✅ Cắt bucket sau khi clip
      {
        $project: {
          name: 1,
          bucketStart: { $dateTrunc: { date: "$clipStart", unit, timezone: TZ } },
          bucketEnd:   { $dateTrunc: { date: "$clipEnd",   unit, timezone: TZ } }
        }
      },
      {
        $project: {
          name: 1,
          bucketStart: 1,
          span: {
            $dateDiff: {
              startDate: "$bucketStart",
              endDate: "$bucketEnd",
              unit,
              timezone: TZ
            }
          }
        }
      },
      // ✅ Chỉ sinh bucket khi có chồng lấp thực sự
      { $match: { span: { $gte: 0 } } },
      {
        $project: {
          name: 1,
          buckets: {
            $map: {
              input: { $range: [0, { $add: ["$span", 1] }] },
              as: "i",
              in: { $dateAdd: { startDate: "$bucketStart", unit, amount: "$$i", timezone: TZ } }
            }
          }
        }
      },
      { $unwind: "$buckets" },
  
      // group theo bucket + name
      {
        $group: {
          _id: {
            bucket: { $dateToString: { format: mongoFmt, date: "$buckets", timezone: TZ } },
            name: "$name"
          },
          count: { $sum: 1 }
        }
      },
      { $project: { _id: 0, bucket: "$_id.bucket", name: "$_id.name", count: 1 } },
      { $sort: { bucket: 1, name: 1 } }
    ];
  
    const rows = await PersonAppearanceModel
      .aggregate<{ bucket: string; name: string; count: number }>(mainPipeline)
      .exec();
  
    // ❗ Không có dòng nào trong khoảng → trả series rỗng (không “bơm” tên ma)
    if (!rows.length) {
      return {
        granularity: unit,
        range: { from: start.toISOString(), to: end.toISOString() },
        series: []
      };
    }
  
    // dựng danh sách bucket đầy đủ để fill 0 (theo bucket, KHÔNG tạo tên mới)
    const allBuckets: string[] = [];
    {
      let cur = start.startOf(unit === "hour" ? "hour" : unit);
      const endAligned = end.endOf(unit === "hour" ? "hour" : unit);
      while (cur.isBefore(endAligned) || cur.isSame(endAligned)) {
        allBuckets.push(cur.format(jsFmt));
        cur = this.#step(cur, unit);
      }
    }
  
    // gom theo name
    const byName = new Map<string, Map<string, number>>();
    for (const r of rows) {
      if (!byName.has(r.name)) byName.set(r.name, new Map());
      byName.get(r.name)!.set(r.bucket, r.count);
    }
  
    // chỉ tạo series cho tên có dữ liệu (ít nhất 1 bucket có count > 0)
    const series: SeriesByName[] = [];
    for (const [name, dict] of byName.entries()) {
      const data: Point[] = allBuckets.map(b => ({ bucket: b, count: dict.get(b) ?? 0 }));
      // nếu muốn lọc cả các tên mà tất cả bucket đều 0, bật dòng dưới:
      // if (data.every(p => p.count === 0)) continue;
      series.push({ name, data });
    }
  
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
