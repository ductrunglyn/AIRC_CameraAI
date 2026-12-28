/**
 * Các tab lấy từ menu của trang web (nhóm Giám sát + Quản lý nhân sự). Cả app cần
 * đăng nhập. Cài đặt (và phần đo hiệu năng cho báo cáo) mở từ nút bánh răng.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Tabs } from 'expo-router';
import { Pressable, type ColorValue } from 'react-native';

import { CanDangNhap } from '../../components/dang-nhap';
import { useMau } from '../../components/ui';

type Ten = keyof typeof Ionicons.glyphMap;
function icon(ten: Ten) {
  const Icon = ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={ten} color={color as string} size={size} />;
  Icon.displayName = `Icon(${ten})`;
  return Icon;
}

function NutCaiDat() {
  const m = useMau();
  return (
    <Pressable onPress={() => router.push('/cai-dat')} hitSlop={10} style={{ paddingHorizontal: 14 }} accessibilityLabel="Cài đặt">
      <Ionicons name="settings-outline" size={22} color={m.chu} />
    </Pressable>
  );
}

export default function TabLayout() {
  const m = useMau();
  return (
    <CanDangNhap>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: m.nhan,
          headerStyle: { backgroundColor: m.the },
          headerTintColor: m.chu,
          headerRight: NutCaiDat,
          tabBarStyle: { backgroundColor: m.the, borderTopColor: m.vien },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Tổng quan', tabBarIcon: icon('home-outline') }} />
        <Tabs.Screen name="camera" options={{ title: 'Xem camera', tabBarIcon: icon('videocam-outline') }} />
        <Tabs.Screen name="luot" options={{ title: 'Lượt xuất hiện', tabBarIcon: icon('time-outline') }} />
        <Tabs.Screen name="video" options={{ title: 'Video', tabBarIcon: icon('play-circle-outline') }} />
        <Tabs.Screen name="nhan-su" options={{ title: 'Nhân sự', tabBarIcon: icon('people-outline') }} />
      </Tabs>
    </CanDangNhap>
  );
}
