/**
 * Khung xem cho hai nguồn hình mà điện thoại tự đọc (không qua iMac): camera của máy
 * và camera IP (RTSP). Hình do native vẽ; khung mặt vẽ đè bằng View của React Native.
 */
import { Ref, useState } from 'react';
import { PermissionsAndroid, Platform, Text, useWindowDimensions, View } from 'react-native';

import { KhungCameraMay, KhungRtsp, NguonRef, TrangThai } from '../../modules/khung-hinh';

export type HopVe = { box: number[]; ten: string; diem: number | null; loai: 'quen' | 'la' | 'nho' };
export type KieuNguon = 'may' | 'ip';

export const mauHop = (l: HopVe['loai']) => (l === 'quen' ? '#2fbf71' : l === 'la' ? '#ff5c5c' : '#9aa3b5');

export async function xinQuyenCamera(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA, {
    title: 'Dùng camera của điện thoại',
    message: 'App dò và nhận diện khuôn mặt ngay trên máy. Hình không được gửi đi đâu.',
    buttonPositive: 'Cho phép',
  });
  return r === PermissionsAndroid.RESULTS.GRANTED;
}

export function NguonTrucTiep({
  kieu, nguonRef, url, tcp, matTruoc, hop, khung, onTrangThai, chieuCaoToiDa,
}: {
  kieu: KieuNguon;
  nguonRef: Ref<NguonRef>;
  url?: string | null;
  tcp?: boolean;
  matTruoc?: boolean;
  hop: HopVe[];
  /** Kích thước khung đang xử lý (toạ độ của các hộp). */
  khung: { w: number; h: number } | null;
  onTrangThai?: (t: TrangThai) => void;
  chieuCaoToiDa?: number;
}) {
  const { width, height } = useWindowDimensions();
  const [kt, setKt] = useState<{ w: number; h: number } | null>(null);
  const ty = khung ?? kt ?? { w: 16, h: 9 };
  let rong = width;
  let cao = (width * ty.h) / ty.w;
  const toiDa = chieuCaoToiDa ?? height * 0.6;
  if (cao > toiDa) { cao = toiDa; rong = (cao * ty.w) / ty.h; }
  const tl = khung ? rong / khung.w : 1;
  // Camera trước: hình xem trước bị lật gương, khung phân tích thì không.
  const lat = kieu === 'may' && matTruoc;

  const ganTrangThai = (e: { nativeEvent: TrangThai }) => {
    const t = e.nativeEvent;
    if (t.w > 0 && t.h > 0) setKt({ w: t.w, h: t.h });
    onTrangThai?.(t);
  };

  if (!KhungRtsp || !KhungCameraMay) {
    return (
      <View style={{ height: 120, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' }}>
        <Text style={{ color: '#9aa3b5' }}>Nguồn hình này hiện chỉ có trên Android</Text>
      </View>
    );
  }

  return (
    <View style={{ width, alignItems: 'center', backgroundColor: '#000' }}>
      <View style={{ width: rong, height: cao }}>
        {kieu === 'ip'
          ? <KhungRtsp ref={nguonRef} url={url ?? null} tcp={tcp ?? true} onTrangThai={ganTrangThai} style={{ width: rong, height: cao }} />
          : <KhungCameraMay ref={nguonRef} matTruoc={!!matTruoc} onTrangThai={ganTrangThai} style={{ width: rong, height: cao }} />}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: rong, height: cao }}>
          {hop.map((h, i) => {
            let [x1, y1, x2, y2] = h.box.map((v) => v * tl);
            if (lat) [x1, x2] = [rong - x2, rong - x1];
            const nhan = h.loai === 'nho' ? '' : `${h.ten}${h.diem !== null ? ` ${h.diem.toFixed(2)}` : ''}`;
            return (
              <View key={i} style={{ position: 'absolute', left: x1, top: y1, width: x2 - x1, height: y2 - y1, borderWidth: 2, borderColor: mauHop(h.loai) }}>
                {nhan ? (
                  <Text numberOfLines={1} style={{ position: 'absolute', top: -18, left: -2, color: '#fff', backgroundColor: mauHop(h.loai), fontSize: 11, fontWeight: '700', paddingHorizontal: 3 }}>
                    {nhan}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}
