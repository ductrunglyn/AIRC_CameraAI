import { Stack } from 'expo-router';
import { useEffect } from 'react';

import { useMau } from '../components/ui';
import { napCaiDat } from '../lib/cai-dat';

export default function RootLayout() {
  const m = useMau();
  useEffect(() => { napCaiDat(); }, []);
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: m.the }, headerTintColor: m.chu, contentStyle: { backgroundColor: m.nen } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="cai-dat" options={{ title: 'Cài đặt' }} />
      <Stack.Screen name="do-hieu-nang" options={{ title: 'Đo bằng bộ ảnh thử' }} />
      <Stack.Screen name="do-truc-tiep" options={{ title: 'Đo trực tiếp' }} />
      <Stack.Screen name="xem-video" options={{ title: 'Video' }} />
    </Stack>
  );
}
