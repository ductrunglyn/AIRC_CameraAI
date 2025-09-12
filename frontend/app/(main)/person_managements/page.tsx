'use client';
import React, { useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import { Calendar } from 'primereact/calendar';
import { Button } from 'primereact/button';
import { Toast } from 'primereact/toast';

import EntityPageTemplate from '@/layout/components/pages/EntityPageTemplate';
import ImageDialog from '@/layout/components/pages/ImageDialog';

interface Person {
  _id?: string;
  person_code: string;
  full_name: string;
  birth_date: string; // ISO string
  gender: 'Male' | 'Female' | 'Other' | '';
  position_id?: string;
  phone_number: string;
  email: string;
  address: string;
  latest_image_version?: number;
  created_at?: string;
  updated_at?: string;
}

const LABEL = 'Person';
const PLURAL = 'People';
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

/** Parse OCR ParsedText from CCCD -> fields (robust, diacritics-insensitive, gender only from label line) */
function parseCCCD(parsedText: string): Partial<Person> {
  // --- Normalize ---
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

  // --- Person code ---
  let person_code = '';
  {
    const byLabel =
      normText.match(/(?:\bso\b|\bso \/ no\b|\bno\b|so i no|so no)[:\s]*([0-9]{9,12})/) ||
      normText.match(/\b([0-9]{9,12})\b/);
    if (byLabel) person_code = byLabel[1];
  }

  // --- Full name ---
  let name = getLineAfter(['ho va ten', 'full name']);
  if (!name) {
    const dobIdx = normLines.findIndex(
      (l) => l.includes('ngay sinh') || l.includes('date of birth')
    );
    const stop = dobIdx >= 0 ? dobIdx : normLines.length;
    for (let i = stop - 1; i >= 0; i--) {
      const line = origLines[i];
      if (/^[A-ZÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚĂĐĨŨƠƯÝỲỴỶỸ\s]+$/.test(line) && line.length > 5) {
        name = line.trim();
        break;
      }
    }
  }
  const full_name = name ? toTitle(name) : '';

  // --- Birth date ---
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
      // thử ngay dòng có nhãn
      birthIso = dateFrom(origLines[dobLabelIdx]) || '';
      // nếu không có, thử dòng kế tiếp (OCR hay xuống dòng sau dấu “:”)
      if (!birthIso && dobLabelIdx + 1 < origLines.length) {
        birthIso = dateFrom(origLines[dobLabelIdx + 1]) || '';
      }
    }
  }

  // --- Gender: CHỈ check ngay dòng có label ---
  let gender: Person['gender'] = 'Other';
  {
    const labelIdx = normLines.findIndex(
      (l) => l.includes('gioi tinh') || l.includes('sex')
    );

    if (labelIdx >= 0) {
      const raw = origLines[labelIdx] || '';
      const seg = norm(raw)
        .replace(/\bviet\s+nam\b/g, ' ') // tránh ăn "nam" trong "Viet Nam"
        .replace(/\bha\s+nam\b/g, ' ');  // tránh "Ha Nam"

      if (/\bfemale\b|\bnu\b/.test(seg)) gender = 'Female';
      else if (/\bmale\b|\bnam\b/.test(seg)) gender = 'Male';
    }
  }

  // --- Address ---
  let address = '';
  {
    const resIdx = normLines.findIndex(
      (l) => l.includes('noi thuong tru') || l.includes('place of residence')
    );
    if (resIdx >= 0) {
      const lines: string[] = [];
      if (resIdx + 1 < origLines.length) lines.push(origLines[resIdx + 1]);
      if (resIdx + 2 < origLines.length) lines.push(origLines[resIdx + 2]);
      address = lines.join(', ');
    } else {
      const originIdx = normLines.findIndex(
        (l) => l.includes('que quan') || l.includes('place of origin')
      );
      if (originIdx >= 0 && originIdx + 1 < origLines.length) {
        address = origLines[originIdx + 1];
      }
    }
    address = stripDiacritics(address).trim();
  }

  return {
    person_code: stripDiacritics(person_code),
    full_name,
    birth_date: birthIso,
    gender,
    address,
  };
}

