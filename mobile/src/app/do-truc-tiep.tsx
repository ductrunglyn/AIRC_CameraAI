/**
 * Đo trực tiếp trên điện thoại, KHÔNG cần iMac: nguồn là camera của máy hoặc camera
 * IP (RTSP) mà điện thoại tự nối. Kết quả lưu trên điện thoại và chia sẻ được.
 */
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { Alert, Share, View } from 'react-native';

import { HO_TRO, NguonRef } from '../../modules/khung-hinh';
import { NguonTrucTiep, xinQuyenCamera } from '../components/nguon-truc-tiep';
import { Chip, Chu, Lua, Nut, O, The, Trang, useMau } from '../components/ui';
import { luuCaiDat, useCaiDat } from '../lib/cai-dat';
import { baoCaoMd, DaDung, doMotCauHinh, KieuNguonDo, KqCauHinh, KqTheoDoi, luuBaoCao, theoDoiMat } from '../lib/do-truc-tiep';
import { CAU_HINH_MAY } from '../lib/nhan-dien-truc-tiep';
import { moTaMoiTruong } from '../lib/suy-luan';

export default function DoTrucTiep() {
  const m = useMau();
  const cd = useCaiDat();
  const [nguon, setNguon] = useState<KieuNguonDo>('may');
  const [coQuyen, setCoQuyen] = useState(false);
  const [matTruoc, setMatTruoc] = useState(false);
  const [rtsp, setRtsp] = useState(cd.rtsp);
  const [hienUrl, setHienUrl] = useState(false);
  const [moNguon, setMoNguon] = useState(false);
  const [chon, setChon] = useState<string[]>(CAU_HINH_MAY.map((c) => c.ten));
  const [giay, setGiay] = useState('60');
  const [giayTheoDoi, setGiayTheoDoi] = useState('120');
  const [dangChay, setDangChay] = useState(false);
  const [trangThai, setTrangThai] = useState('');
  const [kq, setKq] = useState<{ md: string; tep: string; dong: KqCauHinh[]; td: KqTheoDoi | null } | null>(null);
  const nguonRef = useRef<NguonRef>(null);
  const dung = useRef({ co: false });

  useEffect(() => {
    if (nguon === 'may' && !coQuyen) xinQuyenCamera().then(setCoQuyen);
  }, [nguon, coQuyen]);

  const hopLeIp = /^rtsps?:\/\//i.test(rtsp.trim());
  const sanSang = nguon === 'may' ? coQuyen : hopLeIp && moNguon;

  const chay = async () => {
    if (!chon.length) return;
    dung.current = { co: false };
    setDangChay(true);
    setKq(null);
    try { await activateKeepAwakeAsync('do-truc-tiep'); } catch { /* bỏ qua */ }
    const mt = { ep: cd.ep, luong: cd.luong };
    const batDau = new Date();
    const chup = () => {
      const r = nguonRef.current;
      if (!r) throw new Error('Nguồn hình chưa sẵn sàng');
      return r.chup(1280);
    };
    const ketQua: KqCauHinh[] = [];
    let td: KqTheoDoi | null = null;
    try {
      for (const ch of CAU_HINH_MAY.filter((c) => chon.includes(c.ten))) {
        ketQua.push(await doMotCauHinh(chup, ch, mt, Math.max(10, Number(giay) || 60), dung.current, setTrangThai));
      }
      const gTd = Number(giayTheoDoi) || 0;
      if (nguon === 'ip' && gTd > 0) {
        setTrangThai('Bắt đầu theo dõi mất kết nối: rút nguồn hoặc cáp mạng của camera, chờ vài giây rồi cắm lại.');
        td = await theoDoiMat(chup, CAU_HINH_MAY[0], mt, gTd, dung.current, setTrangThai);
      }
    } catch (e) {
      if (!(e instanceof DaDung)) {
        Alert.alert('Lỗi khi đo', String((e as Error)?.message ?? e));
      }
    } finally {
      deactivateKeepAwake('do-truc-tiep');
      setDangChay(false);
    }
    if (ketQua.length) {
      const md = baoCaoMd(cd.tenMay, mt, nguon, batDau, ketQua, td);
      let tep = '';
      try { tep = luuBaoCao(md, batDau); } catch (e) { tep = 'không lưu được: ' + String((e as Error)?.message ?? e); }
      setKq({ md, tep, dong: ketQua, td });
      setTrangThai(dung.current.co ? 'Đã dừng; lưu phần đã đo.' : 'Xong.');
    } else {
      setTrangThai(dung.current.co ? 'Đã dừng.' : '');
    }
  };

  const doiNguon = (n: KieuNguonDo) => { if (!dangChay) { setNguon(n); setMoNguon(false); setKq(null); } };

  return (
    <Trang>
      <Chu mo nho>
        Mô hình đóng sẵn trong app và chạy ngay trên điện thoại này. Không cần iMac hay máy chủ đo. Đo được FPS, thời gian xử lý, RAM và (với camera IP) mất kết nối. Precision/recall vẫn phải đo trên bộ ảnh thử.
      </Chu>

      <The tieuDe="Nguồn hình">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          <Chip ten="Camera điện thoại" chon={nguon === 'may'} onPress={() => doiNguon('may')} />
          <Chip ten="Camera IP (RTSP)" chon={nguon === 'ip'} onPress={() => doiNguon('ip')} />
        </View>
        {nguon === 'may' ? (
          <>
            <Lua chon={matTruoc} tat={dangChay} onPress={() => setMatTruoc((x) => !x)} ten="Dùng camera trước" />
            {!coQuyen ? <Chu mau={m.truot}>Cần cấp quyền camera cho app.</Chu> : null}
          </>
        ) : (
          <>
            <O nhan="Địa chỉ RTSP của camera" placeholder="rtsp://tài-khoản:mật-khẩu@IP:554/…" value={rtsp}
              onChangeText={(v) => { setRtsp(v); setMoNguon(false); }} secureTextEntry={!hienUrl} editable={!dangChay} keyboardType="url" />
            <Lua chon={hienUrl} onPress={() => setHienUrl((x) => !x)} ten="Hiện địa chỉ" />
            <Lua chon={cd.rtspTcp} tat={dangChay || moNguon} onPress={() => luuCaiDat({ rtspTcp: !cd.rtspTcp })} ten="Truyền qua TCP" />
            {!moNguon
              ? <Nut ten="Kết nối camera" phu tat={!hopLeIp} onPress={async () => { await luuCaiDat({ rtsp: rtsp.trim() }); setMoNguon(true); }} />
              : null}
            <Chu mo nho>Điện thoại phải vào được cùng mạng với camera.</Chu>
          </>
        )}
      </The>

      {HO_TRO && (nguon === 'may' ? coQuyen : moNguon) ? (
        <View style={{ marginHorizontal: -14, marginBottom: 12 }}>
          <NguonTrucTiep kieu={nguon} nguonRef={nguonRef} url={nguon === 'ip' ? cd.rtsp : null} tcp={cd.rtspTcp}
            matTruoc={matTruoc} hop={[]} khung={null} chieuCaoToiDa={260}
            onTrangThai={(t) => { if (t.loai === 'loi') setTrangThai('Camera: ' + t.ghi_chu); }} />
        </View>
      ) : null}

      <The tieuDe="Cấu hình đo">
        {CAU_HINH_MAY.map((c) => (
          <Lua key={c.ten} chon={chon.includes(c.ten)} tat={dangChay} ten={c.mo_ta}
            onPress={() => setChon((x) => (x.includes(c.ten) ? x.filter((y) => y !== c.ten) : [...x, c.ten]))} />
        ))}
        <O nhan="Số giây đo cho mỗi cấu hình" keyboardType="number-pad" value={giay} onChangeText={setGiay} editable={!dangChay} />
        {nguon === 'ip' ? (
          <O nhan="Theo dõi mất kết nối (giây, 0 = bỏ qua)" keyboardType="number-pad" value={giayTheoDoi} onChangeText={setGiayTheoDoi} editable={!dangChay} />
        ) : null}
        <O nhan="Tên điện thoại (ghi vào kết quả)" value={cd.tenMay} onChangeText={(v) => luuCaiDat({ tenMay: v })} autoCapitalize="sentences" editable={!dangChay} />
        <Chu mo nho>Môi trường: {moTaMoiTruong({ ep: cd.ep, luong: cd.luong })}. Để mặt người trong khung hình suốt lúc đo, và giữ cảnh giống nhau giữa các cấu hình.</Chu>
        {dangChay
          ? <Nut ten="Dừng" phu onPress={() => { dung.current.co = true; }} />
          : <Nut ten="Bắt đầu đo" onPress={chay} tat={!sanSang || !chon.length} />}
        {trangThai ? <View style={{ marginTop: 8 }}><Chu>{trangThai}</Chu></View> : null}
      </The>

      {kq ? (
        <The tieuDe="Kết quả">
          {kq.dong.map((c) => (
            <View key={c.ten} style={{ marginBottom: 8 }}>
              <Chu dam>{c.mo_ta}</Chu>
              <Chu nho>{`FPS ${c.fps} (camera ${c.fps_nguon}) · xử lý p50 ${c.xu_ly_p50} / p95 ${c.xu_ly_p95} ms · ${c.mat_tb} mặt/khung · RAM ${c.ram_dinh_mb ?? '—'} MB`}</Chu>
            </View>
          ))}
          {kq.td ? (
            <Chu nho>{`Mất kết nối: ${kq.td.lan_mat.length} lần; ${kq.td.lan_mat.map((l, i) => `#${i + 1} phát hiện sau ${l.phat_hien_s} s, mất hình ${l.mat_hinh_s ?? 'chưa có lại'} s`).join('; ') || 'không có'}. App chạy tiếp: ${kq.td.chay_tiep ? 'có' : 'không'}.`}</Chu>
          ) : null}
          <View style={{ marginTop: 6 }}><Chu mo nho>Đã lưu trên điện thoại: {kq.tep}</Chu></View>
          <Nut ten="Chia sẻ kết quả (gửi về máy tính)" onPress={() => Share.share({ title: 'Kết quả đo trực tiếp', message: kq.md })} />
        </The>
      ) : null}
    </Trang>
  );
}
