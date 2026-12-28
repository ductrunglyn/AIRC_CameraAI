'use client';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { format } from 'date-fns';
import { Button } from 'primereact/button';
import { TabMenu } from 'primereact/tabmenu';
import { Tag } from 'primereact/tag';
import { Toast } from 'primereact/toast';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import Thumb from '@/layout/components/pages/Thumb';
import { videoPoster, imageThumb } from '@/layout/utils/media';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
import ImageDialog from '@/layout/components/pages/ImageDialog';
import FaceEnrollDialog from '@/layout/components/pages/FaceEnrollDialog';
import { hienTen, laNguoiCu } from '@/modules/people/tenNguoi';

interface Person {
  _id?: string;
  person_code: string;
  full_name: string;
  birth_date: string; // ISO string
  gender: 'Male' | 'Female' | 'Other' | '';
  position_id?: string | null;
  phone_number: string;
  email: string;
  address: string;
  latest_image_version?: number;
  created_at?: string;
  updated_at?: string;
}

const LABEL = 'Person';
const PLURAL = 'persons'; // khoá i18n riêng cho dòng đếm: "12 người", không phải "12 Mọi người"
const TITLE = 'Personnel Management';
const endpoint = 'people';
const DELETE_IDENTIFIER = 'person_code';

// ===== Helpers ===============================================================
const stripDiacritics = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');

const toTitle = (s: string) =>
  stripDiacritics(s)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** Parse OCR ParsedText từ CCCD */
function parseCCCD(parsedText: string): Partial<Person> {
  const origLines = parsedText
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const norm = (s: string) =>
    stripDiacritics(s).toLowerCase().replace(/\s+/g, ' ').trim();

  const normLines = origLines.map(norm);
  const normText = norm(origLines.join('\n'));

  const getLineAfter = (labels: string[]): string => {
    const idx = normLines.findIndex((l) => labels.some((lb) => l.includes(lb)));
    if (idx >= 0 && idx + 1 < origLines.length) return origLines[idx + 1].trim();
    return '';
  };

  // Person code
  let person_code = '';
  {
    const byLabel =
      normText.match(/(?:\bso\b|\bso \/ no\b|\bno\b|so i no|so no)[:\s]*([0-9]{9,12})/) ||
      normText.match(/\b([0-9]{9,12})\b/);
    if (byLabel) person_code = byLabel[1];
  }

  // Full name
  let name = getLineAfter(['ho va ten', 'full name']);
  const full_name = name ? toTitle(name) : '';

  // Birth date
  let birthIso = '';
  {
    const dobLabelIdx = normLines.findIndex(
      (l) => l.includes('ngay sinh') || l.includes('date of birth')
    );
    const dateFrom = (s: string) => {
      const m = s.match(/\b(\d{2})[\/-](\d{2})[\/-](\d{4})\b/);
      if (!m) return '';
      const d = Number(m[1]), M = Number(m[2]), y = Number(m[3]);
      const dt = new Date(y, M - 1, d);
      return isNaN(dt.getTime()) ? '' : dt.toISOString();
    };
    if (dobLabelIdx >= 0) {
      birthIso = dateFrom(origLines[dobLabelIdx]) || '';
      if (!birthIso && dobLabelIdx + 1 < origLines.length) {
        birthIso = dateFrom(origLines[dobLabelIdx + 1]) || '';
      }
    }
  }

  // Gender
  let gender: Person['gender'] = 'Other';
  {
    const labelIdx = normLines.findIndex(
      (l) => l.includes('gioi tinh') || l.includes('sex')
    );
    if (labelIdx >= 0) {
      const raw = origLines[labelIdx] || '';
      const seg = norm(raw)
        .replace(/\bviet\s+nam\b/g, ' ')
        .replace(/\bha\s+nam\b/g, ' ');
      if (/\bfemale\b|\bnu\b/.test(seg)) gender = 'Female';
      else if (/\bmale\b|\bnam\b/.test(seg)) gender = 'Male';
    }
  }

  // Address
  let address = '';
  {
    const resIdx = normLines.findIndex(
      (l) => l.includes('noi thuong tru') || l.includes('place of residence')
    );
    if (resIdx >= 0 && resIdx + 1 < origLines.length) {
      address = origLines[resIdx + 1];
    }
    address = stripDiacritics(address).trim();
  }

  return { person_code, full_name, birth_date: birthIso, gender, address };
}