// ===== Component =============================================================
const PersonManagements: React.FC = () => {
  // Image dialog state
  const [displayImageDialog, setDisplayImageDialog] = useState(false);
  const [currentPerson, setCurrentPerson] = useState<Person | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openImageDialog = (row: Person) => {
    setCurrentPerson(row);
    setDisplayImageDialog(true);
  };
  const hideImageDialog = () => {
    setDisplayImageDialog(false);
    setCurrentPerson(null);
  };

  const toast = useRef<Toast>(null);

  const genderOptions = useMemo(
    () => [
      { label: 'Male', value: 'Male' },
      { label: 'Female', value: 'Female' },
      { label: 'Other', value: 'Other' },
    ],
    []
  );

  const cols = [
    { field: 'person_code', header: 'Code', sortable: true, style: { minWidth: '5rem' } },
    { field: 'full_name', header: 'Name', sortable: true, style: { minWidth: '14rem' } },
    { field: 'gender', header: 'Gender', sortable: true, style: { minWidth: '5rem' } },
    {
      field: 'birth_date',
      header: 'Birth Date',
      sortable: true,
      style: { minWidth: '10rem' },
      body: (row: Person) => (row.birth_date ? format(new Date(row.birth_date), 'dd/MM/yyyy') : ''),
    },
    { field: 'email', header: 'Email', style: { minWidth: '14rem' } },
    { field: 'phone_number', header: 'Phone Number', style: { minWidth: '10rem' } },
    { field: 'address', header: 'Address', style: { minWidth: '14rem' } },
    {
      field: 'latest_image_version',
      header: 'Latest Image Version',
      sortable: true,
      style: { minWidth: '5rem' },
      className: 'text-center',
    },
  ];

  const fields = [
    { key: 'person_code' as const, label: 'Person Code', type: 'text', searchClassNames: ['col-4'], saveClassNames: ['col-6'] },
    { key: 'gender' as const, label: 'Gender', type: 'dropdown', options: genderOptions, searchClassNames: ['col-4'], saveClassNames: ['col-6'] },
    {
      key: 'birth_date' as const,
      label: 'Birth Date',
      type: 'calendar',
      searchClassNames: ['col-4'],
      saveClassNames: ['col-12'],
      tooltip: 'Supported formats: dd/MM/yyyy, dd/MM, MM/yyyy, yyyy',
    },
    { key: 'full_name' as const, label: 'Full Name', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
    { key: 'email' as const, label: 'Email', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
    { key: 'phone_number' as const, label: 'Phone Number', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
    { key: 'address' as const, label: 'Address', type: 'text', searchClassNames: ['col-6'], saveClassNames: ['col-12'] },
    { key: 'position_id' as const, label: 'Position', type: 'foreignkey', searchClassNames: ['col-9'], saveClassNames: ['col-12'], endpoint: 'positions', displayField: 'position_display' },
    { key: 'latest_image_version' as const, label: 'Latest Image Version', type: 'text', subtype: 'number', searchClassNames: ['col-3'], saveClassNames: ['col-12'] },
  ];

  return (
    <>
      <Toast ref={toast} />

      <EntityPageTemplate<Person>
        label={LABEL}
        plural={PLURAL}
        title={TITLE}
        cols={cols}
        fields={fields}
        endpoint={endpoint}
        deleteIdentifier={DELETE_IDENTIFIER}
        foreignKeys={[
          { key: 'position_id', endpoint: 'positions', displayField: 'position_display' },
        ]}
        // Thêm Upload CCCD ngay đầu form Add (không ảnh hưởng Edit)
        addDialogExtras={({ formData, setFormData, isEditing }) => {
          if (isEditing) return null;
        
          const [previewUrl, setPreviewUrl] = useState<string | null>(null);
        
          const handleCccdUpload = async (file: File) => {
            setPreviewUrl(URL.createObjectURL(file)); // hiển thị preview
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
              // ✅ dùng setFormData từ props
              setFormData((prev) => ({ ...prev, ...info }));
              toast.current?.show({ severity: 'success', summary: 'OCR', detail: 'Parsed ID card successfully.' });
            } catch (e: any) {
              toast.current?.show({ severity: 'error', summary: 'OCR failed', detail: e?.message || 'Unknown error' });
            }
          };
        
          return (
            <div className="mb-3">
              <label className="block mb-2 font-medium">Upload ID Card Image</label>
        
              {/* Hidden input */}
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
        
              {/* Custom button */}
              <Button
                label="Choose File"
                icon="pi pi-upload"
                onClick={() => fileInputRef.current?.click()}
                className="p-button-outlined mr-3"
              />
        
              {/* Preview */}
              {previewUrl && (
              <div className="mt-3">
                <img
                  src={previewUrl}
                  alt="Preview"
                  className="h-6 w-6 object-cover border-round shadow-1"
                />
              </div>
            )}
            </div>
          );
        }}
        
        // Chuẩn hoá dữ liệu trước khi lưu
        beforeSaveTransform={(data) => ({
          ...data,
          full_name: data.full_name ? toTitle(data.full_name) : data.full_name,
          address: data.address ? stripDiacritics(data.address) : data.address,
          gender:
            data.gender === 'Male' || data.gender === 'Female' || data.gender === 'Other'
              ? data.gender
              : 'Other',
        })}
        // Nút xem ảnh từng dòng
        customActions={{
          mode: 'add',
          buttons: [
            (row: Person) => (
              <Button
                key="image"
                icon="pi pi-image"
                className="p-button-text"
                onClick={() => openImageDialog(row)}
                tooltip="View Images"
              />
            ),
          ],
        }}
      />

      {/* Image viewer dialog */}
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
