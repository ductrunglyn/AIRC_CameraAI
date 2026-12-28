#!/usr/bin/env bash
# Gom các bản ghi người lạ đã lưu theo khuôn mặt (chạy một lần, xem
# scripts/gom_nguoi_la_cu.py).
#
#   ./scripts/gom-nguoi-la-cu.sh --dry-run    # chỉ in kết quả, không đổi gì
#   ./scripts/gom-nguoi-la-cu.sh              # dựng sổ + đổi nhãn trong CSDL
#   ./scripts/gom-nguoi-la-cu.sh --catch-up   # sau khi khởi động lại AI: gán nốt
#                                             # bản ghi tạo ra trong lúc chuyển
set -euo pipefail
cd "$(dirname "$0")/.."

DB="${MONGO_DB:-TrienLamDB}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

MODE=""
[[ "${1:-}" == "--dry-run" ]] && MODE="--dry-run"
[[ "${1:-}" == "--catch-up" ]] && MODE="--catch-up"

# Lượt của người lạ = person_id trỏ về bản ghi giữ chỗ UNKNOWN/GUEST. Lúc catch-up
# chỉ lấy những bản ghi còn mang nhãn kiểu cũ, tức chưa nằm trong sổ mới.
mongosh --quiet "$DB" --eval '
  const ph = db.people.find({person_code: {$in: ["UNKNOWN", "GUEST"]}}).toArray().map(p => p._id);
  const q = {person_id: {$in: ph}};
  if ("'"$MODE"'" === "--catch-up") {
    const st = JSON.parse(fs.readFileSync("state/nguoi_la_catchup_since.txt", "utf8"));
    q.created_at = {$gte: new Date(st)};
  }
  print(EJSON.stringify(db.personappearances.find(q,
    {face_image_urls: 1, display_name: 1, "appearances.start_time": 1, created_at: 1}).toArray(), {relaxed: true}));
' > "$TMP/rows.json"

[[ -z "$MODE" ]] && date -u +'"%Y-%m-%dT%H:%M:%SZ"' > state/nguoi_la_catchup_since.txt

conda run -n AIRC_Camera python scripts/gom_nguoi_la_cu.py --rows "$TMP/rows.json" --plan "$TMP/plan.json" $MODE ${SHEETS:+--sheets "$SHEETS"}

if [[ "$MODE" == "--dry-run" ]]; then
  echo "(dry-run: không đổi gì trong CSDL)"
  exit 0
fi

mongosh --quiet "$DB" --eval '
  const plan = JSON.parse(fs.readFileSync("'"$TMP/plan.json"'", "utf8"));
  const people = {};
  let nhan = 0, quen = 0, bo = 0;
  for (const [id, v] of Object.entries(plan)) {
    const _id = ObjectId(id);
    if (v.label) {
      db.personappearances.updateOne({_id}, {$set: {display_name: v.label}});
      nhan++;
      continue;
    }
    const p = people[v.person] ?? (people[v.person] = db.people.findOne({full_name: v.person}));
    if (!p) { bo++; continue; }
    db.personappearances.updateOne({_id}, {$set: {
      person_id: p._id, display_name: p.full_name,
      person_info: {person_code: p.person_code, full_name: p.full_name, position_id: p.position_id ?? null,
                    latest_image_version: p.latest_image_version, person_last_update_at: p.updated_at}}});
    quen++;
  }
  print(`CSDL: ${nhan} bản ghi đổi nhãn người lạ, ${quen} bản ghi chuyển về người quen, ${bo} bỏ qua (không thấy người)`);
'
