/**
 * Đo hiệu năng cho báo cáo KPI 1 (không phải tính năng của hệ thống, nên không có
 * tab riêng; mở từ Cài đặt). Chạy bộ thử của iMac bằng ONNX Runtime gốc trên máy.
 */
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, Text, View } from 'react-native';

import { Bang, Chu, Lua, Nut, O, The, ThanhTienDo, Trang, useMau } from '../components/ui';
import { luuCaiDat, napCaiDat, useCaiDat } from '../lib/cai-dat';
import { chayDo, CheDo, KieuMat, laDaDung, tomTat } from '../lib/do-kpi';
import { BoThu, MayChuDo, tachDuongDan } from '../lib/may-chu-do';
import { docRam } from '../lib/ram';
import { moTaMoiTruong } from '../lib/suy-luan';

export default function DoKpi() {
  const m = useMau();
  const cd = useCaiDat();
  const [bt, setBt] = useState<BoThu | null>(null);
  const [loiNoi, setLoiNoi] = useState('');
  const [dangNoi, setDangNoi] = useState(false);
  const [chon, setChon] = useState<string[]>([]);
  const [cheDo, setCheDo] = useState<CheDo>('nhanh');
  const [giayFps, setGiayFps] = useState('60');
  const [kieuMat, setKieuMat] = useState<KieuMat>('gia_lap');
  const [giayMat, setGiayMat] = useState('20');
  const [dangChay, setDangChay] = useState(false);
  const [trangThai, setTrangThai] = useState('');
  const [nhatKy, setNhatKy] = useState<string[]>([]);
  const [td, setTd] = useState({ xong: 0, tong: 0 });
  const [kq, setKq] = useState<{ tep: string; bang: { tieuDe: string[]; dong: string[][] } } | null>(null);
  const dung = useRef({ co: false });

  useEffect(() => { napCaiDat(); }, []);

  const mayChu = useCallback(() => {
    const t = tachDuongDan(cd.duongDanDo);
    return t ? new MayChuDo(t.goc, t.ma) : null;
  }, [cd.duongDanDo]);

  const noi = async () => {
    const mc = mayChu();
    if (!mc) { setLoiNoi('Dán đúng đường dẫn máy chủ đo in ra, dạng http://192.168.x.x:8096/?t=…'); return; }
    setDangNoi(true); setLoiNoi('');
    try {
      const b = await mc.boThu();
      setBt(b);
      setChon(b.cau_hinh.filter((c) => c.mac_dinh).map((c) => c.ten));
    } catch (e: any) {
      setBt(null);
      setLoiNoi(e?.message?.includes('Network') ? 'Không kết nối được. Điện thoại và iMac phải cùng mạng Wi‑Fi, và máy chủ đo phải chạy với --mang.' : String(e?.message ?? e));
    } finally { setDangNoi(false); }
  };

  const batDau = async () => {
    const mc = mayChu();
    if (!mc || !bt) return;
    if (!cd.tenMay.trim()) { Alert.alert('Thiếu tên điện thoại', 'Nhập tên điện thoại: kết quả KPI phải ghi rõ đo trên máy nào.'); return; }
    dung.current = { co: false };
    setDangChay(true); setKq(null); setNhatKy([]); setTd({ xong: 0, tong: 0 });
    try { await activateKeepAwakeAsync('do-kpi'); } catch { /* bỏ qua */ }
    const mt = { ep: cd.ep, luong: cd.luong };
    try {
      const r = await chayDo(mc, bt, cd.tenMay.trim(), chon, cheDo, mt,
        { giayFps: Number(giayFps) || 60, kieuMat, giayMat: Number(giayMat) || 20 },
        {
          ghi: (s) => setNhatKy((x) => [...x.slice(-200), s]),
          trangThai: setTrangThai,
          tienDo: (xong, tong) => setTd({ xong, tong }),
          dung: dung.current,
        });
      setKq({ tep: r.tep, bang: tomTat(r.ketQua, bt) });
      setTrangThai('Xong. Kết quả đã lưu trên iMac: ' + r.tep);
    } catch (e: any) {
      setTrangThai(laDaDung(e) ? 'Đã dừng. Lần đo này không được lưu.' : 'Lỗi: ' + (e?.message ?? String(e)));
      if (!laDaDung(e)) setNhatKy((x) => [...x, String(e?.stack ?? e)]);
    } finally {
      setDangChay(false);
      deactivateKeepAwake('do-kpi');
    }
  };

  const ram = docRam();
  return (
    <Trang>
      <Chu mo nho>
        Dò mặt SCRFD + đặc trưng ArcFace chạy bằng ONNX Runtime ngay trên điện thoại này, trên cùng bộ thử với iMac. Kết quả được
        chấm và lưu trên iMac (state/bo_thu/ket-qua).
      </Chu>
      <View style={{ height: 10 }} />

      <The tieuDe="Máy chủ đo (iMac)">
        <O
          nhan="Đường dẫn máy chủ in ra (python scripts/kpi/do-tren-dien-thoai.py --mang)"
          placeholder="http://192.168.1.10:8096/?t=…"
          value={cd.duongDanDo}
          onChangeText={(v) => luuCaiDat({ duongDanDo: v.trim() })}
          editable={!dangChay}
        />
        <O nhan="Tên điện thoại (ghi vào kết quả)" placeholder="Ví dụ: Samsung A54 – máy cá nhân" value={cd.tenMay}
          onChangeText={(v) => luuCaiDat({ tenMay: v })} autoCapitalize="sentences" editable={!dangChay} />
        <Nut ten={bt ? 'Nạp lại bộ thử' : 'Kết nối'} onPress={noi} tat={dangChay || dangNoi} dangChay={dangNoi} phu={!!bt} />
        {loiNoi ? <View style={{ marginTop: 8 }}><Chu mau={m.truot}>{loiNoi}</Chu></View> : null}
        {bt ? (
          <View style={{ marginTop: 8 }}>
            <Chu mo nho>
              Bộ thử {bt.anh_thu.length} ảnh, kho {bt.kho.length} ảnh
              {bt.luong ? ` · luồng: ${bt.luong.nguon === 'video' ? `video ${bt.luong.so_khung} khung ${bt.luong.rong}×${bt.luong.cao}` : 'camera thật'}` : ''}
            </Chu>
          </View>
        ) : null}
      </The>

      {bt ? (
        <>
          <The tieuDe="Cấu hình đem so">
            {bt.cau_hinh.map((c) => (
              <Lua key={c.ten} ten={c.mo_ta} phu={c.ten === 'goc' ? 'Mốc so sánh — luôn chạy' : c.ghi_chu}
                chon={c.ten === 'goc' || chon.includes(c.ten)} tat={c.ten === 'goc' || dangChay}
                onPress={() => setChon((x) => (x.includes(c.ten) ? x.filter((y) => y !== c.ten) : [...x, c.ten]))} />
            ))}
          </The>

          <The tieuDe="Phạm vi đo">
            <Lua tron chon={cheDo === 'nhanh'} onPress={() => setCheDo('nhanh')} tat={dangChay}
              ten="Nhanh — chỉ độ trễ" phu="p50/p95 trên ảnh thử. Khoảng 2–5 phút." />
            <Lua tron chon={cheDo === 'day_du'} onPress={() => setCheDo('day_du')} tat={dangChay}
              ten="Đầy đủ — độ trễ và chất lượng" phu="Dựng kho khuôn mặt trên máy này rồi nhận diện ảnh thử. Khoảng 10–25 phút." />
            <Lua tron chon={cheDo === 'luong'} onPress={() => setCheDo('luong')} tat={dangChay || !bt.luong}
              ten="Luồng khung hình — FPS, RAM và mất kết nối"
              phu={bt.luong ? 'Máy chủ phát khung hình, máy này chạy cả đường xử lý trên từng khung như với camera.' : 'Máy chủ chạy với --nguon khong: chế độ này tắt.'} />
          </The>

          {cheDo === 'luong' ? (
            <The tieuDe="Tuỳ chọn luồng">
              <O nhan="Số giây đo FPS cho mỗi cấu hình" keyboardType="number-pad" value={giayFps} onChangeText={setGiayFps} editable={!dangChay} />
              <Lua tron chon={kieuMat === 'gia_lap'} onPress={() => setKieuMat('gia_lap')} tat={dangChay}
                ten="Mất kết nối giả lập trên máy chủ" phu={`Mỗi cấu hình: cắt kiểu "đóng" rồi kiểu "treo", mỗi lần ${giayMat || 20} giây.`} />
              <Lua tron chon={kieuMat === 'that'} onPress={() => setKieuMat('that')} tat={dangChay}
                ten="Rút camera thật" phu="Chỉ khi máy chủ chạy với --nguon camera. Người đo rút rồi cắm lại camera trong thời gian theo dõi." />
              <Lua tron chon={kieuMat === 'khong'} onPress={() => setKieuMat('khong')} tat={dangChay} ten="Không thử mất kết nối" />
              <View style={{ height: 6 }} />
              <O nhan="Giây mất (giả lập) / giây theo dõi (camera thật)" keyboardType="number-pad" value={giayMat} onChangeText={setGiayMat} editable={!dangChay} />
            </The>
          ) : null}

          <The>
            <Chu mo nho>Môi trường: {moTaMoiTruong({ ep: cd.ep, luong: cd.luong })} (đổi ở mục “AI trên điện thoại” trong Cài đặt).</Chu>
            {ram ? <Chu mo nho>RAM app đang dùng: {ram.dang_dung_mb} MB</Chu> : Platform.OS === 'ios' ? <Chu mo nho>RAM: đo bằng Xcode Instruments trên iOS.</Chu> : null}
            {dangChay
              ? <Nut ten="Dừng" phu onPress={() => { dung.current.co = true; }} />
              : <Nut ten="Bắt đầu đo" onPress={batDau} />}
            <ThanhTienDo xong={td.xong} tong={td.tong} />
            <View style={{ marginTop: 8 }}>
              <Chu nho>{trangThai || 'Giữ app mở và màn hình sáng trong lúc đo; chuyển app khác thì hệ điều hành hãm tốc độ.'}</Chu>
            </View>
            {nhatKy.length ? (
              <Text style={{ color: m.mo, fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 11, marginTop: 8 }}>
                {nhatKy.slice(-12).join('\n')}
              </Text>
            ) : null}
          </The>

          {kq ? (
            <The tieuDe="Kết quả trên thiết bị này">
              <Bang tieuDe={kq.bang.tieuDe} dong={kq.bang.dong} />
              <View style={{ marginTop: 8 }}>
                <Chu mo nho>Bảng đầy đủ (precision/recall, so với gốc, mất kết nối) nằm trong tệp trên iMac: {kq.tep}</Chu>
              </View>
            </The>
          ) : null}
        </>
      ) : null}
    </Trang>
  );
}
