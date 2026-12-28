/**
 * Cài đặt: địa chỉ hệ thống, tài khoản, AI trên điện thoại (bộ tăng tốc, số luồng)
 * và lối vào phần đo hiệu năng cho báo cáo KPI.
 */
import * as Application from 'expo-application';
import * as Device from 'expo-device';
import { router } from 'expo-router';
import { Platform, View } from 'react-native';

import { useDaDangNhap } from '../components/dang-nhap';
import { Chu, Lua, Nut, O, The, Trang } from '../components/ui';
import { luuCaiDat, useCaiDat } from '../lib/cai-dat';
import { dangXuat, layNguoiDung } from '../lib/he-thong';
import { BO_TANG_TOC, PHIEN_BAN_ORT } from '../lib/suy-luan';

export default function CaiDatManHinh() {
  const cd = useCaiDat();
  const daVao = useDaDangNhap();
  const os = Platform.OS === 'ios' ? 'ios' : 'android';
  const nd = layNguoiDung();
  return (
    <Trang>
      <The tieuDe="Hệ thống AI Camera">
        <O nhan="Địa chỉ hệ thống (trang web đang dùng, hoặc http://IP-iMac:8081)" placeholder="https://…"
          value={cd.heThong} onChangeText={(v) => luuCaiDat({ heThong: v.trim() })} keyboardType="url" />
      </The>

      {daVao ? (
        <The tieuDe="Tài khoản">
          <Chu>{nd?.full_name || nd?.username || ''}</Chu>
          <Nut ten="Đăng xuất" phu onPress={async () => { await dangXuat(); router.back(); }} />
        </The>
      ) : null}

      <The tieuDe="AI trên điện thoại">
        <Chu mo nho>
          Tab Xem camera dò và nhận diện khuôn mặt ngay trên máy này. Đổi bộ tăng tốc nếu máy nóng hoặc chậm.
        </Chu>
        {BO_TANG_TOC.filter((b) => b.os.includes(os)).map((b) => (
          <Lua key={b.ma} tron chon={cd.ep === b.ma} ten={b.ten} onPress={() => luuCaiDat({ ep: b.ma })} />
        ))}
        <O nhan="Số luồng CPU" keyboardType="number-pad" value={String(cd.luong)}
          onChangeText={(v) => luuCaiDat({ luong: Math.max(1, Math.min(8, Number(v) || 1)) })} />
      </The>

      <The tieuDe="Đo hiệu năng cho báo cáo KPI">
        <Chu mo nho>
          Mô hình luôn chạy trên điện thoại này. Hai cách đo khác nhau ở nguồn dữ liệu:
        </Chu>
        <View style={{ marginTop: 4 }}>
          <Nut ten="Đo trực tiếp (chỉ cần điện thoại)" onPress={() => router.push('/do-truc-tiep')} />
          <Chu mo nho>Camera của máy hoặc camera IP (RTSP): FPS, độ trễ, RAM, mất kết nối thật.</Chu>
        </View>
        <View style={{ marginTop: 4 }}>
          <Nut ten="Đo bằng bộ ảnh thử (cần máy chủ đo trên iMac)" phu onPress={() => router.push('/do-hieu-nang')} />
          <Chu mo nho>363 ảnh có nhãn: precision, recall, p50/p95 so được với cấu hình gốc. Điện thoại phải cùng mạng với iMac.</Chu>
        </View>
      </The>

      <The tieuDe="Thiết bị">
        <Chu mo nho>
          {`${Device.manufacturer ?? ''} ${Device.modelName ?? ''} · ${Device.osName ?? Platform.OS} ${Device.osVersion ?? ''}\n`
            + `RAM máy ${Device.totalMemory ? (Device.totalMemory / 1e9).toFixed(1) + ' GB' : '?'} · `
            + `ONNX Runtime ${PHIEN_BAN_ORT} · app ${Application.nativeApplicationVersion ?? '?'}`}
        </Chu>
      </The>
    </Trang>
  );
}
