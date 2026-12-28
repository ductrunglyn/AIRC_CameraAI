/**
 * Xem camera + nhận diện NGAY TRÊN ĐIỆN THOẠI. Ba nguồn hình:
 *  - Camera hệ thống: khung sạch xin từ backend (camera cắm vào iMac/Hub);
 *  - Camera điện thoại: CameraX, không cần mạng sau khi đã tải kho khuôn mặt;
 *  - Camera IP: điện thoại nối thẳng RTSP, không qua iMac.
 * Mọi nguồn đều dò mặt SCRFD + đặc trưng ArcFace bằng ONNX Runtime trên máy, so với
 * tâm từng người tải từ hệ thống (ngưỡng 0,40 / cách biệt 0,08 như máy AI).
 */
import { Canvas, Group, Image as SkImageView, matchFont, Rect, SkImage, Text as SkText } from '@shopify/react-native-skia';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, useWindowDimensions, View } from 'react-native';

import { giaiGoi, HO_TRO, NguonRef } from '../../../modules/khung-hinh';
import { HopVe, KieuNguon, mauHop, NguonTrucTiep, xinQuyenCamera } from '../../components/nguon-truc-tiep';
import { Chip, Chu, Lua, Nut, O, The, Trang, useMau } from '../../components/ui';
import { luuCaiDat, useCaiDat } from '../../lib/cai-dat';
import { Camera, taiCamera } from '../../lib/he-thong';
import { hienTen } from '../../lib/hien-thi';
import { Kho, MIN_MAT_PX, MO_HINH_GOC, napMoHinhGoc, taiKho, xinKhung } from '../../lib/nhan-dien-truc-tiep';
import { Anh } from '../../lib/anh';
import { bayGio, moTaMoiTruong, motKhung, soKhop } from '../../lib/suy-luan';

type Nguon = 'he_thong' | KieuNguon;

const font = matchFont({ fontFamily: Platform.select({ ios: 'Helvetica', default: 'sans-serif' }), fontSize: 13, fontWeight: 'bold' });
const ngu = (ms: number) => new Promise((r) => setTimeout(r, ms));

function veHop(r: Awaited<ReturnType<typeof motKhung>>, k: Kho): HopVe[] {
  return r.mat.map(({ m: g, e }) => {
    if (!e) return { box: g.box, ten: 'nhỏ', diem: null, loai: 'nho' as const };
    const [ai, diem] = soKhop(k.tam, e, k.nguong, k.cachBiet);
    return { box: g.box, ten: ai ? hienTen(ai) : 'Người lạ', diem, loai: ai ? ('quen' as const) : ('la' as const) };
  });
}

