/**
 * Quản lý nhân sự, CHỈ XEM: hai nhóm như trang web (Nhân sự / Người cũ, /people?group=),
 * tìm theo tên, bấm một người để xem chi tiết. Thêm, sửa, xoá và huấn luyện khuôn
 * mặt vẫn làm trên web.
 */
import { Image } from 'expo-image';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip, Chu, Nut, O, The, useMau } from '../../components/ui';
import { lay } from '../../lib/he-thong';
import { anhThu, anhVideo, hienTen, ngayGio } from '../../lib/hien-thi';

type Nguoi = {
  _id: string;
  person_code?: string;
  full_name?: string;
  gender?: string;
  birth_date?: string;
  phone_number?: string;
  email?: string;
  address?: string;
  position_display?: string;
  face_status?: string;
  face_trained_at?: string;
  face_video_url?: string;
  enroll_source?: string;
};
type Nhom = 'staff' | 'returning';

const GIOI: Record<string, string> = { Male: 'Nam', Female: 'Nữ', Other: 'Khác' };
const TT_MAT: Record<string, string> = {
  trained: 'Đã huấn luyện', pending: 'Chưa huấn luyện', processing: 'Đang xử lý', failed: 'Lỗi huấn luyện',
};
// Tên người dùng gõ vào được backend dùng làm biểu thức chính quy: thoát ký tự đặc biệt.
const thoat = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function Dong({ nhan, gt }: { nhan: string; gt?: string | null }) {
  if (!gt) return null;
  return (
    <View style={{ flexDirection: 'row', paddingVertical: 5 }}>
      <View style={{ width: 120 }}><Chu mo nho>{nhan}</Chu></View>
      <View style={{ flex: 1 }}><Chu nho>{gt}</Chu></View>
    </View>
  );
}

