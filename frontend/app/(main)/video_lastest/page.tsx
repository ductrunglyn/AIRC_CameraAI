// File: frontend/app/%28main%29/video_lastest/page.tsx
'use client';
import React, { useState, useEffect, useRef } from 'react';
import { Toast } from 'primereact/toast';
import { useTranslation } from 'react-i18next';
import Thumb from '@/layout/components/pages/Thumb';
import { videoPoster } from '@/layout/utils/media';

import { EntityTable } from '@/layout/components/pages/EntityTable';
import { SearchSection } from '@/layout/components/pages/FormData';
import { SearchButtons } from '@/layout/components/pages/SearchButtons';
import AdvancedQueryPanel from '@/layout/components/pages/AdvancedQueryPanel';
import { useCrud } from '@/layout/hooks/useCrud';
import { useQuery } from '@tanstack/react-query';
import { useToast } from '@/layout/hooks/useToast';
import { HeaderWithLegend } from '@/layout/components/HeaderWithLegend';
import { useForeignKeyDropdown } from '@/layout/hooks/useForeignKeyDropdown';

import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { Card } from 'primereact/card';
import { Tag } from 'primereact/tag';
import axios from 'axios';
import { format } from 'date-fns';
import { Dropdown } from 'primereact/dropdown';
import { MultiSelect } from 'primereact/multiselect';
import { AutoComplete } from 'primereact/autocomplete';
import { Calendar } from 'primereact/calendar';
import { BlockUI } from 'primereact/blockui';
import { formatMatchPreview } from '@/layout/utils/highlightUtils';
import { tenHanhVi } from '@/modules/behavior/tenHanhVi';
import { hienTen } from '@/modules/people/tenNguoi';
import { useQuyen } from '@/layout/hooks/useQuyen';

// Import styles
// CSS chủ đề và CSS chung nạp một lần ở app/layout.tsx — xem ghi chú trong
// EntityPageTemplate.tsx: import chủ đề ở đây sẽ khoá cứng bản sáng vào bundle
// và vô hiệu hoá nút đổi giao diện.

interface Person {
    person_code: string;
    full_name: string;
    position_id: string;
    latest_image_version: number;
    person_last_update_at: Date;
    position_display: string;
}

interface IDPerson extends Person {
    _id: string;
}

interface Severity {
    severity_id: string;
    severity_code: string;
    severity_name: string;
    level: number;
    severity_last_update_at?: Date;
}

interface Behavior {
    behavior_id: string;
    behavior_code: string;
    behavior_name: string;
    behavior_last_update_at?: Date;
    severity?: Severity;
}

interface Appearance {
    start_time: string | Date;
    end_time: string | Date;
    behaviors: Behavior[] | string[]; // Can be Behavior objects or just IDs
}

interface PersonAppearance {
    _id: string;
    video_id: string;
    person_id: string;
    capture_image_url: string;
    updated_at: string;
    created_at: string;
    person_info: Person;
    appearances: Appearance;
}

interface NewPersonAppearance {
    video_id: string;
    person_id: string;
    appearances: Appearance;
}

interface Location {
    location_id: string;
    location_code: string;
    location_name: string;
    location_last_update_at: string | Date;
    location_display: string;
}

interface Camera {
    camera_id: string;
    camera_code: string;
    camera_name: string;
    camera_last_update_at: string | Date;
    location: Location;
    camera_display: string;
}

interface Video {
    _id: string;
    video_code: string;
    video_url: string | null;
    person_ids: string[];
    start_time: string;
    end_time: string;
    created_at: string | Date;
    updated_at: string | Date;
    camera: Camera;
}

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

