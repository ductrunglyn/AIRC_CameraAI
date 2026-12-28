/** Phát một video đã ghi (URL Cloudinary). */
import { Stack, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { View } from 'react-native';

import { Chu } from '../components/ui';

export default function XemVideo() {
  const { url, tieuDe } = useLocalSearchParams<{ url: string; tieuDe?: string }>();
  const hopLe = typeof url === 'string' && /^https:\/\//.test(url);
  const player = useVideoPlayer(hopLe ? url : null, (p) => { p.play(); });
  return (
    <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}>
      <Stack.Screen options={{ title: tieuDe || 'Video' }} />
      {hopLe ? (
        <VideoView player={player} nativeControls contentFit="contain" style={{ width: '100%', aspectRatio: 16 / 9 }} />
      ) : (
        <View style={{ padding: 20 }}><Chu mau="#fff">Không mở được video này.</Chu></View>
      )}
    </View>
  );
}
