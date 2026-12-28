/** Lượt xuất hiện: mỗi người một dòng mỗi ngày, như trang web (person-appearances/groups). */
import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';

import { Chip, Chu, useMau } from '../../components/ui';
import { lay, NhomLuot, TrangLuot } from '../../lib/he-thong';
import { gio, hienTen, ngay } from '../../lib/hien-thi';


function DongLuot({ g }: { g: NhomLuot }) {
  const m = useMau();
  return (
  <View style={{ flexDirection: 'row', padding: 10, backgroundColor: m.the, borderBottomWidth: 1, borderColor: m.vien }}>
    <Image source={g.faces[0] ? { uri: g.faces[0] } : undefined} style={{ width: 56, height: 56, borderRadius: 8, backgroundColor: m.vien }} contentFit="cover" />
    <View style={{ flex: 1, marginLeft: 10 }}>
      <Text style={{ color: g.kind === 'stranger' ? m.truot : m.chu, fontWeight: '600', fontSize: 15 }}>
        {hienTen(g.display_name)}{g.person_code ? ` · ${g.person_code}` : ''}
      </Text>
      <Chu mo nho>{g.position_display || (g.kind === 'stranger' ? 'Người lạ' : '')}</Chu>
      <Chu nho>
        {ngay(g.day)} · {gio(g.first_seen)}–{gio(g.last_seen)} · {g.count} lượt
        {g.total_seconds ? ` · ${Math.round(g.total_seconds / 60)} phút` : ''}
      </Chu>
      <Chu mo nho>{g.cameras.map((c) => c.camera_name || c.camera_code).join(', ')}</Chu>
    </View>
  </View>
  );
}

function DanhSach() {
  const m = useMau();
  const [ds, setDs] = useState<NhomLuot[]>([]);
  const [ngays, setNgays] = useState<TrangLuot['days']>([]);
  const [chonNgay, setChonNgay] = useState<string | null>(null);
  const [kieu, setKieu] = useState<'' | 'known' | 'stranger'>('');
  const [trang, setTrang] = useState(1);
  const [het, setHet] = useState(false);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');

  const tai = useCallback(async (p: number) => {
    setDang(true); setLoi('');
    try {
      const q = new URLSearchParams({ page: String(p), limit: '30' });
      if (chonNgay) q.set('day', chonNgay);
      if (kieu) q.set('kind', kieu);
      const r = await lay<TrangLuot>('/person-appearances/groups?' + q.toString());
      setDs((x) => (p === 1 ? r.data : [...x, ...r.data]));
      if (p === 1) setNgays(r.days ?? []);
      setTrang(p);
      setHet(p >= r.pages);
    } catch (e: any) { setLoi(String(e?.message ?? e)); } finally { setDang(false); }
  }, [chonNgay, kieu]);

  // Tải lại từ trang 1 mỗi khi đổi bộ lọc: đây là gọi mạng, không phải trạng thái dẫn xuất.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { tai(1); }, [tai]);

  return (
    <FlatList
      style={{ backgroundColor: m.nen }}
      data={ds}
      keyExtractor={(g) => g._id}
      renderItem={({ item }) => <DongLuot g={item} />}
      refreshControl={<RefreshControl refreshing={dang && trang === 1} onRefresh={() => tai(1)} />}
      onEndReached={() => { if (!dang && !het) tai(trang + 1); }}
      onEndReachedThreshold={0.5}
      ListHeaderComponent={
        <View style={{ padding: 10 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <Chip ten="Tất cả ngày" chon={!chonNgay} onPress={() => setChonNgay(null)} />
            {ngays.slice(-7).reverse().map((d) => (
              <Chip key={d.day} ten={`${ngay(d.day)} (${d.people})`} chon={chonNgay === d.day} onPress={() => setChonNgay(d.day)} />
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <Chip ten="Mọi người" chon={kieu === ''} onPress={() => setKieu('')} />
            <Chip ten="Người quen" chon={kieu === 'known'} onPress={() => setKieu('known')} />
            <Chip ten="Người lạ" chon={kieu === 'stranger'} onPress={() => setKieu('stranger')} />
          </View>
          {loi ? <Chu mau={m.truot}>{loi}</Chu> : null}
        </View>
      }
      ListEmptyComponent={!dang ? <View style={{ padding: 20 }}><Chu mo>Không có lượt xuất hiện nào.</Chu></View> : undefined}
    />
  );
}

export default function Luot() {
  return <DanhSach />;
}
