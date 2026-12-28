/** Khung đăng nhập dùng chung cho cả app: mọi tính năng đều dùng tài khoản hệ thống. */
import { router } from 'expo-router';
import { ReactNode, useState, useSyncExternalStore } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useCaiDat } from '../lib/cai-dat';
import { dangNhap, daDangNhap, ngheDangNhap } from '../lib/he-thong';
import { Chu, Nut, O, The, Trang, useMau } from './ui';

export function useDaDangNhap() {
  return useSyncExternalStore(ngheDangNhap, daDangNhap);
}

export function CanDangNhap({ children }: { children: ReactNode }) {
  const ok = useDaDangNhap();
  const cd = useCaiDat();
  const m = useMau();
  const [ten, setTen] = useState('');
  const [mk, setMk] = useState('');
  const [loi, setLoi] = useState('');
  const [dang, setDang] = useState(false);
  if (ok) return <>{children}</>;
  const vao = async () => {
    setDang(true); setLoi('');
    try { await dangNhap(ten.trim(), mk); setMk(''); } catch (e: any) {
      setLoi(e?.message?.includes('Network') ? 'Không kết nối được hệ thống. Kiểm tra địa chỉ hệ thống trong Cài đặt.' : String(e?.message ?? e));
    } finally { setDang(false); }
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: m.nen }}>
      <Trang>
        <View style={{ paddingVertical: 24 }}>
          <Chu dam>AI Camera</Chu>
          <Chu mo nho>Hệ thống camera nhận diện khuôn mặt</Chu>
        </View>
        <The tieuDe="Đăng nhập">
          {!cd.heThong ? <View style={{ marginBottom: 8 }}><Chu mau={m.truot}>Chưa có địa chỉ hệ thống. Bấm &quot;Cài đặt&quot; bên dưới để nhập.</Chu></View> : null}
          <O nhan="Tên đăng nhập" value={ten} onChangeText={setTen} textContentType="username" />
          <O nhan="Mật khẩu" value={mk} onChangeText={setMk} secureTextEntry textContentType="password" onSubmitEditing={vao} />
          <Nut ten="Đăng nhập" onPress={vao} tat={dang || !ten || !mk || !cd.heThong} dangChay={dang} />
          {loi ? <View style={{ marginTop: 8 }}><Chu mau={m.truot}>{loi}</Chu></View> : null}
          <View style={{ marginTop: 8 }}><Chu mo nho>Cùng tài khoản với trang web. App không lưu mật khẩu.</Chu></View>
        </The>
        <Pressable onPress={() => router.push('/cai-dat')} style={{ padding: 8, alignSelf: 'center' }}>
          <Chu mau={m.nhan}>Cài đặt{cd.heThong ? ` · ${cd.heThong}` : ''}</Chu>
        </Pressable>
      </Trang>
    </SafeAreaView>
  );
}