function VideoManagement() {
    const { t, i18n } = useTranslation();
    const { chiXem } = useQuyen();
    const toast = useRef<any>(null);
    const [sortField, setSortField] = useState<string | undefined>(undefined);
    const [sortOrder, setSortOrder] = useState<1 | 0 | -1 | null | undefined>(undefined);
    // const [videos, setVideos] = useState<Video[]>([]);
    const [searchKeywords, setSearchKeywords] = useState<Partial<Video>>({});
    // Mặc định CHỈ video có người. 936/2055 video (2/10/2026) là đoạn chỉ có chuyển
    // động — bóng nắng, người đi ngang khuất mặt — và chúng lấp kín trang đầu bằng
    // "Không tìm thấy người nào". Công tắc ở đầu trang để xem cả những đoạn đó.
    // Khối lọc 7 ô thu gọn sẵn, như mọi trang danh sách khác.
    const [filtersOpen, setFiltersOpen] = useState(false);
    const [personMap, setPersonMap] = useState<Record<string, Person>>({});
    // const [loading, setLoading] = useState<boolean>(true);
    // const [totalRecords, setTotalRecords] = useState<number>(0);
    const [currentPage, setCurrentPage] = useState<number>(0);
    const [rowsPerPage, setRowsPerPage] = useState<number>(10);
    const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
    const [displayVideoDialog, setDisplayVideoDialog] = useState<boolean>(false);
    const [displayVideoPlayerDialog, setDisplayVideoPlayerDialog] = useState<boolean>(false);
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [editedVideo, setEditedVideo] = useState<Video | null>(null);
    const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

    const [appearancesVideoID, setAppearancesVideoID] = useState<string>('');
    const [editingAppearance, setEditingAppearance] = useState<PersonAppearance | null>(null);

    const [displayPersonEditDialog, setDisplayPersonEditDialog] = useState<boolean>(false);

    const [selectedBehaviorIDs, setSelectedBehaviorIDs] = useState<string[]>([]);

    const [displayDeleteDialog, setDisplayDeleteDialog] = useState<boolean>(false);
    const [videoToDelete, setVideoToDelete] = useState<Video | null>(null);
    const [videoCodeSuggestions, setVideoCodeSuggestions] = useState<any[]>([]);
    const [searchInputs, setSearchInputs] = useState<Partial<Video> extends { behavior_ids: string[] } ? Partial<Video> : any>({});
    const [videoCodeQuery, setVideoCodeQuery] = useState<string>('');

    const [displayAddAppearanceDialog, setDisplayAddAppearanceDialog] = useState(false);
    const [newPersonAppearance, setNewPersonAppearance] = useState<NewPersonAppearance>({
        video_id: '',
        person_id: '',
        appearances: { start_time: '', end_time: '', behaviors: [] } as Appearance
    });

    const [displayDeleteAppearanceDialog, setDisplayDeleteAppearanceDialog] = useState<boolean>(false);
    const [appearanceToDelete, setAppearanceToDelete] = useState<PersonAppearance | null>(null);

    const [isPanelOpen, setIsPanelOpen] = useState(false);
    const [isQueryRunning, setIsQueryRunning] = useState(false);
    const [sqlQuery, setSqlQuery] = useState<string | undefined>(undefined);

    const handleSqlRun = (sql: string) => {
        setIsQueryRunning(true);
        setSqlQuery(sql);
    };

    const handleSqlCancel = () => {
        setIsQueryRunning(false);
        setSqlQuery(undefined);
    };

    const LABEL = `${t('Video')}`;
    // Đúng tên trên menu. Trước đây là "Hệ thống quản lý video" — bấm "Danh sách
    // Video" mà vào một trang tên khác.
    const TITLE = `${t('Video List')}`;
    const ENDPOINT = 'videos';

    const crudOptions = {
        label: LABEL,
        endpoint: ENDPOINT,
        toastRef: toast,
        successMessage: {
            read: `${t(`${LABEL}s`)} ${t('fetched successfully')}`,
            create: `${LABEL} ${t('added successfully')}`,
            update: `${LABEL} ${t('updated successfully')}`,
            delete: `${LABEL} ${t('deleted successfully')}`
        },
        errorMessage: {
            read: `${t('Failed to fetch')} ${t(`${LABEL}s`)}`,
            create: `${t('Failed to add')} ${t(LABEL)}`,
            update: `${t('Failed to update')} ${t(LABEL)}`,
            delete: `${t('Failed to delete')} ${t(LABEL)}`
        },
        foreignKeys: [],
        page: currentPage + 1,
        limit: rowsPerPage,
        // Chỉ lưu và chỉ hiện video có người — bỏ hẳn "chỉ có chuyển động" (2/10/2026).
        keywords: { ...searchKeywords, has_people: 'true' }
    };
    const { data, loading, totalRecords, refetch, saveData, deleteData, saving, deleting } = useCrud<Video>(crudOptions);

    const { showSuccess, showError } = useToast({ toastRef: toast, t });

    useEffect(() => {
        refetch();
    }, [currentPage, rowsPerPage]);

    useEffect(() => {
        refetchPeople();
        refetchBehaviors();
    }, []);

    const onPageChange = (event: { page: number; rows: number }) => {
        setCurrentPage(event.page);
        setRowsPerPage(event.rows);
    };

    const formatDateTime = (dateTimeStr: string) => {
        if (!dateTimeStr) return 'N/A';
        try {
            return format(new Date(dateTimeStr), 'dd/MM/yyyy HH:mm:ss');
        } catch (error) {
            return 'Invalid Datetime format';
        }
    };

    // Templates
    const durationTemplate = (rowData: Video) => {
        if (!rowData.start_time || !rowData.end_time) {
            return <span>{t('N/A')}</span>;
        }

        const start = new Date(rowData.start_time);
        const end = new Date(rowData.end_time);
        const durationMs = end.getTime() - start.getTime();
        if (durationMs <= 0) {
            return <span>{t('N/A')}</span>;
        }
        // "18 giây", "4 phút 50 giây" — trước đây "18 sec(s)" bằng tiếng Anh.
        const total = Math.round(durationMs / 1000);
        const m = Math.floor(total / 60);
        const sec = total % 60;
        const text = m ? (sec ? `${m} ${t('min')} ${sec} ${t('sec')}` : `${m} ${t('min')}`) : `${total} ${t('sec')}`;
        return <span style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{text}</span>;
    };

    const peopleTemplate = (rowData: Video) => {
        if (!rowData.person_ids || rowData.person_ids.length === 0) {
            return <span className="text-500">—</span>;
        }

        // Người lạ: person_id trỏ về bản ghi giữ chỗ "Unknown"/"Guest" — bản ghi này
        // KHÔNG có trong danh sách người (personMap), nên trước đây bị lọc mất và
        // cột trống trơn dù video có người. Không tra ra hồ sơ = người lạ.
        const laNguoiLa = (p?: Person) => !p || !p.full_name || p.full_name === 'Unknown' || p.full_name === 'Guest';
        const quen = rowData.person_ids.map((id) => personMap[id]).filter((p) => !laNguoiLa(p));
        const coNguoiLa = rowData.person_ids.some((id) => laNguoiLa(personMap[id]));
        const actualPeople = [...quen, ...(coNguoiLa ? [{ full_name: t('Stranger'), __la: true } as any] : [])];

        return (
            <div className="flex flex-wrap gap-1">
                {actualPeople.slice(0, 2).map((person, index) => (
                    // Tên người: chip trung tính; chỉ người lạ mang màu (cam) vì đó là
                    // thông tin cần để ý. Trước đây mọi tên đều là chip xanh đặc.
                    <span key={index} className={`chip-nguoi${person.__la ? ' is-la' : ''}`}>
                        {hienTen(person.full_name, t)}
                    </span>
                ))}
                {actualPeople.length > 2 && <span className="chip-nguoi is-them">{`+${actualPeople.length - 2}`}</span>}
            </div>
        );
    };

    // Fetching data
    const fetchPeople = async () => {
        let peopleArray: IDPerson[] = [];
        try {
            const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/people`, { params: { limit: 1000 } }); // mặc định chỉ 10 người — ai ngoài 10 người đó bị hiện thành "Người lạ"
            if (response.data.success) {
                peopleArray = response.data.data;
                const map: Record<string, Person> = {};
                peopleArray.forEach((p) => (map[p._id] = p));
                setPersonMap(map);
            }
        } catch (error) {
            console.error('Error fetching people:', error);
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Cannot fetch people'),
                life: 3000
            });
        }
        return peopleArray;
    };

    const {
        data: peopleData,
        isLoading: loadingPeople,
        error: peopleError,
        refetch: refetchPeople
    } = useQuery({
        queryKey: ['people'],
        queryFn: fetchPeople,
        staleTime: 3 * 60 * 1000
    });

    const { data: camerasData, refetch: refetchCameras } = useForeignKeyDropdown('cameras', 'camera_display');

    const fetchPersonAppearances = async () => {
        try {
            const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances?video_id=${appearancesVideoID}`);
            if (response.data.success) {
                // setPersonAppearances(response.data.data);
                return response.data.data;
            }
        } catch (error) {
            console.error('Error fetching person appearances:', error);
            showError(t('Cannot fetch person appearances'));
        }
    };

    const {
        data: personAppearancesData,
        isLoading: loadingAppearances,
        refetch: refetchPersonAppearances
    } = useQuery({
        queryKey: [appearancesVideoID, 'person-appearances'],
        queryFn: fetchPersonAppearances,
        staleTime: 3 * 60 * 1000
    });

    const { data: behaviorsData, refetch: refetchBehaviors } = useForeignKeyDropdown('behaviors', 'behavior_display');

    // Dialog handlers
    const openVideoDialog = async (video: Video) => {
        setSelectedVideo(video);
        setEditedVideo({ ...video });
        setIsEditing(false);
        refetchPeople();
        refetchCameras();

        try {
            setAppearancesVideoID(video._id);
        } catch (err) {
            console.error('Failed to fetch appearances:', err);
        }

        setDisplayVideoDialog(true);
    };

    const hideVideoDialog = () => {
        setSelectedVideo(null);
        setAppearancesVideoID('');
        setDisplayVideoDialog(false);
    };

    const openVideoPlayerDialog = (video: Video) => {
        setSelectedVideo(video);
        setDisplayVideoPlayerDialog(true);
    };

    const hideVideoPlayerDialog = () => {
        setSelectedVideo(null);
        setDisplayVideoPlayerDialog(false);
    };

    const openAddAppearanceDialog = () => {
        setNewPersonAppearance({
            video_id: selectedVideo!._id,
            person_id: '',
            appearances: { start_time: '', end_time: '', behaviors: [] }
        });
        setDisplayAddAppearanceDialog(true);
    };

    const hideAddAppearanceDialog = () => {
        setDisplayAddAppearanceDialog(false);
    };

    const openPersonEditDialog = (ap: PersonAppearance) => {
        setEditingAppearance(ap);
        setSelectedBehaviorIDs(ap.appearances.behaviors?.filter((b): b is Behavior => typeof b !== 'string').map((b) => b.behavior_id) || []);
        setDisplayPersonEditDialog(true);
    };

    const hidePersonEditDialog = () => {
        setDisplayPersonEditDialog(false);
        setSelectedBehaviorIDs([]);
    };

    const handleUpdate = async () => {
        if (!editedVideo) return;

        try {
            const updatePayload = {
                camera: { camera_id: editedVideo.camera.camera_id },
                person_ids: Array.from(new Set(personAppearancesData.map((pa: PersonAppearance) => pa.person_id))),
                video_url: editedVideo.video_url,
                start_time: editedVideo.start_time,
                end_time: editedVideo.end_time
            };
            console.log('Update video payload:', updatePayload);

            const response = await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/videos/${editedVideo._id}`, updatePayload);

            if (response.data.success) {
                showSuccess(t('Video updated successfully'));
                setIsEditing(false);
                setSelectedVideo(response.data.data);
                refetch();
            }
        } catch (error) {
            console.error('Error updating video:', error);
            showError(t('Failed to update video'));
        }
    };

    const updatePersonIDs = async () => {
        if (!selectedVideo) return;
        try {
            const updatePayload = {
                person_ids: Array.from(new Set(personAppearancesData.map((pa: PersonAppearance) => pa.person_id)))
            };
            console.log('Update video payload:', updatePayload);

            const response = await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/videos/${selectedVideo._id}`, updatePayload);

            if (response.data.success) {
                refetch();
            }
        } catch (error) {
            console.error('Error updating video PersonIDs:', error);
            showError(t('Failed to update video PersonIDs'));
        }
    };

    const handlePersonUpdate = async () => {
        if (!editingAppearance || !selectedVideo?._id) return;
        try {
            console.log('Updating person appearance:', editingAppearance?.appearances ?? {});
            const response = await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances/${editingAppearance._id}`, {
                video_id: selectedVideo._id,
                appearances: { start_time: new Date(editingAppearance.appearances.start_time).toISOString(), end_time: new Date(editingAppearance.appearances.end_time).toISOString(), behaviors: selectedBehaviorIDs }
            });
            if (!response.data.success) {
                showError(t('Failed to update person appearance'));
                return;
            }
            showSuccess(t('Person appearances updated successfully'));
            refetchPersonAppearances();
        } catch (error) {
            console.error('Error updating person appearances:', error);
            showError(t('Failed to update person appearances'));
        }
        hidePersonEditDialog();
    };

    const handleAddPersonAppearance = async () => {
        if (!selectedVideo?._id || !newPersonAppearance?.person_id) return;
        const payload = {
            video_id: selectedVideo._id,
            person_id: newPersonAppearance.person_id,
            appearances: {
                start_time: new Date(newPersonAppearance.appearances.start_time)!.toISOString(),
                end_time: new Date(newPersonAppearance.appearances.end_time)!.toISOString(),
                behaviors: newPersonAppearance.appearances.behaviors
            }
        };
        try {
            await axios.post(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances`, payload);
            await updatePersonIDs(); // Add the new person to the video’s person_ids
            showSuccess(t('Person appearance(s) saved'));
            refetchPersonAppearances();
            hideAddAppearanceDialog();
        } catch {
            showError(t('Failed to save appearance(s)'));
        }
    };

    const handleDeleteAppearance = async (appearance: PersonAppearance) => {
        if (!selectedVideo || !appearance) return;

        try {
            await axios.delete(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances/${appearance._id}`);
            await updatePersonIDs(); // Remove the person from the video’s person_ids
            showSuccess(t('Appearance deleted successfully'));
            refetchPersonAppearances();
            setDisplayDeleteAppearanceDialog(false);
        } catch (error) {
            console.error('Error deleting appearance:', error);
            showError(t('Failed to delete appearance'));
        }
    };

    // Render dialog functions
    const renderPersonEditDialog = () => {
        if (!editingAppearance || !selectedVideo) return null;

        let videoStart: Date;
        let videoEnd: Date;
        if (editedVideo) {
            videoStart = new Date(editedVideo.start_time);
            videoEnd = new Date(editedVideo.end_time);
        } else {
            videoStart = new Date(selectedVideo.start_time);
            videoEnd = new Date(selectedVideo.end_time);
        }

        // (Optional) simple validation flag
        const timesValid = new Date(editingAppearance.appearances.start_time).getTime() < new Date(editingAppearance.appearances.end_time).getTime();

        return (
            <Dialog
                header={t('Edit Appearance')}
                visible={displayPersonEditDialog}
                breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }}
                style={{ width: '50vw' }}
                footer={
                    <div>
                        <Button label={t('Save')} icon="pi pi-check" onClick={handlePersonUpdate} className="mr-2" disabled={!timesValid} />
                        <Button label={t('Cancel')} icon="pi pi-times" onClick={hidePersonEditDialog} className="p-button-text" />
                    </div>
                }
                onHide={hidePersonEditDialog}
            >
                <div className="grid p-fluid">
                    <div className="col-12 md:col-6">
                        <label className="font-bold block mb-2">{t('Start Time')}</label>
                        <Calendar
                            value={editingAppearance.appearances.start_time ? new Date(editingAppearance.appearances.start_time) : null}
                            onChange={(e) => setEditingAppearance({ ...editingAppearance, appearances: { ...editingAppearance.appearances, start_time: (e.value as Date) ?? '' } })}
                            showTime
                            showSeconds
                            hourFormat="24"
                            dateFormat="dd/mm/yy"
                            viewDate={videoStart}
                            minDate={videoStart}
                            maxDate={videoEnd}
                            className="w-full"
                            placeholder={t('Select start time')}
                        />
                    </div>
                    <div className="col-12 md:col-6">
                        <label className="font-bold block mb-2">{t('End Time')}</label>
                        <Calendar
                            value={editingAppearance.appearances.end_time ? new Date(editingAppearance.appearances.end_time) : null}
                            onChange={(e) => setEditingAppearance({ ...editingAppearance, appearances: { ...editingAppearance.appearances, end_time: (e.value as Date) ?? '' } })}
                            showTime
                            showSeconds
                            hourFormat="24"
                            dateFormat="dd/mm/yy"
                            viewDate={videoEnd}
                            minDate={videoStart}
                            maxDate={videoEnd}
                            className="w-full"
                            placeholder={t('Select end time')}
                        />
                    </div>
                    <div className="col-12">
                        <label className="font-bold block mb-2">{t('Behavior')}</label>
                        <MultiSelect
                            value={selectedBehaviorIDs}
                            options={behaviorsData?.options ?? []}
                            optionLabel="label" // <-- this prop tells it where to read the display text
                            optionValue="value" // <-- this prop tells it where to read the unique key
                            onChange={async (e) => {
                                setSelectedBehaviorIDs(e.value as string[]);
                            }}
                            placeholder={t('Choose behavior(s)')}
                            display="chip"
                            className="w-full"
                        />
                    </div>
                </div>
            </Dialog>
        );
    };

    const renderAddAppearanceDialog = () => {
        if (!selectedVideo) return null;
        const peopleOptions = peopleData?.map((p) => ({ label: hienTen(p.full_name, t), value: p._id })) ?? [];
        const videoStart = new Date(selectedVideo.start_time);
        const videoEnd = new Date(selectedVideo.end_time);
        return (
            <Dialog
                header={t('Add Appearance')}
                visible={displayAddAppearanceDialog}
                breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }}
                style={{ width: '50vw' }}
                footer={
                    <div>
                        <Button
                            label={t('Save')}
                            icon="pi pi-check"
                            onClick={handleAddPersonAppearance}
                            className="mr-2"
                            disabled={!newPersonAppearance?.person_id || !newPersonAppearance.appearances?.start_time || !newPersonAppearance.appearances?.end_time}
                        />
                        <Button label={t('Cancel')} icon="pi pi-times" onClick={hideAddAppearanceDialog} className="p-button-text" />
                    </div>
                }
                onHide={hideAddAppearanceDialog}
            >
                <div className="grid p-fluid">
                    <div className="col-12">
                        {/* Ba ô Người / Bắt đầu / Kết thúc vốn đã bắt buộc — nút Lưu bị
                            khoá tới khi đủ cả ba. Nhưng nút xám không nói ra thiếu cái
                            gì, nên thêm dấu sao cho người dùng biết trước. */}
                        <label className="font-bold block mb-2">
                            {t('Person')}
                            <span style={{ color: 'var(--red-500)' }}> *</span>
                        </label>
                        <Dropdown value={newPersonAppearance.person_id} options={peopleOptions} placeholder={t('Choose a person')} onChange={(e) => setNewPersonAppearance({ ...newPersonAppearance, person_id: e.value })} className="w-full" filter />
                    </div>

                    <div className="col-12 md:col-6">
                        <label className="font-bold block mb-2">
                            {t('Start Time')}
                            <span style={{ color: 'var(--red-500)' }}> *</span>
                        </label>
                        <Calendar
                            value={newPersonAppearance.appearances.start_time ? new Date(newPersonAppearance.appearances.start_time) : null}
                            onChange={(e) =>
                                setNewPersonAppearance((prev) => ({
                                    ...prev,
                                    appearances: { ...newPersonAppearance.appearances, start_time: (e.value as Date) ?? '' }
                                }))
                            }
                            showTime
                            showSeconds
                            hourFormat="24"
                            dateFormat="dd/mm/yy"
                            viewDate={videoStart}
                            minDate={videoStart}
                            maxDate={videoEnd}
                            placeholder={t('Select start time')}
                            className="w-full"
                        />
                    </div>
                    <div className="col-12 md:col-6">
                        <label className="font-bold block mb-2">
                            {t('End Time')}
                            <span style={{ color: 'var(--red-500)' }}> *</span>
                        </label>
                        <Calendar
                            value={newPersonAppearance.appearances.end_time ? new Date(newPersonAppearance.appearances.end_time) : null}
                            onChange={(e) =>
                                setNewPersonAppearance((prev) => ({
                                    ...prev,
                                    appearances: { ...newPersonAppearance.appearances, end_time: (e.value as Date) ?? '' }
                                }))
                            }
                            showTime
                            showSeconds
                            hourFormat="24"
                            dateFormat="dd/mm/yy"
                            viewDate={videoEnd}
                            minDate={videoStart}
                            maxDate={videoEnd}
                            placeholder={t('Select end time')}
                            className="w-full"
                        />
                    </div>
                    <div className={'col-12'}>
                        <label className="font-bold block mb-2">{t('Behavior')}</label>
                        <MultiSelect
                            value={newPersonAppearance.appearances.behaviors}
                            options={behaviorsData?.options ?? []}
                            optionLabel="label"
                            optionValue="value"
                            onChange={(e) =>
                                setNewPersonAppearance((prev) => ({
                                    ...prev,
                                    appearances: { ...newPersonAppearance.appearances, behaviors: (e.value as string[]) ?? '' }
                                }))
                            }
                            placeholder={t('Choose behavior(s)')}
                            display="chip"
                            className="w-full"
                        />
                    </div>
                </div>
            </Dialog>
        );
    };

    const renderDeleteAppearanceDialog = () => {
        if (!appearanceToDelete) return null;

        return (
            <Dialog
                header={t('Delete Appearance')}
                visible={displayDeleteAppearanceDialog}
                breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }}
                style={{ width: '30vw' }}
                footer={
                    <div>
                        <Button label={t('Yes')} icon="pi pi-check" onClick={() => handleDeleteAppearance(appearanceToDelete)} className="p-button-danger mr-2" />
                        <Button label={t('No')} icon="pi pi-times" onClick={() => setDisplayDeleteAppearanceDialog(false)} className="p-button-text" />
                    </div>
                }
                onHide={() => setDisplayDeleteAppearanceDialog(false)}
            >
                <p>{t('Are you sure you want to delete this appearance?')}</p>
            </Dialog>
        );
    };

    const renderVideoDialog = () => {
        if (!selectedVideo || !editedVideo) return null;

        const videoFooter = (
            <div>
                {isEditing ? (
                    <>
                        <Button label={t('Save')} icon="pi pi-check" onClick={handleUpdate} className="mr-2" />
                        <Button
                            label={t('Cancel')}
                            icon="pi pi-times"
                            onClick={() => {
                                setIsEditing(false);
                                setEditedVideo({ ...selectedVideo });
                            }}
                            className="p-button-text"
                        />
                    </>
                ) : (
                    <>
                        {!chiXem && <Button label={t('Edit')} icon="pi pi-pencil" onClick={() => setIsEditing(true)} className="p-button-primary mr-2" />}
                        <Button label={t('Close')} icon="pi pi-times" onClick={hideVideoDialog} className="p-button-text" />
                    </>
                )}
            </div>
        );

        const getSeverityTag = (severityLvl: number) => (severityLvl === 0 ? 'success' : severityLvl === 1 ? 'info' : severityLvl === 2 ? null : severityLvl === 3 ? 'warning' : 'danger');

        const behaviorTemplate = (rowData: any) => {
            if (!rowData.appearances?.behaviors?.length) {
                return <span>--</span>;
            }
            return rowData.appearances?.behaviors.map((b: Behavior, i: number) => {
                const severityLvl = b.severity?.level || 0;
                return <Tag key={i} value={tenHanhVi(b.behavior_name, i18n.resolvedLanguage ?? i18n.language)} className="mr-1" severity={getSeverityTag(severityLvl)} />;
            });
        };

        const severityTagTemplate = (rowData: any) => {
            if (!rowData.appearances?.behaviors?.length) return <span>--</span>;
            const severityLvl = Math.max(rowData.appearances?.behaviors?.map((b: Behavior) => b.severity?.level).filter((lvl: number): lvl is number => typeof lvl === 'number' && lvl > 0) ?? []) || 0;
            return <Tag value={severityLvl} className="mr-1" severity={getSeverityTag(severityLvl)} />;
        };

        return (
            <>
                <Dialog
                    header={`Video details from ${selectedVideo.camera.camera_name} - ${selectedVideo.camera.location.location_name}`}
                    visible={displayVideoDialog}
                    breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }}
                    style={{ width: '70vw' }}
                    footer={videoFooter}
                    onHide={hideVideoDialog}
                    maximizable
                >
                    <div className="grid">
                        <div className="col-12 mt-3">
                            <Card title={t('Video Information')}>
                                <div className="grid">
                                    <div className="col-12 md:col-6">
                                        <h4>{t('Basic Information')}</h4>
                                        <div className="field">
                                            {/* Mã video (VID…) như trên bảng cũ, không phải _id của CSDL:
                                                từ 26/10/2026 bảng gọn bỏ cột mã, nên mã nằm ở đây. */}
                                            <label className="font-bold">{t('Video Code')}:</label>
                                            <div>{selectedVideo.video_code || selectedVideo._id}</div>
                                        </div>
                                        <div className="field">
                                            <label className="font-bold">{t('Camera')}:</label>
                                            {isEditing ? (
                                                <Dropdown
                                                    value={editedVideo.camera.camera_id}
                                                    options={camerasData?.options ?? []}
                                                    onChange={(e) => setEditedVideo((v) => (v ? { ...v, camera: { ...v.camera, camera_id: e.value } } : v))}
                                                    optionLabel={'label'}
                                                    optionValue={'value'}
                                                    placeholder={t('Choose a camera')}
                                                    className="w-full"
                                                />
                                            ) : (
                                                <div>{`${selectedVideo.camera.camera_code} - ${selectedVideo.camera.camera_name} (${selectedVideo.camera.location.location_code} - ${selectedVideo.camera.location.location_name})`}</div>
                                            )}
                                        </div>
                                        <div className="field">
                                            <label className="font-bold">{t('Start Time')}:</label>
                                            {isEditing ? (
                                                <Calendar
                                                    value={editedVideo?.start_time ? new Date(editedVideo.start_time) : new Date(selectedVideo.start_time)}
                                                    onChange={(e) => setEditedVideo((v) => (v ? { ...v, start_time: (e.value as Date).toISOString() } : v))}
                                                    showTime
                                                    showSeconds
                                                    viewDate={new Date(selectedVideo.start_time)}
                                                    hourFormat="24"
                                                    dateFormat="dd/mm/yy"
                                                    className="w-full"
                                                />
                                            ) : (
                                                <div>{formatDateTime(isEditing ? editedVideo!.start_time : selectedVideo.start_time)}</div>
                                            )}
                                        </div>
                                        <div className="field">
                                            <label className="font-bold">{t('End Time')}:</label>
                                            {isEditing ? (
                                                <Calendar
                                                    value={editedVideo?.end_time ? new Date(editedVideo.end_time) : new Date(selectedVideo.end_time)}
                                                    onChange={(e) => setEditedVideo((v) => (v ? { ...v, end_time: (e.value as Date).toISOString() } : v))}
                                                    showTime
                                                    showSeconds
                                                    viewDate={new Date(selectedVideo.end_time)}
                                                    hourFormat="24"
                                                    dateFormat="dd/mm/yy"
                                                    className="w-full"
                                                />
                                            ) : (
                                                <div>{formatDateTime(isEditing ? editedVideo!.end_time : selectedVideo.end_time)}</div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="col-12 md:col-6">
                                        <h4>{t('Other Information')}</h4>
                                        <div className="field">
                                            <label className="font-bold">{t('Status')}:</label>
                                            <div>{selectedVideo.video_url ? <Tag severity="success" value={t('Available')} /> : <Tag severity="danger" value={t('Unavailable')} />}</div>
                                        </div>
                                        <div className="field">
                                            <label className="font-bold">{t('Duration')}:</label>
                                            <div>
                                                {isEditing
                                                    ? editedVideo.start_time && editedVideo.end_time && editedVideo.start_time !== editedVideo.end_time
                                                        ? `${Math.floor((new Date(editedVideo.end_time).getTime() - new Date(editedVideo.start_time).getTime()) / 1000)} sec(s)`
                                                        : 'N/A'
                                                    : selectedVideo.start_time && selectedVideo.end_time && selectedVideo.start_time !== selectedVideo.end_time
                                                    ? `${Math.floor((new Date(selectedVideo.end_time).getTime() - new Date(selectedVideo.start_time).getTime()) / 1000)} sec(s)`
                                                    : 'N/A'}
                                            </div>
                                        </div>
                                        <div className="field">
                                            <label className="font-bold">{t('Created At')}:</label>
                                            <div>{formatDateTime(selectedVideo.created_at as string)}</div>
                                        </div>
                                        <div className="field">
                                            <label className="font-bold">{t('Updated At')}:</label>
                                            <div>{formatDateTime(selectedVideo.updated_at as string)}</div>
                                        </div>
                                        {/* <div className="field">
                                        <label className="font-bold">{t('Update Camera At:')}</label>
                                        <div>{formatDateTime(selectedVideo.camera.camera_last_update_at)}</div>
                                    </div> */}
                                    </div>

                                    <div className="col-12">
                                        <h4>{t('Appearances List')}</h4>
                                        <DataTable value={personAppearancesData} stripedRows showGridlines size="small" emptyMessage={t('No Appearances Found in Video')} scrollable scrollHeight="400px">
                                            <Column field="person_info.person_code" header={t('Person Code')} sortable style={{ minWidth: '5rem' }} />
                                            <Column field="person_info.full_name" header={t('Full Name')} sortable style={{ minWidth: '5rem' }} />
                                            <Column field="person_info.position_display" header={t('Position')} sortable style={{ minWidth: '10rem' }} />
                                            <Column
                                                header={t('Capture Image')}
                                                body={(rowData) => {
                                                    const imageUrl = rowData?.capture_image_url;
                                                    if (!imageUrl) return <span>--</span>;

                                                    return <img src={imageUrl} alt="capture" style={{ width: '60px', height: 'auto', cursor: 'zoom-in', borderRadius: '4px' }} onClick={() => setZoomImageUrl(imageUrl)} />;
                                                }}
                                                style={{ minWidth: '5rem' }}
                                            />
                                            <Column field="appearances.start_time" header={t('Start Time')} body={(rowData) => formatDateTime(rowData.appearances?.start_time)} sortable style={{ minWidth: '8rem' }} />
                                            <Column
                                                header={t('Duration')}
                                                style={{ minWidth: '5rem' }}
                                                body={(rowData) => {
                                                    try {
                                                        const start = new Date(rowData.appearances.start_time).getTime();
                                                        const end = new Date(rowData.appearances.end_time).getTime();
                                                        const seconds = Math.floor((end - start) / 1000);
                                                        return <span>{seconds} sec(s)</span>;
                                                    } catch {
                                                        return <span>--</span>;
                                                    }
                                                }}
                                            />
                                            <Column
                                                header={t('Status')}
                                                body={(rowData) => <Tag value={rowData.full_name === 'Guest' ? 'Undetermined' : 'Identified'} severity={rowData.full_name === 'Guest' ? 'warning' : 'success'} />}
                                                style={{ minWidth: '5rem' }}
                                            />
                                            <Column header={<HeaderWithLegend labelKey={t('Behavior')} legendText={t('Severity Level: 0=Green, 1=Cyan, 2=Blue, 3=Orange, 4+=Red')} />} body={behaviorTemplate} style={{ minWidth: '10rem' }} />
                                            <Column header={t('Highest Severity Level')} body={severityTagTemplate} style={{ maxWidth: '5rem', justifyContent: 'center', textAlign: 'center' }} />
                                            <Column
                                                header={t('Actions')}
                                                headerClassName="center-datatable-header"
                                                body={(rowData) => (
                                                    <div className="flex justify-content-center">
                                                        <Button icon="pi pi-pencil" onClick={() => openPersonEditDialog(rowData as PersonAppearance)} disabled={!isEditing} text rounded />
                                                        <Button
                                                            icon="pi pi-trash"
                                                            className="p-button-danger"
                                                            onClick={() => {
                                                                setAppearanceToDelete(rowData as PersonAppearance);
                                                                setDisplayDeleteAppearanceDialog(true);
                                                            }}
                                                            disabled={!isEditing}
                                                            text
                                                            rounded
                                                        />
                                                    </div>
                                                )}
                                                style={{ minWidth: '5rem' }}
                                            />
                                        </DataTable>
                                        {isEditing && <Button icon="pi pi-plus" label={t('Add Appearance')} className="p-button mt-3" onClick={openAddAppearanceDialog} />}
                                    </div>
                                </div>
                            </Card>
                        </div>
                    </div>
                </Dialog>
                <Dialog header={t('Preview')} visible={!!zoomImageUrl} breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }} style={{ width: '60vw' }} onHide={() => setZoomImageUrl(null)} modal>
                    {zoomImageUrl && <img src={zoomImageUrl} alt="Zoomed" style={{ width: '100%', height: 'auto' }} />}
                </Dialog>
            </>
        );
    };

    const renderVideoPlayerDialog = () => {
        if (!selectedVideo || !selectedVideo.video_url) return null;

        const videoFooter = (
            <div>
                <Button label={t('Close')} icon="pi pi-times" onClick={hideVideoPlayerDialog} className="p-button-text" />
            </div>
        );

        return (
            <Dialog
                header={`Video ${t('from')} ${selectedVideo.camera.camera_name} - ${selectedVideo.camera.location.location_name}`}
                visible={displayVideoPlayerDialog}
                breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }}
                style={{ width: '80vw' }}
                footer={videoFooter}
                onHide={hideVideoPlayerDialog}
                maximizable
            >
                <div className="video-container" style={{ position: 'relative', paddingTop: '56.25%' }}>
                    <video controls autoPlay style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }} src={selectedVideo.video_url} />
                </div>
            </Dialog>
        );
    };

    const handleDeleteVideo = async () => {
        const success = await deleteData(videoToDelete?._id || '');
        if (success) {
            setDisplayDeleteDialog(false);
        }
        setVideoToDelete(null);
    };

    const renderDeleteDialog = () => {
        return (
            <Dialog
                header={t('Confirm Delete Video')}
                visible={displayDeleteDialog}
                breakpoints={{ '1200px': '75vw', '960px': '85vw', '641px': '95vw' }}
                style={{ width: '450px' }}
                modal
                footer={
                    <div>
                        <Button
                            label={t('No')}
                            icon="pi pi-times"
                            onClick={() => {
                                setDisplayDeleteDialog(false);
                                setVideoToDelete(null);
                            }}
                            className="p-button-text"
                        />
                        <Button label={t('Yes')} icon="pi pi-check" onClick={handleDeleteVideo} className="p-button-danger" />
                    </div>
                }
                onHide={() => {
                    setDisplayDeleteDialog(false);
                    setVideoToDelete(null);
                }}
            >
                <div className="flex align-items-center justify-content-center">
                    <i className="pi pi-exclamation-triangle mr-3" style={{ fontSize: '2rem', color: 'var(--yellow-700)' }} />
                    <span>
                        {t('Are you sure you want delete this video from')} <b>{videoToDelete?.camera.camera_id}</b> {t('at')} <b>{videoToDelete ? formatDateTime(videoToDelete.start_time) : ''}</b>?
                    </span>
                </div>
            </Dialog>
        );
    };

    const cols = [
        {
            // Khung hình đại diện của đoạn, trích thẳng trên URL Cloudinary. Danh
            // sách video mà chỉ có mã và giờ thì phải mở từng cái mới biết trong
            // đó có gì.
            header: t('Preview'),
            style: { width: '4.5rem' },
            // Điện thoại: bỏ ảnh xem trước để đủ chỗ cho giờ và người trong video.
            hideBelow: 'sm' as const,
            // Không phóng to ngay trong bảng: bấm vào dòng đã mở hộp chi tiết.
            body: (row: any) => <Thumb src={videoPoster(row.video_url, { size: 108 })} alt={row.video_code || ''} icon="pi pi-video" size={48} preview={false} />
        },
        // Bảng gọn (26/10/2026): bỏ cột Mã video, Địa điểm, Ngày tạo/cập nhật —
        // mã và hai mốc thời gian nằm trong hộp Chi tiết (bấm vào dòng), địa điểm
        // đi kèm ngay dưới tên camera. Trước đó bảng phải cuộn ngang cả trên màn 1440.
        // KHÔNG gắn nhãn MAIN ở đây: bản ghi video giữ ảnh chụp camera tại thời
        // điểm quay, còn "camera chính" là trạng thái của HÔM NAY. Gắn vào sẽ nói
        // sai về những video quay từ trước khi đổi camera chính. Ô lọc camera phía
        // trên vẫn hiện nhãn MAIN, và ở đó thì nó đúng.
        {
            field: 'camera.camera_display',
            header: 'Camera',
            hideBelow: 'sm' as const,
            body: (row: Video) => (
                <div>
                    <div>{row.camera?.camera_display || row.camera?.camera_code}</div>
                    {row.camera?.location?.location_name && (
                        <div className="text-sm" style={{ color: 'var(--text-color-secondary)' }}>
                            {row.camera.location.location_name}
                        </div>
                    )}
                </div>
            )
        },
        {
            field: 'start_time',
            header: 'Start Time',
            sortable: true,
            style: { width: '7.5rem' },
            // Giờ trước, ngày mờ bên dưới. Khi bảng hẹp thì thời lượng và mã camera
            // (hai cột đã ẩn) theo xuống dưới cùng ô này.
            body: (row: Video) => (
                <div style={{ fontVariantNumeric: 'tabular-nums' }}>
                    <div>{format(new Date(row.start_time), 'HH:mm:ss')}</div>
                    <div className="text-sm" style={{ color: 'var(--text-color-secondary)' }}>
                        {format(new Date(row.start_time), 'dd/MM/yyyy')}
                        <span className="show-below-md-inline"> · {durationTemplate(row)}</span>
                    </div>
                    <div className="show-below-sm text-sm" style={{ color: 'var(--text-color-secondary)' }}>
                        {row.camera?.camera_code}
                    </div>
                </div>
            )
        },
        { header: 'Duration', sortable: true, style: { width: '7rem' }, hideBelow: 'md' as const, body: durationTemplate },
        { header: 'People in video', body: peopleTemplate }
        // Bỏ cột "Trạng thái": trang chỉ còn video đã tải lên xong (bản ghi chỉ sinh
        // ra SAU khi Cloudinary nhận video), nên cột này lúc nào cũng "Có sẵn".
    ];

    const fields = [
        { key: 'camera_id' as keyof Video, label: t('Camera'), type: 'foreignkey', endpoint: 'cameras', displayField: 'camera_display', searchClassNames: ['col-6'] },
        { key: 'location_id' as keyof Video, label: t('Location'), type: 'foreignkey', endpoint: 'locations', displayField: 'location_display', searchClassNames: ['col-6'] }
    ];

    const tableName = `${LABEL}s`.toLowerCase().split(' ').join('_');
    const fieldSuggestions: (keyof Video | string)[] = [...cols.map((col) => col.field as keyof Video), 'created_at' as keyof Video, 'updated_at' as keyof Video, tableName];

    const openAdvancedQueryPanel = () => {
        setIsPanelOpen(true);
    };

    const advancedQueryBlockTemplate = () => {
        return (
            <Button label={t('Advanced Query Running')} icon="pi pi-cog pi-spin" onClick={() => handleSqlCancel()} outlined className="bg-white p-button">
                <i className="ml-2 pi pi-times" />
            </Button>
        );
    };

    useEffect(() => {
        // once the query has kicked off and `loading` goes false, clear the flag
        if (!sqlQuery && !loading) {
            setIsQueryRunning(false);
        }
    }, [sqlQuery, loading]);

    // Số bộ lọc đang áp dụng, hiện trên khối lọc khi nó thu gọn.
    const activeFilterCount = Object.values(searchKeywords as Record<string, unknown>).filter((v) => (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== null && v !== '')).length;

    const getAll = () => {
        setCurrentPage(0);
        setSearchInputs({});
        setSearchKeywords({});
    };

    const onSearch = () => {
        setCurrentPage(0);
        setSearchKeywords({ ...searchInputs });
    };

    return (
        <div className="main-layout">
            <Toast ref={toast} />

            {/* Đầu trang và khối lọc theo đúng bố cục chung của các trang danh sách
                (EntityPageTemplate): tên + số bản ghi;
                khối lọc thu gọn được. */}
            <div className="page-head">
                <div>
                    <h1 className="page-head-title">{TITLE}</h1>
                    {!loading && (
                        <div className="page-head-count">
                            {totalRecords} {t('videos')}
                        </div>
                    )}
                </div>
            </div>

            <div className={`filter-card${filtersOpen ? ' is-open' : ''}`}>
                <div
                    className="filter-card-head"
                    onClick={() => setFiltersOpen((v) => !v)}
                    role="button"
                    tabIndex={0}
                    aria-expanded={filtersOpen}
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setFiltersOpen((v) => !v);
                        }
                    }}
                >
                    <span className="filter-card-title">
                        <i className="pi pi-filter" />
                        {t('Filters')}
                        {activeFilterCount > 0 && <span className="filter-badge">{activeFilterCount}</span>}
                    </span>
                    <i className="pi pi-chevron-down text-sm filter-card-chevron" aria-hidden="true" />
                </div>
                <div className="filter-card-collapse" {...(filtersOpen ? {} : ({ inert: '' } as Record<string, string>))}>
                    <div className="filter-card-inner">
                        <div className="filter-card-body">
                            <BlockUI blocked={isQueryRunning} autoZIndex={false} baseZIndex={0} template={advancedQueryBlockTemplate}>
                                <SearchSection
                                    label={'Video'}
                                    endpoint={'videos'}
                                    searchConfig={fields}
                                    searchKeywords={searchKeywords}
                                    setSearchKeywords={setSearchKeywords}
                                    searchInputs={searchInputs}
                                    setSearchInputs={setSearchInputs}
                                    onSearch={onSearch}
                                    t={t}
                                    components={[
                                        <div className="col-12" key="video_code">
                                            <label>{t('Video Code')}</label>
                                            <AutoComplete
                                                value={searchInputs.video_code || ''}
                                                suggestions={videoCodeSuggestions}
                                                completeMethod={(e) => {
                                                    const q = e.query.toLowerCase();
                                                    setVideoCodeQuery(e.query);
                                                    const filtered = data.filter((v) => v.video_code.toLowerCase().includes(q)).map((v) => v.video_code);
                                                    setVideoCodeSuggestions(filtered);
                                                }}
                                                onChange={(e) => setSearchInputs({ ...searchInputs, video_code: e.value })}
                                                onSelect={(e) => {
                                                    const nextKeywords = { ...searchInputs, video_code: e.value };
                                                    setSearchKeywords(nextKeywords);
                                                    refetch();
                                                }}
                                                placeholder={t('Search by Video Code')}
                                                itemTemplate={(item) => (
                                                    <span
                                                        dangerouslySetInnerHTML={{
                                                            __html: formatMatchPreview(item, videoCodeQuery)
                                                        }}
                                                    />
                                                )}
                                            />
                                        </div>,
                                        <div className="col-12 md:col-6" key="people">
                                            <label>{t('People')}</label>
                                            <MultiSelect
                                                value={searchInputs.person_ids || []}
                                                options={(peopleData ?? []).map((p) => ({ label: hienTen(p.full_name, t), value: p._id }))}
                                                onChange={(e) => setSearchInputs({ ...searchInputs, person_ids: e.value as string[] })}
                                                placeholder={t('Select People')}
                                                filter
                                                display="chip"
                                                className="w-full"
                                                onKeyDown={(e) => e.key === 'Enter' && onSearch()}
                                            />
                                        </div>,
                                        <div className="col-12 md:col-6" key="behaviors">
                                            <label>{t('Behavior')}</label>
                                            <MultiSelect
                                                value={searchInputs.behavior_ids || []}
                                                options={behaviorsData?.options ?? []}
                                                optionLabel="label"
                                                optionValue="value"
                                                onChange={(e) => setSearchInputs({ ...searchInputs, behavior_ids: e.value as string[] })}
                                                placeholder={t('Choose behavior(s)')}
                                                display="chip"
                                                className="w-full"
                                                onKeyDown={(e) => e.key === 'Enter' && onSearch()}
                                            />
                                        </div>,
                                        <div className="col-12 md:col-6" key="start">
                                            <label>{t('Start Time')}</label>
                                            <Calendar
                                                value={searchInputs.start_time ? new Date(searchInputs.start_time) : null}
                                                onChange={(e) =>
                                                    setSearchInputs({
                                                        ...searchInputs,
                                                        start_time: (e.value as Date).toISOString()
                                                    })
                                                }
                                                showIcon
                                                showTime
                                                hourFormat="24"
                                                showSeconds
                                                dateFormat="dd/mm/yy"
                                                placeholder={t('Select start time')}
                                                className="w-full"
                                            />
                                        </div>,
                                        <div className="col-12 md:col-6" key="end">
                                            <label>{t('End Time')}</label>
                                            <Calendar
                                                value={searchInputs.end_time ? new Date(searchInputs.end_time) : null}
                                                onChange={(e) =>
                                                    setSearchInputs({
                                                        ...searchInputs,
                                                        end_time: (e.value as Date).toISOString()
                                                    })
                                                }
                                                showIcon
                                                showTime
                                                hourFormat="24"
                                                showSeconds
                                                dateFormat="dd/mm/yy"
                                                placeholder={t('Select end time')}
                                                className="w-full"
                                            />
                                        </div>
                                    ]}
                                />
                            </BlockUI>
                        </div>
                        <div className="filter-card-foot">
                            <SearchButtons noAdd={true} label={'Video'} openEditDialog={() => {}} getAll={getAll} onSearch={onSearch} openAdvancedQueryPanel={openAdvancedQueryPanel} t={t} />
                        </div>
                    </div>
                </div>
            </div>

            <EntityTable
                data={data}
                loading={loading}
                columns={cols}
                totalRecords={totalRecords}
                emptyMessage={t('No Data found')}
                dataKey="_id"
                sortField={sortField}
                sortOrder={sortOrder}
                onSort={(e) => {
                    setSortField(e.sortField);
                    setSortOrder(e.sortOrder);
                }}
                onPageChange={onPageChange}
                rowsPerPage={rowsPerPage}
                currentPage={currentPage}
                onEdit={openVideoDialog}
                onDelete={() => setDisplayDeleteDialog(true)}
                // Bấm vào dòng mở hộp Chi tiết sẵn có (mã, camera, giờ, các lượt xuất hiện…).
                onRowClick={openVideoDialog}
                hideTimestamps
                label={LABEL}
                customActions={{
                    mode: 'replace',
                    buttons: [
                        (rowData: Video) => <Button key="watch" icon="pi pi-video" rounded text disabled={!rowData.video_url} onClick={() => openVideoPlayerDialog(rowData)} tooltip={t('Watch')} />,
                        (rowData: Video) => <Button key="details" icon="pi pi-info-circle" rounded text onClick={() => openVideoDialog(rowData)} tooltip={t('Details')} />,
                        (rowData: Video) => (
                            <Button
                                key="delete"
                                icon="pi pi-trash"
                                rounded
                                text
                                className="p-button-danger"
                                onClick={() => {
                                    setVideoToDelete(rowData);
                                    setDisplayDeleteDialog(true);
                                }}
                                tooltip={t('Delete')}
                            />
                        )
                    ]
                }}
                t={t}
            />

            {renderVideoDialog()}
            {renderVideoPlayerDialog()}
            {renderPersonEditDialog()}
            {renderAddAppearanceDialog()}
            {renderDeleteAppearanceDialog()}
            {renderDeleteDialog()}
            <AdvancedQueryPanel
                name={tableName}
                isOpen={isPanelOpen}
                onClose={() => setIsPanelOpen(false)}
                onRun={handleSqlRun}
                onCancel={handleSqlCancel}
                fieldSuggestions={fieldSuggestions as string[]}
                result={isQueryRunning ? data : null}
                loading={loading}
                t={t}
            />
        </div>
    );
}

export default VideoManagement;
