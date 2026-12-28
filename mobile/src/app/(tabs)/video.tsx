/** Danh sách video đã ghi (như trang Video List của web), mới nhất trước; bấm để xem. */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Chip, Chu, useMau } from '../../components/ui';
import { Camera, lay, taiCamera, taiTenNguoi } from '../../lib/he-thong';
import { anhVideo, hienTen, laNguoiLa, ngayGio, thoiLuong } from '../../lib/hien-thi';

type Video = {
  _id: string;
  video_code: string;
  video_url: string;
  video_bytes?: number;
  person_ids: string[];
  start_time: string;
  end_time: string;
  camera?: { camera_id: string; camera_code?: string; camera_name?: string; camera_display?: string };
};

function DongVideo({ v, ten }: { v: Video; ten: Map<string, string> }) {
  const m = useMau();
  const giay = (new Date(v.end_time).getTime() - new Date(v.start_time).getTime()) / 1000;
  const nguoi = v.person_ids.map((id) => ten.get(id)).filter((x): x is string => !!x);
  const quen = nguoi.filter((n) => !laNguoiLa(n)).map(hienTen);
  const soLa = nguoi.filter(laNguoiLa).length + v.person_ids.filter((id) => !ten.has(id)).length;
  const tieuDe = `${v.camera?.camera_display ?? v.camera?.camera_code ?? ''} · ${ngayGio(v.start_time)}`;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/xem-video', params: { url: v.video_url, tieuDe } })}
      style={({ pressed }) => ({ flexDirection: 'row', padding: 10, backgroundColor: m.the, borderBottomWidth: 1, borderColor: m.vien, opacity: pressed ? 0.7 : 1 })}
    >
      <Image source={anhVideo(v.video_url) ? { uri: anhVideo(v.video_url)! } : undefined}
        style={{ width: 72, height: 72, borderRadius: 8, backgroundColor: m.vien }} contentFit="cover" />
      <View style={{ flex: 1, marginLeft: 10 }}>
        <Text style={{ color: m.chu, fontWeight: '600', fontSize: 15 }}>{ngayGio(v.start_time)} · {thoiLuong(giay)}</Text>
        <Chu mo nho>{v.camera?.camera_display ?? v.camera?.camera_code ?? ''}</Chu>
        <Chu nho>
          {quen.length ? quen.join(', ') : ''}
          {soLa ? `${quen.length ? ' · ' : ''}${soLa} người lạ` : ''}
          {!quen.length && !soLa ? 'Không ghi nhận người' : ''}
        </Chu>
        {v.video_bytes ? <Chu mo nho>{(v.video_bytes / 1e6).toFixed(1)} MB</Chu> : null}
      </View>
    </Pressable>
  );
}

export default function DanhSachVideo() {
  const m = useMau();
  const [ds, setDs] = useState<Video[]>([]);
  const [cams, setCams] = useState<Camera[]>([]);
  const [cam, setCam] = useState<string | null>(null);
  const [ten, setTen] = useState<Map<string, string>>(new Map());
  const [trang, setTrang] = useState(1);
  const [het, setHet] = useState(false);
  const [tong, setTong] = useState(0);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');

  useEffect(() => {
    taiCamera().then(setCams).catch(() => {});
    taiTenNguoi().then(setTen).catch(() => {});
  }, []);

  const tai = useCallback(async (p: number) => {
    setDang(true); setLoi('');
    try {
      const q = new URLSearchParams({ page: String(p), limit: '20' });
      if (cam) q.set('camera_id', cam);
      const r = await lay<{ data: Video[]; pages: number; total: number }>('/videos?' + q.toString());
      setDs((x) => (p === 1 ? r.data : [...x, ...r.data]));
      setTrang(p);
      setTong(r.total);
      setHet(p >= r.pages);
    } catch (e: any) { setLoi(String(e?.message ?? e)); } finally { setDang(false); }
  }, [cam]);

  // Tải lại từ trang 1 khi đổi camera: gọi mạng, không phải trạng thái dẫn xuất.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { tai(1); }, [tai]);

  return (
    <FlatList
      style={{ backgroundColor: m.nen }}
      data={ds}
      keyExtractor={(v) => v._id}
      renderItem={({ item }) => <DongVideo v={item} ten={ten} />}
      refreshControl={<RefreshControl refreshing={dang && trang === 1} onRefresh={() => tai(1)} />}
      onEndReached={() => { if (!dang && !het) tai(trang + 1); }}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <View style={{ padding: 10 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <Chip ten="Mọi camera" chon={!cam} onPress={() => setCam(null)} />
            {cams.map((c) => <Chip key={c._id} ten={c.camera_code ?? c.camera_name ?? '?'} chon={cam === c._id} onPress={() => setCam(c._id)} />)}
          </ScrollView>
          <Chu mo nho>{tong} video</Chu>
          {loi ? <Chu mau={m.truot}>{loi}</Chu> : null}
        </View>
      }
      ListEmptyComponent={!dang ? <View style={{ padding: 20 }}><Chu mo>Không có video nào.</Chu></View> : undefined}
    />
  );
}
