/** Vài thành phần giao diện dùng chung, theo sáng/tối của hệ điều hành. */
import { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, useColorScheme, View,
} from 'react-native';

export function useMau() {
  const toi = useColorScheme() === 'dark';
  return toi
    ? { nen: '#14161b', the: '#1d2027', chu: '#e6e8ee', mo: '#9aa3b5', vien: '#2e333d', nhan: '#7c95ff', dat: '#5fc46f', truot: '#ff7b7b' }
    : { nen: '#f6f7f9', the: '#ffffff', chu: '#1d2230', mo: '#5b6478', vien: '#dde1e8', nhan: '#3b5bdb', dat: '#2b8a3e', truot: '#c92a2a' };
}

export function Trang({ children }: { children: ReactNode }) {
  const m = useMau();
  return (
    <ScrollView style={{ backgroundColor: m.nen }} contentContainerStyle={{ padding: 14, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

export function The({ tieuDe, children }: { tieuDe?: string; children: ReactNode }) {
  const m = useMau();
  return (
    <View style={[s.the, { backgroundColor: m.the, borderColor: m.vien }]}>
      {tieuDe ? <Text style={[s.nhanDe, { color: m.chu }]}>{tieuDe}</Text> : null}
      {children}
    </View>
  );
}

export function Chu({ children, mo, nho, dam, mau }: { children: ReactNode; mo?: boolean; nho?: boolean; dam?: boolean; mau?: string }) {
  const m = useMau();
  return (
    <Text style={{ color: mau ?? (mo ? m.mo : m.chu), fontSize: nho ? 12 : 15, fontWeight: dam ? '600' : '400', lineHeight: nho ? 17 : 21 }}>
      {children}
    </Text>
  );
}

export function O(props: TextInputProps & { nhan?: string }) {
  const m = useMau();
  const { nhan, style, ...p } = props;
  return (
    <View style={{ marginBottom: 10 }}>
      {nhan ? <Text style={{ color: m.mo, fontSize: 13, marginBottom: 4 }}>{nhan}</Text> : null}
      <TextInput
        placeholderTextColor={m.mo}
        autoCapitalize="none"
        autoCorrect={false}
        {...p}
        style={[s.o, { color: m.chu, borderColor: m.vien, backgroundColor: m.nen }, style]}
      />
    </View>
  );
}

export function Nut({ ten, onPress, tat, phu, dangChay }: { ten: string; onPress: () => void; tat?: boolean; phu?: boolean; dangChay?: boolean }) {
  const m = useMau();
  return (
    <Pressable
      onPress={onPress}
      disabled={tat}
      style={({ pressed }) => [
        s.nut,
        phu ? { borderWidth: 1, borderColor: m.nhan, backgroundColor: 'transparent' } : { backgroundColor: m.nhan },
        { opacity: tat ? 0.5 : pressed ? 0.8 : 1 },
      ]}
    >
      {dangChay ? <ActivityIndicator color={phu ? m.nhan : '#fff'} style={{ marginRight: 8 }} /> : null}
      <Text style={{ color: phu ? m.nhan : '#fff', fontWeight: '600', fontSize: 16 }}>{ten}</Text>
    </Pressable>
  );
}

/** Ô chọn (radio nếu `tron`, checkbox nếu không). */
export function Lua({ chon, onPress, ten, phu, tron, tat }: { chon: boolean; onPress: () => void; ten: string; phu?: string; tron?: boolean; tat?: boolean }) {
  const m = useMau();
  return (
    <Pressable onPress={onPress} disabled={tat} style={{ flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 6, opacity: tat ? 0.5 : 1 }}>
      <View style={[s.dau, { borderRadius: tron ? 10 : 4, borderColor: chon ? m.nhan : m.vien, backgroundColor: chon ? m.nhan : 'transparent' }]}>
        {chon ? <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{tron ? '●' : '✓'}</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: m.chu, fontSize: 15 }}>{ten}</Text>
        {phu ? <Text style={{ color: m.mo, fontSize: 12, marginTop: 1 }}>{phu}</Text> : null}
      </View>
    </Pressable>
  );
}

export function Bang({ tieuDe, dong }: { tieuDe: string[]; dong: string[][] }) {
  const m = useMau();
  return (
    <ScrollView horizontal>
      <View>
        {[tieuDe, ...dong].map((r, i) => (
          <View key={i} style={{ flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: m.vien }}>
            {r.map((c, j) => (
              <Text
                key={j}
                style={{
                  color: m.chu, fontSize: 13, fontWeight: i === 0 ? '600' : '400', paddingVertical: 6, paddingHorizontal: 6,
                  width: j === 0 ? 150 : 82, textAlign: j === 0 ? 'left' : 'right',
                }}
              >
                {c}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export function ThanhTienDo({ xong, tong }: { xong: number; tong: number }) {
  const m = useMau();
  const ti = tong > 0 ? Math.min(1, xong / tong) : 0;
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: m.vien, overflow: 'hidden', marginTop: 10 }}>
      <View style={{ width: `${ti * 100}%`, height: 8, backgroundColor: m.nhan }} />
    </View>
  );
}

/** Nút lọc dạng viên thuốc. */
export function Chip({ ten, chon, onPress }: { ten: string; chon: boolean; onPress: () => void }) {
  const m = useMau();
  return (
    <Pressable onPress={onPress} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, marginRight: 6, marginBottom: 6,
      borderWidth: 1, borderColor: chon ? m.nhan : m.vien, backgroundColor: chon ? m.nhan : 'transparent' }}>
      <Text style={{ color: chon ? '#fff' : m.chu, fontSize: 13 }}>{ten}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  the: { borderWidth: 1, borderRadius: 10, padding: 14, marginBottom: 12 },
  nhanDe: { fontWeight: '600', fontSize: 15, marginBottom: 8 },
  o: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 9, fontSize: 15 },
  nut: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 12, borderRadius: 8, marginTop: 6 },
  dau: { width: 20, height: 20, borderWidth: 2, marginRight: 10, marginTop: 1, alignItems: 'center', justifyContent: 'center' },
});