function ChiTiet({ p, anh, dong }: { p: Nguoi; anh: string | null; dong: () => void }) {
  const m = useMau();
  return (
    <Modal visible animationType="slide" onRequestClose={dong}>
      <SafeAreaView style={{ flex: 1, backgroundColor: m.nen }}>
        <View style={{ padding: 14 }}>
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <Image source={anh ? { uri: anh } : undefined} style={{ width: 120, height: 120, borderRadius: 60, backgroundColor: m.vien }} />
            <Text style={{ color: m.chu, fontSize: 18, fontWeight: '700', marginTop: 8 }}>{hienTen(p.full_name)}</Text>
            <Chu mo nho>{p.person_code ?? ''}</Chu>
          </View>
          <The>
            <Dong nhan="Chức vụ" gt={p.position_display} />
            <Dong nhan="Giới tính" gt={p.gender ? GIOI[p.gender] ?? p.gender : null} />
            <Dong nhan="Ngày sinh" gt={p.birth_date ? new Date(p.birth_date).toLocaleDateString('vi-VN') : null} />
            <Dong nhan="Điện thoại" gt={p.phone_number} />
            <Dong nhan="Email" gt={p.email} />
            <Dong nhan="Địa chỉ" gt={p.address} />
            <Dong nhan="Nhận diện khuôn mặt" gt={p.face_status ? TT_MAT[p.face_status] ?? p.face_status : null} />
            <Dong nhan="Huấn luyện lúc" gt={p.face_trained_at ? ngayGio(p.face_trained_at) : null} />
            <Dong nhan="Nguồn hồ sơ" gt={p.enroll_source === 'stranger' ? 'Từ duyệt người lạ' : null} />
          </The>
          <Nut ten="Đóng" phu onPress={dong} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

export default function NhanSu() {
  const m = useMau();
  const [nhom, setNhom] = useState<Nhom>('staff');
  const [tim, setTim] = useState('');
  const [timDung, setTimDung] = useState('');
  const [ds, setDs] = useState<Nguoi[]>([]);
  const [dem, setDem] = useState<Record<Nhom, number | null>>({ staff: null, returning: null });
  const [anh, setAnh] = useState<Map<string, string>>(new Map());
  const [chon, setChon] = useState<Nguoi | null>(null);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState('');

  // Ảnh đại diện: nạp MỘT lượt cho cả danh sách rồi tra theo person_id, như trang web.
  useEffect(() => {
    lay<{ data: { person_id?: string; image_url?: string }[] }>('/images?limit=1000')
      .then((r) => {
        const mp = new Map<string, string>();
        for (const i of r.data) if (i.person_id && i.image_url && !mp.has(String(i.person_id))) mp.set(String(i.person_id), i.image_url);
        setAnh(mp);
      })
      .catch(() => { /* không có ảnh thì hiện ô trống */ });
    for (const g of ['staff', 'returning'] as Nhom[]) {
      lay<{ total: number }>(`/people?group=${g}&limit=1`).then((r) => setDem((d) => ({ ...d, [g]: r.total }))).catch(() => {});
    }
  }, []);

  // Chờ người dùng ngừng gõ 400 ms rồi mới tìm.
  useEffect(() => {
    const t = setTimeout(() => setTimDung(tim.trim()), 400);
    return () => clearTimeout(t);
  }, [tim]);

  const tai = useCallback(async () => {
    setDang(true); setLoi('');
    try {
      const q = new URLSearchParams({ group: nhom, limit: '500' });
      if (timDung) q.set('full_name', thoat(timDung));
      const r = await lay<{ data: Nguoi[] }>('/people?' + q.toString());
      // Danh sách trên web mới nhất trước; ở đây xếp theo mã cho dễ tìm.
      setDs([...r.data].sort((a, b) => String(a.person_code ?? '').localeCompare(String(b.person_code ?? ''), 'vi', { numeric: true })));
    } catch (e: any) { setLoi(String(e?.message ?? e)); } finally { setDang(false); }
  }, [nhom, timDung]);

  // Gọi mạng khi đổi nhóm hoặc từ khoá, không phải trạng thái dẫn xuất.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { tai(); }, [tai]);

  const anhCua = (p: Nguoi, size: number) => anhThu(anh.get(p._id), size) ?? anhVideo(p.face_video_url, size, true);

  return (
    <>
      <FlatList
        style={{ backgroundColor: m.nen }}
        data={ds}
        keyExtractor={(p) => p._id}
        refreshControl={<RefreshControl refreshing={dang} onRefresh={tai} />}
        renderItem={({ item: p }) => (
          <Pressable onPress={() => setChon(p)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', padding: 10, backgroundColor: m.the, borderBottomWidth: 1, borderColor: m.vien, opacity: pressed ? 0.7 : 1 })}>
            <Image source={anhCua(p, 96) ? { uri: anhCua(p, 96)! } : undefined} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: m.vien }} />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={{ color: m.chu, fontWeight: '600', fontSize: 15 }}>{hienTen(p.full_name)}</Text>
              <Chu mo nho>{[p.person_code, p.position_display].filter(Boolean).join(' · ')}</Chu>
            </View>
            {p.face_status && p.face_status !== 'trained'
              ? <Chu nho mau={m.truot}>{TT_MAT[p.face_status] ?? p.face_status}</Chu> : null}
          </Pressable>
        )}
        ListHeaderComponent={
          <View style={{ padding: 10 }}>
            <View style={{ flexDirection: 'row' }}>
              <Chip ten={`Nhân sự${dem.staff != null ? ` (${dem.staff})` : ''}`} chon={nhom === 'staff'} onPress={() => setNhom('staff')} />
              <Chip ten={`Người cũ${dem.returning != null ? ` (${dem.returning})` : ''}`} chon={nhom === 'returning'} onPress={() => setNhom('returning')} />
            </View>
            <O placeholder="Tìm theo tên" value={tim} onChangeText={setTim} autoCapitalize="words" />
            {loi ? <Chu mau={m.truot}>{loi}</Chu> : null}
          </View>
        }
        ListEmptyComponent={!dang ? <View style={{ padding: 20 }}><Chu mo>Không có ai.</Chu></View> : undefined}
      />
      {chon ? <ChiTiet p={chon} anh={anhCua(chon, 192)} dong={() => setChon(null)} /> : null}
    </>
  );
}