// ===== Component con cho Upload CCCD =========================================
const CccdUpload: React.FC<{ setFormData: any; toast: React.RefObject<Toast> }> = ({ setFormData, toast }) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCccdUpload = async (file: File) => {
    setPreviewUrl(URL.createObjectURL(file));
    try {
      const apiKey = 'K87644001088957';
      const fd = new FormData();
      fd.append('language', 'auto');
      fd.append('ocrengine', '2');
      fd.append('file', file);
      fd.append('apikey', apiKey);

      const res = await fetch('https://api.ocr.space/parse/image', { method: 'POST', body: fd });
      const data = await res.json();
      const parsedText: string = data?.ParsedResults?.[0]?.ParsedText ?? '';
      if (!parsedText) {
        toast.current?.show({ severity: 'warn', summary: 'OCR', detail: 'No text recognized.' });
        return;
      }
      const info = parseCCCD(parsedText);
      setFormData((prev: any) => ({ ...prev, ...info }));
      toast.current?.show({ severity: 'success', summary: 'OCR', detail: 'Parsed ID card successfully.' });
    } catch (e: any) {
      toast.current?.show({ severity: 'error', summary: 'OCR failed', detail: e?.message || 'Unknown error' });
    }
  };

  return (
    <div className="mb-3">
      <label className="block mb-2 font-medium">Upload ID Card Image</label>
      <input
        type="file"
        ref={fileInputRef}
        accept="image/*,application/pdf"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.[0]) {
            handleCccdUpload(e.target.files[0]);
            e.target.value = '';
          }
        }}
      />
      <Button
        label="Choose File"
        icon="pi pi-upload"
        onClick={() => fileInputRef.current?.click()}
        className="p-button-outlined mr-3"
      />
      {previewUrl && (
        <div className="mt-3">
          <img src={previewUrl} alt="Preview" className="h-6 w-6 object-cover border-round shadow-1" />
        </div>
      )}
    </div>
  );
};

// ===== Hộp chi tiết ==========================================================
// Bảng chỉ giữ vài cột cơ bản cho khỏi cuộn ngang (26/10/2026); bấm vào một dòng
// là xem đủ mọi trường ở đây, kể cả nhãn nguồn hồ sơ ("Từ người lạ"…).
const DongChiTiet: React.FC<{ nhan: string; children: React.ReactNode }> = ({ nhan, children }) => (
  <div className="col-6 py-2">
    <div className="text-sm" style={{ color: 'var(--text-color-secondary)' }}>
      {nhan}
    </div>
    <div className="font-medium" style={{ overflowWrap: 'anywhere' }}>
      {children === '' || children === null || children === undefined ? '—' : children}
    </div>
  </div>
);

const ngay = (s?: string | null, gio = false) => {
  if (!s) return '';
  const d = new Date(s);
  return isNaN(d.getTime()) ? '' : format(d, gio ? 'dd/MM/yyyy HH:mm' : 'dd/MM/yyyy');
};

/** "POS003 - Nhân viên" -> "Nhân viên": trong bảng chỉ cần tên chức vụ. */
const tenChucVu = (display?: string | null) => {
  const s = String(display ?? '');
  const i = s.indexOf(' - ');
  return i >= 0 ? s.slice(i + 3) : s;
};

type Nhom = 'staff' | 'returning';

