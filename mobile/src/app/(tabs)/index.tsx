/**
 * Tổng quan, như trang Dashboard của web: trạng thái camera và số lượt nhận diện
 * người theo giờ/ngày (/reports/cameras, /reports/persons). Phần hành vi và mức độ
 * nghiêm trọng không đưa vào: phân tích hành vi đã khoá trong hệ thống. App chỉ
 * hiện số thật, không có dữ liệu mẫu.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { Chip, Chu, The, useMau } from '../../components/ui';
import { lay } from '../../lib/he-thong';
import { hienTen, laNguoiLa } from '../../lib/hien-thi';

type TrangThaiCam = { status: string; count: number; camera_names: string[] };
type ChuoiNguoi = { name: string; data: { bucket: string; count: number }[] };
type BaoCaoNguoi = { data: { granularity: 'hour' | 'day' | 'month'; series: ChuoiNguoi[] } };

const KHOANG = [
  { ma: 'last_24h', ten: '24 giờ qua' },
  { ma: 'today_hourly', ten: 'Hôm nay' },
  { ma: 'month_daily', ten: 'Tháng này' },
] as const;
type Khoang = (typeof KHOANG)[number]['ma'];

const TEN_TT: Record<string, string> = { Active: 'Đang chạy', Offline: 'Mất kết nối', Maintenance: 'Bảo trì', Error: 'Lỗi' };

function nhanMoc(b: string, g: string) {
  // "2026-12-03 14:00" -> "14h"; "2026-12-01" -> "01"
  if (g === 'hour') return b.slice(11, 13) + 'h';
  if (g === 'day') return b.slice(8, 10);
  return b.slice(5, 7);
}

function O({ so, ten, phu, mau }: { so: number | string; ten: string; phu?: string; mau?: string }) {
  const m = useMau();
  return (
    <View style={{ flex: 1, minWidth: '45%', margin: 4, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: m.vien, backgroundColor: m.the }}>
      <Text style={{ color: mau ?? m.chu, fontSize: 24, fontWeight: '700' }}>{so}</Text>
      <Chu nho>{ten}</Chu>
      {phu ? <Chu mo nho>{phu}</Chu> : null}
    </View>
  );
}

function BieuDoCot({ moc, gt, g }: { moc: string[]; gt: number[]; g: string }) {
  const m = useMau();
  const max = Math.max(1, ...gt);
  const buoc = Math.ceil(moc.length / 8); // tối đa ~8 nhãn trục cho dễ đọc
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 120 }}>
        {gt.map((v, i) => (
          <View key={i} style={{ flex: 1, marginHorizontal: 1, height: `${(v / max) * 100}%`, minHeight: v > 0 ? 2 : 0, backgroundColor: m.nhan, borderTopLeftRadius: 2, borderTopRightRadius: 2 }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', marginTop: 4 }}>
        {moc.map((b, i) => (
          <Text key={b} style={{ flex: 1, fontSize: 10, color: m.mo, textAlign: 'center' }} numberOfLines={1}>
            {i % buoc === 0 ? nhanMoc(b, g) : ''}
          </Text>
        ))}
      </View>
      <Chu mo nho>Cao nhất {max} lượt</Chu>
    </View>
  );
}

export default function TongQuan() {
  const m = useMau();
  const [khoang, setKhoang] = useState<Khoang>('last_24h');
  const [cam, setCam] = useState<TrangThaiCam[]>([]);
  const [bc, setBc] = useState<BaoCaoNguoi['data'] | null>(null);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');

  const tai = useCallback(async () => {
    setDang(true); setLoi('');
    try {
      const [c, p] = await Promise.all([
        lay<TrangThaiCam[] | { data: TrangThaiCam[] }>('/reports/cameras'),
        lay<BaoCaoNguoi>('/reports/persons?preset=' + khoang),
      ]);
      setCam(Array.isArray(c) ? c : c.data ?? []);
      setBc(p.data);
    } catch (e: any) { setLoi(String(e?.message ?? e)); } finally { setDang(false); }
  }, [khoang]);

  // Gọi mạng khi đổi khoảng thời gian, không phải trạng thái dẫn xuất.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { tai(); }, [tai]);

  const so = useMemo(() => {
    const series = bc?.series ?? [];
    const moc = [...new Set(series.flatMap((s) => s.data.map((d) => d.bucket)))].sort();
    const theoMoc = new Map(moc.map((b) => [b, 0]));
    let tong = 0;
    let lat = 0;
    let soLa = 0;
    const xep: { ten: string; n: number }[] = [];
    for (const s of series) {
      const n = s.data.reduce((a, d) => a + Number(d.count || 0), 0);
      for (const d of s.data) theoMoc.set(d.bucket, (theoMoc.get(d.bucket) ?? 0) + Number(d.count || 0));
      tong += n;
      if (n <= 0) continue;
      if (laNguoiLa(s.name)) { lat += n; soLa++; } else xep.push({ ten: hienTen(s.name), n });
    }
    xep.sort((a, b) => b.n - a.n);
    if (lat > 0) xep.push({ ten: `Người lạ (${soLa} người)`, n: lat });
    xep.sort((a, b) => b.n - a.n);
    const gt = moc.map((b) => theoMoc.get(b) ?? 0);
    let dinh = -1;
    gt.forEach((v, i) => { if (v > 0 && (dinh < 0 || v > gt[dinh])) dinh = i; });
    return { tong, quen: series.filter((s) => !laNguoiLa(s.name) && s.data.some((d) => d.count > 0)).length, soLa, moc, gt, dinh, xep: xep.slice(0, 6) };
  }, [bc]);

  const tt = (k: string) => cam.find((c) => c.status === k);
  const g = bc?.granularity ?? 'hour';

  return (
    <ScrollView style={{ backgroundColor: m.nen }} contentContainerStyle={{ padding: 10, paddingBottom: 30 }}
      refreshControl={<RefreshControl refreshing={dang} onRefresh={tai} />}>
      {loi ? <View style={{ padding: 6 }}><Chu mau={m.truot}>{loi}</Chu></View> : null}

      <The tieuDe="Camera">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
          {(['Active', 'Offline', 'Maintenance', 'Error'] as const).map((k) => (
            <O key={k} so={tt(k)?.count ?? 0} ten={TEN_TT[k]}
              mau={k === 'Active' ? m.dat : (tt(k)?.count ?? 0) > 0 ? m.truot : undefined}
              phu={(tt(k)?.camera_names ?? []).join(', ') || undefined} />
          ))}
        </View>
      </The>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 4 }}>
        {KHOANG.map((k) => <Chip key={k.ma} ten={k.ten} chon={khoang === k.ma} onPress={() => setKhoang(k.ma)} />)}
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, marginBottom: 8 }}>
        <O so={so.tong} ten="Lượt nhận diện người"
          phu={so.dinh >= 0 ? `Cao điểm ${nhanMoc(so.moc[so.dinh], g)} (${so.gt[so.dinh]})` : 'Chưa có dữ liệu'} />
        <O so={so.quen} ten="Người quen" phu="Số người khác nhau" />
        <O so={so.soLa} ten="Người lạ" phu="Số mã người lạ" mau={so.soLa > 0 ? m.truot : undefined} />
      </View>

      <The tieuDe={g === 'hour' ? 'Lượt nhận diện theo giờ' : g === 'day' ? 'Lượt nhận diện theo ngày' : 'Lượt nhận diện theo tháng'}>
        {so.moc.length ? <BieuDoCot moc={so.moc} gt={so.gt} g={g} /> : <Chu mo>Chưa có dữ liệu.</Chu>}
      </The>

      <The tieuDe="Xuất hiện nhiều nhất">
        {so.xep.length ? so.xep.map((r) => (
          <View key={r.ten} style={{ marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Chu nho>{r.ten}</Chu><Chu nho dam>{r.n}</Chu>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: m.vien, overflow: 'hidden' }}>
              <View style={{ width: `${(r.n / so.xep[0].n) * 100}%`, height: 6, backgroundColor: r.ten.startsWith('Người lạ') ? m.truot : m.nhan }} />
            </View>
          </View>
        )) : <Chu mo>Chưa có dữ liệu.</Chu>}
      </The>
    </ScrollView>
  );
}