export default function XemCamera() {
  const m = useMau();
  const cd = useCaiDat();
  const { width } = useWindowDimensions();
  const [nguon, setNguon] = useState<Nguon>('he_thong');
  const [cams, setCams] = useState<Camera[]>([]);
  const [chon, setChon] = useState<string | null>(null);
  const [kho, setKho] = useState<Kho | null>(null);
  const [detSize, setDetSize] = useState<480 | 384>(480);
  const [matTruoc, setMatTruoc] = useState(false);
  const [rtsp, setRtsp] = useState(cd.rtsp);
  const [hienUrl, setHienUrl] = useState(false);
  const [coQuyen, setCoQuyen] = useState(false);
  const [chay, setChay] = useState(false);
  // Nguồn hệ thống: ảnh Skia; nguồn trực tiếp: chỉ kích thước khung (hình do native vẽ).
  const [khung, setKhung] = useState<{ sk: SkImage; hop: HopVe[] } | null>(null);
  const [truc, setTruc] = useState<{ w: number; h: number; hop: HopVe[] } | null>(null);
  const [tk, setTk] = useState({ fps: 0, ms: 0, mat: 0 });
  const [thongBao, setThongBao] = useState('');
  const dangChay = useRef(false);
  const nguonRef = useRef<NguonRef>(null);

  useEffect(() => {
    taiCamera()
      .then((ds) => { setCams(ds); setChon((x) => x ?? ds[0]?._id ?? null); })
      .catch((e) => setThongBao(String(e?.message ?? e)));
    return () => { dangChay.current = false; };
  }, []);

  const doiNguon = async (n: Nguon) => {
    if (chay) return;
    setKhung(null); setTruc(null); setThongBao('');
    if (n === 'may' && !coQuyen) {
      const ok = await xinQuyenCamera();
      setCoQuyen(ok);
      if (!ok) { setThongBao('Chưa được cấp quyền camera.'); return; }
    }
    setNguon(n);
  };

  const batDau = async () => {
    if (nguon === 'he_thong' && !chon) return;
    if (nguon === 'ip') {
      if (!/^rtsps?:\/\//i.test(rtsp.trim())) { setThongBao('Địa chỉ camera IP phải bắt đầu bằng rtsp://'); return; }
      await luuCaiDat({ rtsp: rtsp.trim() });
    }
    setThongBao('Nạp mô hình và kho khuôn mặt…');
    const mt = { ep: cd.ep, luong: cd.luong };
    try {
      await napMoHinhGoc(mt);
      const k = kho ?? (await taiKho());
      setKho(k);
      setThongBao('');
      dangChay.current = true;
      setChay(true);
      try { await activateKeepAwakeAsync('camera'); } catch { /* bỏ qua */ }
      const ch = { det: MO_HINH_GOC.det, rec: MO_HINH_GOC.rec, det_size: detSize };
      const moc: number[] = [];
      const demFps = (r: { ms: number; mat: unknown[] }) => {
        const t = bayGio();
        moc.push(t);
        while (moc.length && t - moc[0] > 3000) moc.shift();
        setTk({ fps: moc.length > 1 ? ((moc.length - 1) * 1000) / (t - moc[0]) : 0, ms: r.ms, mat: r.mat.length });
      };

      if (nguon === 'he_thong') {
        let cu: SkImage | null = null;
        while (dangChay.current) {
          const kq = await xinKhung(chon!);
          if ('loi' in kq) {
            setThongBao(kq.loi);
            if (kq.loi.includes('API') || kq.loi.includes('Phiên')) break;
            await ngu(500);
            continue;
          }
          const r = await motKhung(kq.anh, ch, mt, MIN_MAT_PX);
          cu?.dispose?.();
          cu = kq.sk;
          setKhung({ sk: kq.sk, hop: veHop(r, k) });
          demFps(r);
          setThongBao('');
        }
      } else {
        let soCu = -1;
        while (dangChay.current) {
          const ref = nguonRef.current;
          if (!ref) { await ngu(200); continue; }
          const kd = giaiGoi(await ref.chup(1280));
          if (!kd.rgba || kd.msCu > 3000) {
            setThongBao(kd.msCu < 0 ? 'Đang chờ hình…' : `Mất hình ${(kd.msCu / 1000).toFixed(0)} s, đang kết nối lại…`);
            await ngu(300);
            continue;
          }
          if (kd.soKhung === soCu) { await ngu(10); continue; } // RTSP: chưa có khung mới
          soCu = kd.soKhung;
          const anh: Anh = { w: kd.w, h: kd.h, c: 4, d: kd.rgba };
          const r = await motKhung(anh, ch, mt, MIN_MAT_PX);
          setTruc({ w: kd.w, h: kd.h, hop: veHop(r, k) });
          demFps(r);
          setThongBao('');
        }
      }
    } catch (e: any) {
      setThongBao('Lỗi: ' + (e?.message ?? String(e)));
    } finally {
      dangChay.current = false;
      setChay(false);
      deactivateKeepAwake('camera');
    }
  };

  const sk = khung?.sk;
  const cao = sk ? (width * sk.height()) / sk.width() : (width * 9) / 16;
  const tl = sk ? width / sk.width() : 1;

  return (
    <Trang>
      <View style={{ marginHorizontal: -14, marginTop: -14, marginBottom: 10, backgroundColor: '#000' }}>
        {nguon === 'he_thong' ? (
          <>
            <Canvas style={{ width, height: cao }}>
              {sk ? <SkImageView image={sk} x={0} y={0} width={width} height={cao} fit="fill" /> : null}
              {khung?.hop.map((h, i) => {
                const [x1, y1, x2, y2] = h.box.map((v) => v * tl);
                const nhan = h.loai === 'nho' ? '' : `${h.ten}${h.diem !== null ? ` ${h.diem.toFixed(2)}` : ''}`;
                return (
                  <Group key={i}>
                    <Rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} color={mauHop(h.loai)} style="stroke" strokeWidth={2} />
                    {nhan ? <SkText x={x1} y={Math.max(14, y1 - 4)} text={nhan} font={font} color={mauHop(h.loai)} /> : null}
                  </Group>
                );
              })}
            </Canvas>
            {!sk ? (
              <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#9aa3b5' }}>Chọn camera rồi bấm Bắt đầu</Text>
              </View>
            ) : null}
          </>
        ) : (
          <NguonTrucTiep
            kieu={nguon}
            nguonRef={nguonRef}
            url={nguon === 'ip' && chay ? cd.rtsp : null}
            tcp={cd.rtspTcp}
            matTruoc={matTruoc}
            hop={truc?.hop ?? []}
            khung={truc ? { w: truc.w, h: truc.h } : null}
            onTrangThai={(t) => { if (t.loai === 'loi' && chay) setThongBao(t.ghi_chu); }}
          />
        )}
      </View>

      {chay || tk.fps ? (
        <Chu nho>{`${tk.fps.toFixed(1)} khung/giây · xử lý ${tk.ms.toFixed(0)} ms · ${tk.mat} mặt · kho ${kho?.tam.length ?? 0} người`}</Chu>
      ) : null}
      {thongBao ? <Chu mau={m.truot}>{thongBao}</Chu> : null}

      <The tieuDe="Nguồn hình">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Chip ten="Camera hệ thống" chon={nguon === 'he_thong'} onPress={() => doiNguon('he_thong')} />
          {HO_TRO ? <Chip ten="Camera điện thoại" chon={nguon === 'may'} onPress={() => doiNguon('may')} /> : null}
          {HO_TRO ? <Chip ten="Camera IP (RTSP)" chon={nguon === 'ip'} onPress={() => doiNguon('ip')} /> : null}
        </View>

        {nguon === 'he_thong' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 }}>
            {cams.map((c) => (
              <Chip key={c._id} ten={c.camera_name || c.camera_code || '?'} chon={chon === c._id} onPress={() => { if (!chay) setChon(c._id); }} />
            ))}
          </View>
        ) : null}
        {nguon === 'may' ? (
          <Lua chon={matTruoc} tat={chay} onPress={() => setMatTruoc((x) => !x)} ten="Dùng camera trước" />
        ) : null}
        {nguon === 'ip' ? (
          <>
            <O nhan="Địa chỉ RTSP của camera" placeholder="rtsp://tài-khoản:mật-khẩu@IP:554/…" value={rtsp} onChangeText={setRtsp}
              secureTextEntry={!hienUrl} editable={!chay} keyboardType="url" />
            <Lua chon={hienUrl} onPress={() => setHienUrl((x) => !x)} ten="Hiện địa chỉ" phu="Địa chỉ có thể chứa mật khẩu camera; app chỉ lưu nó trong kho bảo mật của máy." />
            <Lua chon={cd.rtspTcp} tat={chay} onPress={() => luuCaiDat({ rtspTcp: !cd.rtspTcp })} ten="Truyền qua TCP" phu="Ổn định hơn qua Wi‑Fi. Tắt nếu camera chỉ hỗ trợ UDP." />
          </>
        ) : null}

        <Lua tron chon={detSize === 480} tat={chay} onPress={() => setDetSize(480)} ten="Dò mặt 480 (như máy AI)" />
        <Lua tron chon={detSize === 384} tat={chay} onPress={() => setDetSize(384)} ten="Dò mặt 384 (nhanh hơn, vẫn đủ cho mặt cỡ nhận diện)" />
        {chay
          ? <Nut ten="Dừng" phu onPress={() => { dangChay.current = false; }} />
          : <Nut ten="Bắt đầu nhận diện trên điện thoại" onPress={batDau} tat={nguon === 'he_thong' ? !chon : nguon === 'ip' ? !rtsp.trim() : !coQuyen} />}
        <View style={{ marginTop: 8 }}>
          <Chu mo nho>
            {`${moTaMoiTruong({ ep: cd.ep, luong: cd.luong })}. Xanh: người quen; đỏ: người lạ; xám: mặt hẹp hơn ${MIN_MAT_PX} px, chỉ dò không nhận diện (như máy AI). Kho khuôn mặt chỉ giữ trong bộ nhớ, không lưu trên máy.`}
          </Chu>
        </View>
        <Nut ten="Tải lại kho khuôn mặt" phu tat={chay} onPress={() => { setKho(null); setThongBao('Kho sẽ tải lại khi bắt đầu.'); }} />
      </The>
    </Trang>
  );
}