// ===== Component chính ========================================================
const PersonManagements: React.FC = () => {
  const { t } = useTranslation();
  const [displayImageDialog, setDisplayImageDialog] = useState(false);
  const [displayFaceDialog, setDisplayFaceDialog] = useState(false);
  const [currentPerson, setCurrentPerson] = useState<Person | null>(null);
  const toast = useRef<Toast>(null);

  // Hai danh sách trên cùng endpoint /people (yêu cầu 26/10/2026): nhân sự thật
  // và "Người cũ N" — người lạ đã duyệt vào nhận diện nhưng chưa có tên. Trước đây
  // chín người cũ nằm lẫn giữa hai mươi nhân sự.
  const [nhom, setNhom] = useState<Nhom>('staff');
  // Số người mỗi nhóm cho nhãn thẻ. Khoá bắt đầu bằng 'people' nên useCrud thêm/
  // sửa/xoá xong (invalidate ['people']) là số này tự đếm lại.
  const demNhom = (g: Nhom) => ({
    queryKey: [endpoint, 'group-count', g],
    queryFn: () => axios.get(`${API_BASE_URL}/${endpoint}`, { params: { group: g, limit: 1 } }).then((r) => Number(r.data?.total ?? 0)),
    staleTime: 30_000,
  });
  const soNhanSu = useQuery(demNhom('staff')).data;
  const soNguoiCu = useQuery(demNhom('returning')).data;

  const openImageDialog = (row: Person) => {
    setCurrentPerson(row);
    setDisplayImageDialog(true);
  };
  const hideImageDialog = () => {
    setDisplayImageDialog(false);
    setCurrentPerson(null);
  };

  // Quay video khuon mat de dua vao model AI nhan dien.
  const openFaceDialog = (row: Person) => {
    setCurrentPerson(row);
    setDisplayFaceDialog(true);
  };

  const genderOptions = useMemo(
    () => [
      { label: 'Male', value: 'Male' },
      { label: 'Female', value: 'Female' },
      { label: 'Other', value: 'Other' },
    ],
    []
  );

  // Ảnh đại diện lấy từ kho ảnh của từng người. Nạp MỘT lượt cho cả bảng rồi tra
  // theo person_id — gọi riêng cho mỗi dòng thì bảng 25 dòng thành 25 lượt mạng.
  // Chỉ 2/7 người có video ghi danh để trích khung hình, nhưng phần lớn đều có
  // ảnh trong kho, nên đây mới là nguồn chính; video chỉ là phương án dự phòng.
  const [avatarByPerson, setAvatarByPerson] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    axios
      .get(`${API_BASE_URL}/images`, { params: { limit: 1000 } })
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const img of res.data?.data ?? []) {
          const pid = String(img.person_id ?? '');
          if (pid && img.image_url && !map[pid]) map[pid] = img.image_url;
        }
        setAvatarByPerson(map);
      })
      .catch(() => {
        /* không có ảnh thì hiện ô giữ chỗ — không cần làm phiền người dùng */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const anhCua = (row: Person, size: number) =>
    imageThumb(avatarByPerson[String(row._id ?? '')], { size, face: true }) ??
    videoPoster((row as any).face_video_url, { size, face: true });

  // Nhãn nguồn hồ sơ — giờ chỉ hiện trong hộp chi tiết. Riêng hồ sơ tự động còn
  // THIẾU thông tin vẫn đánh dấu ngay trong bảng: đó là việc cần làm, không phải
  // thông tin tham khảo.
  const nhanNguon = (row: any) => (
    <>
      {row.enroll_source === 'stranger' && <Tag severity="info" value={t('From stranger review')} />}
      {row.enroll_source === 'auto' && (
        <Tag severity={row.needs_review ? 'warning' : 'info'} value={row.needs_review ? 'Tự động · chờ bổ sung' : 'Tự động'} />
      )}
    </>
  );

  const cotAnh = {
    header: 'Photo',
    style: { width: '4rem' },
    // Không phóng to ngay trong bảng: bấm vào dòng đã mở hộp chi tiết, có ảnh lớn.
    body: (row: Person) => <Thumb src={anhCua(row, 96)} alt={row.full_name || ''} icon="pi pi-user" size={44} preview={false} />,
  };

  // Chỉ sáu cột cơ bản (yêu cầu 26/10/2026); mã, điện thoại, địa chỉ, phiên bản
  // ảnh, ngày tạo/cập nhật chuyển vào hộp chi tiết. Bảng hẹp thì cột phụ tự ẩn
  // dần (hideBelow, đo theo bề ngang của bảng) thay vì bắt cuộn ngang.
  const cotNhanSu = [
    cotAnh,
    {
      field: 'full_name',
      header: 'Name',
      sortable: true,
      body: (row: any) => (
        <div>
          <div className="flex align-items-center gap-2 flex-wrap">
            <span className="font-medium">{hienTen(row.full_name, t)}</span>
            {row.enroll_source === 'auto' && row.needs_review && <Tag severity="warning" value="Chờ bổ sung" />}
          </div>
          {/* Cột Chức vụ ẩn khi bảng rất hẹp (điện thoại) thì hiện chức vụ dưới tên. */}
          {row.position_display && (
            <div className="show-below-sm text-sm" style={{ color: 'var(--text-color-secondary)' }}>
              {tenChucVu(row.position_display)}
            </div>
          )}
        </div>
      ),
    },
    {
      field: 'gender',
      header: 'Gender',
      sortable: true,
      style: { width: '6.5rem' },
      hideBelow: 'lg' as const,
      body: (row: Person) => (row.gender ? t(row.gender) : ''),
    },
    {
      field: 'birth_date',
      header: 'Birth Date',
      sortable: true,
      style: { width: '8rem' },
      hideBelow: 'md' as const,
      body: (row: Person) => ngay(row.birth_date),
    },
    {
      field: 'position_display',
      header: 'Position',
      hideBelow: 'sm' as const,
      body: (row: any) => tenChucVu(row.position_display),
    },
    {
      field: 'email',
      header: 'Email',
      hideBelow: 'md' as const,
      // Bảng hẹp thì email xuống dòng TRƯỚC dấu @ ("nm.phong" / "@gmail.com"),
      // không cắt giữa chữ; chỉ địa chỉ quá dài mới phải ngắt ở chỗ khác.
      body: (row: Person) => {
        const e = row.email || '';
        const i = e.indexOf('@');
        return (
          <span style={{ overflowWrap: 'anywhere' }}>
            {i > 0 ? (
              <>
                {e.slice(0, i)}
                <wbr />
                {e.slice(i)}
              </>
            ) : (
              e
            )}
          </span>
        );
      },
    },
  ];

  // Người cũ chưa có tên thật, giới tính, ngày sinh, chức vụ hay email — các cột đó
  // chỉ toàn trống. Giữ ảnh (để nhận ra họ), tên và ngày được duyệt vào nhận diện.
  const cotNguoiCu = [
    cotAnh,
    {
      field: 'full_name',
      header: 'Name',
      sortable: true,
      body: (row: Person) => <span className="font-medium">{hienTen(row.full_name, t)}</span>,
    },
    {
      field: 'created_at',
      header: 'Approved on',
      sortable: true,
      style: { width: '9rem' },
      // Cùng kiểu với cột ngày giờ của các bảng khác: ngày đậm, giờ mờ, một dòng.
      body: (row: Person) =>
        row.created_at ? (
          <span className="cell-datetime">
            {ngay(row.created_at)} <span className="cell-datetime-time">{format(new Date(row.created_at), 'HH:mm')}</span>
          </span>
        ) : (
          ''
        ),
    },
  ];

  const fields = [
    { key: 'person_code' as const, label: 'Person Code' /* khoá i18n */, type: 'text', searchClassNames: ['col-4'], saveClassNames: ['col-6'] , autoGenerated: true },
    // Chỉ BA trường bắt buộc: giới tính, ngày sinh, họ tên. Phải khớp với
    // CreatePersonSchema ở backend/src/validation/person.validation.ts.
    //
    // Email, số điện thoại, địa chỉ và chức vụ để trống được (29/9/2026): thêm
    // nhiều người một lúc mà bắt nhập đủ bảy trường cho từng người thì quá lâu.
    // Nhập phần cơ bản để kịp quay khuôn mặt, phần còn lại bổ sung sau bằng nút Sửa.
    { key: 'gender' as const, label: 'Gender', type: 'dropdown', options: genderOptions, searchClassNames: ['col-4'], saveClassNames: ['col-6'], required: true },
    { key: 'birth_date' as const, label: 'Birth Date', type: 'calendar', searchClassNames: ['col-4'], saveClassNames: ['col-12'], required: true },
    { key: 'full_name' as const, label: 'Full Name', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'], required: true },
    { key: 'email' as const, label: 'Email', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
    { key: 'phone_number' as const, label: 'Phone Number', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
    { key: 'address' as const, label: 'Address', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
    { key: 'position_id' as const, label: 'Position', type: 'foreignkey', searchClassNames: ['col-9'], saveClassNames: ['col-12'], endpoint: 'positions', displayField: 'position_display' },
    { key: 'latest_image_version' as const, label: 'Latest Image Version', type: 'text', subtype: 'number', searchClassNames: ['col-3'], saveClassNames: ['col-12'] },
  ];

  const theNhom = (
    <div className="mb-3">
      <TabMenu
        model={[
          { label: `${t('Staff')}${soNhanSu !== undefined ? ` (${soNhanSu})` : ''}`, icon: 'pi pi-id-card' },
          { label: `${t('Returning people')}${soNguoiCu !== undefined ? ` (${soNguoiCu})` : ''}`, icon: 'pi pi-history' },
        ]}
        activeIndex={nhom === 'staff' ? 0 : 1}
        onTabChange={(e) => setNhom(e.index === 0 ? 'staff' : 'returning')}
      />
      {nhom === 'returning' && (
        <p className="text-sm mt-2 mb-0" style={{ color: 'var(--text-color-secondary)' }}>
          {t('Returning people hint')}
        </p>
      )}
    </div>
  );

  return (
    <>
      <Toast ref={toast} />
      <EntityPageTemplate<Person>
        // key theo nhóm: đổi thẻ là bắt đầu lại từ trang 1 với bộ lọc trống, không
        // mang trang 3 của danh sách này sang danh sách kia.
        key={nhom}
        label={LABEL}
        plural={PLURAL}
        title={TITLE}
        cols={nhom === 'staff' ? cotNhanSu : cotNguoiCu}
        fields={fields}
        endpoint={endpoint}
        deleteIdentifier={DELETE_IDENTIFIER}
        fixedKeywords={{ group: nhom }}
        toolbar={theNhom}
        hideTimestamps
        // Người cũ chỉ sinh ra từ tab "Người lạ" của trang Huấn luyện khuôn mặt.
        noAdd={nhom === 'returning'}
        foreignKeys={[
          { key: 'position_id', endpoint: 'positions', displayField: 'position_display' },
        ]}
        afterCreate={(created) => openFaceDialog(created)}
        addDialogExtras={({ setFormData, isEditing }) => {
          if (isEditing) return null;
          return <CccdUpload setFormData={setFormData} toast={toast} />;
        }}
        beforeSaveTransform={(data) => ({
          ...data,
          // Ô chức vụ để trống gửi null, không gửi chuỗi rỗng — backend không ép
          // được "" thành mã chức vụ.
          position_id: data.position_id ? data.position_id : null,
          full_name: data.full_name ? toTitle(data.full_name) : data.full_name,
          address: data.address ? stripDiacritics(data.address) : data.address,
          gender:
            data.gender === 'Male' || data.gender === 'Female' || data.gender === 'Other'
              ? data.gender
              : 'Other',
        })}
        rowDetail={{
          header: (row) => (
            <div className="flex align-items-center gap-3">
              <Thumb src={anhCua(row, 192)} alt={row.full_name || ''} icon="pi pi-user" size={72} />
              <div className="min-w-0">
                <div className="text-xl font-semibold" style={{ overflowWrap: 'anywhere' }}>
                  {hienTen(row.full_name, t)}
                </div>
                <div className="flex align-items-center gap-2 flex-wrap mt-1">
                  <span className="text-sm font-normal" style={{ color: 'var(--text-color-secondary)' }}>
                    {row.person_code}
                  </span>
                  {nhanNguon(row)}
                </div>
              </div>
            </div>
          ),
          body: (row: any) => (
            <div className="grid">
              <DongChiTiet nhan={t('Gender')}>{row.gender ? t(row.gender) : ''}</DongChiTiet>
              <DongChiTiet nhan={t('Birth Date')}>{ngay(row.birth_date)}</DongChiTiet>
              <DongChiTiet nhan={t('Position')}>{row.position_display}</DongChiTiet>
              <DongChiTiet nhan={t('Email')}>{row.email}</DongChiTiet>
              <DongChiTiet nhan={t('Phone Number')}>{row.phone_number}</DongChiTiet>
              <DongChiTiet nhan={t('Address')}>{row.address}</DongChiTiet>
              <DongChiTiet nhan={t('Latest Image Version')}>{row.latest_image_version ?? ''}</DongChiTiet>
              <DongChiTiet nhan={t('Person Code')}>{row.person_code}</DongChiTiet>
              <DongChiTiet nhan={t('Created At')}>{ngay(row.created_at, true)}</DongChiTiet>
              <DongChiTiet nhan={t('Updated At')}>{ngay(row.updated_at, true)}</DongChiTiet>
              {laNguoiCu(row.full_name) && (
                <div className="col-12 pt-3 text-sm" style={{ color: 'var(--text-color-secondary)' }}>
                  <i className="pi pi-info-circle mr-2" />
                  {t('Returning person rename hint')}
                </div>
              )}
            </div>
          ),
          // Xoá đứng riêng bên trái, xa nút Sửa — hai nút cạnh nhau dễ bấm nhầm.
          footer: (row, { edit, remove }) => (
            <div className="flex flex-wrap gap-2 justify-content-between align-items-center">
              <Button label={t('Delete')} icon="pi pi-trash" severity="danger" text onClick={remove} className="m-0" />
              <div className="flex flex-wrap gap-2 justify-content-end">
                <Button label={t('View Images')} icon="pi pi-image" outlined onClick={() => openImageDialog(row)} className="m-0" />
                <Button label={t('Record face data')} icon="pi pi-user-plus" outlined onClick={() => openFaceDialog(row)} className="m-0" />
                <Button label={t('Edit')} icon="pi pi-pencil" onClick={edit} className="m-0" />
              </div>
            </div>
          ),
        }}
        customActions={{
          mode: 'add',
          buttons: [
            (row: Person) => (
              <Button
                key="image"
                icon="pi pi-image"
                className="p-button-text"
                onClick={() => openImageDialog(row)}
                tooltip={t('View Images')}
              />
            ),
            (row: Person) => (
              <Button
                key="face"
                icon="pi pi-user-plus"
                className="p-button-text"
                onClick={() => openFaceDialog(row)}
                tooltip={t('Record face data')}
              />
            ),
          ],
        }}
      />
      {currentPerson && (
        <FaceEnrollDialog
          visible={displayFaceDialog}
          onHide={() => {
            setDisplayFaceDialog(false);
            setCurrentPerson(null);
          }}
          personId={currentPerson._id!}
          personName={currentPerson.full_name}
        />
      )}
      {currentPerson && (
        <ImageDialog
          visible={displayImageDialog}
          onHide={hideImageDialog}
          personId={currentPerson._id!}
          latestVersion={currentPerson.latest_image_version || 0}
        />
      )}
    </>
  );
};

export default PersonManagements;
export type { Person };
