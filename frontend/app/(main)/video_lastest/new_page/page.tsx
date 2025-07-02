// File: frontend/app/%28main%29/video_lastest/page.tsx
'use client';
import React, { useState, useEffect, useRef } from 'react';
import { Toast } from 'primereact/toast';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';

import { EntityTable } from '@/layout/components/pages/EntityTable';
import { SearchSection, SaveDialog } from '@/layout/components/pages/FormData';
import { DelDialog } from '@/layout/components/pages/DelDialog';
import { useCrud } from '@/layout/hooks/useCrud';
import { fetchForeignKeyDropdown } from '@/layout/hooks/useForeignKeyDropdown';

import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { Card } from 'primereact/card';
import { Paginator } from 'primereact/paginator';
import { Tag } from 'primereact/tag';
import axios from 'axios';
import { format, set } from 'date-fns';
import { Dropdown } from 'primereact/dropdown';
import { MultiSelect } from 'primereact/multiselect';
import { AutoComplete } from 'primereact/autocomplete';

// Import styles
import 'primereact/resources/themes/lara-light-indigo/theme.css';
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';
import '../../../../styles/layout/layout.scss';
import { ref } from 'process';

// Define labels for behaviors
const LABELS_ACTION = {
    0: 'JUMPING',
    1: 'JUMPING_JACKS',
    2: 'BOXING',
    3: 'WAVING_2HANDS',
    4: 'WAVING_1HAND',
    5: 'CLAPPING_HANDS'
};

interface Person {
    _id: string;
    person_code: string;
    full_name: string;
    position: string;
    latest_image_version: number;
}

interface PersonAppearance {
    _id: string;
    video_id: string;
    person_id: string;
    capture_image_ids: string[];
    updated_at: string;
    created_at: string;
    person_info: Person;
    appearances: {
        start_time: string;
        end_time: string;
        behaviors: string[];
    }[];
}

interface Location {
    location_id: string;
    location_code: string;
    location_name: string;
    location_last_update_at: string;
    location_display: string;
}

interface Camera {
    camera_id: string;
    camera_code: string;
    camera_name: string;
    camera_last_update_at: string;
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

interface ApiResponse {
    page: number;
    limit: number;
    total: number;
    pages: number;
    data: Video[];
    success: boolean;
}

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

const VideoManagement = () => {
    const { t } = useTranslation();
    const [videos, setVideos] = useState<Video[]>([]);
    const [searchKeywords, setSearchKeywords] = useState<Partial<Video>>({});
    const [personMap, setPersonMap] = useState<Record<string, Person>>({});
    // const [loading, setLoading] = useState<boolean>(true);
    // const [totalRecords, setTotalRecords] = useState<number>(0);
    const [currentPage, setCurrentPage] = useState<number>(0);
    const [rowsPerPage, setRowsPerPage] = useState<number>(10);
    const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
    const [displayVideoDialog, setDisplayVideoDialog] = useState<boolean>(false);
    const [displayVideoPlayerDialog, setDisplayVideoPlayerDialog] = useState<boolean>(false);
    const toast = useRef<any>(null);
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [editedVideo, setEditedVideo] = useState<Video | null>(null);
    const [availablePeople, setAvailablePeople] = useState<Person[]>([]);
    const [selectedPeople, setSelectedPeople] = useState<Person[]>([]);
    const [availableCameras, setAvailableCameras] = useState<Camera[]>([]);
    const [selectedCamera, setSelectedCamera] = useState<Camera | null>(null);
    const [loadingPeople, setLoadingPeople] = useState<boolean>(false);
    const [personAppearances, setPersonAppearances] = useState<PersonAppearance[]>([]);
    const [editingAppearance, setEditingAppearance] = useState<PersonAppearance | null>(null);
    const [editingPerson, setEditingPerson] = useState<Person | null>(null);
    const [displayPersonEditDialog, setDisplayPersonEditDialog] = useState<boolean>(false);
    const [selectedBehaviors, setSelectedBehaviors] = useState<string[]>([]);
    const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
    const [displayDeleteDialog, setDisplayDeleteDialog] = useState<boolean>(false);
    const [videoToDelete, setVideoToDelete] = useState<Video | null>(null);
    const [videoCodeSuggestions, setVideoCodeSuggestions] = useState<string[]>([]);

    const LABEL = `${t('Video')}`;
    const TITLE = `${t('Video Management System')}`;
    const ENDPOINT = 'videos';
    const DELETE_IDENTIFIER = 'video_code';
    // const foreignKeys = [
    //     {
    //         key: 'person_ids',
    //         endpoint: 'people',
    //         displayField: 'person_display'
    //     }
    // ];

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
        page: currentPage,
        limit: rowsPerPage,
        keywords: searchKeywords
    };
    const { data, loading, totalRecords, refetch, saveData, deleteData, saving, deleting } = useCrud<Video>(crudOptions);

    // Prepare behaviors for dropdown
    const behaviorOptions = Object.values(LABELS_ACTION).map((label) => ({
        label: label,
        value: label
    }));

    useEffect(() => {
        refetch();
    }, [currentPage, rowsPerPage]);

    useEffect(() => {
        fetchPeople();
    }, []);

    // const fetchVideos = async (page: number, limit: number, keywords?: Partial<Video>) => {
    //     try {
    //         setLoading(true);
    //         let url = `${NEXT_PUBLIC_API_BASE_URL}/videos?page=${page}&limit=${limit}`;
    //         if (keywords) {
    //             Object.entries(keywords).forEach(([key, value]) => {
    //                 if (value !== undefined && value !== '') {
    //                     url += `&${encodeURIComponent(key)}=${encodeURIComponent(value as string)}`;
    //                 }
    //             });
    //         }
    //         const response = await axios.get<ApiResponse>(url);

    //         if (response.data.success) {
    //             setVideos(response.data.data);
    //             setTotalRecords(response.data.total);
    //         } else {
    //             throw new Error('Cannot fetch videos');
    //         }
    //     } catch (error) {
    //         toast.current.show({
    //             severity: 'error',
    //             summary: t('Error'),
    //             detail: t('Cannot fetch videos'),
    //             life: 3000
    //         });
    //         console.error('Error while fetching videos:', error);
    //     } finally {
    //         setLoading(false);
    //     }
    // };

    const onPageChange = (event: { page: number; rows: number }) => {
        setCurrentPage(event.page);
        setRowsPerPage(event.rows);
    };

    const formatDateTime = (dateTimeStr: string) => {
        try {
            return format(new Date(dateTimeStr), 'dd/MM/yyyy HH:mm:ss');
        } catch (error) {
            return 'Invalid Datetime format';
        }
    };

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
        const seconds = Math.floor(durationMs / 1000);

        return <span>{seconds} sec(s)</span>;
    };

    const statusTemplate = (rowData: Video) => {
        if (rowData.video_url) {
            return <Tag severity="success" value={t('Available')} />;
        } else {
            return <Tag severity="danger" value={t('Unavailable')} />;
        }
    };

    const peopleTemplate = (rowData: Video) => {
        if (!rowData.person_ids || rowData.person_ids.length === 0) {
            return <span>{t('No people found')}</span>;
        }

        const actualPeople = rowData.person_ids.map((id) => personMap[id]).filter(Boolean);

        return (
            <div>
                {actualPeople.slice(0, 2).map((person, index) => (
                    <Tag key={index} severity={person.full_name === 'Unknown' ? 'warning' : 'info'} value={person.full_name} className="mr-1" />
                ))}
                {actualPeople.length > 2 && <Tag severity="info" value={`+${actualPeople.length - 2}`} />}
            </div>
        );
    };

    const actionTemplate = (rowData: Video) => {
        return (
            <div className="flex justify-content-center">
                <Button icon="pi pi-video" rounded text disabled={!rowData.video_url} onClick={() => openVideoPlayerDialog(rowData)} tooltip={t('Watch')} />
                <Button icon="pi pi-info-circle" rounded text onClick={() => openVideoDialog(rowData)} tooltip={t('Details')} />
                <Button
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
            </div>
        );
    };

    const fetchPeople = async () => {
        try {
            setLoadingPeople(true);
            const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/people`);
            if (response.data.success) {
                const peopleArray: Person[] = response.data.data;
                setAvailablePeople(peopleArray);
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
        } finally {
            setLoadingPeople(false);
        }
    };

    const fetchCameras = async () => {
        try {
            const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/cameras`);
            if (response.data.success) {
                const cameras = response.data.data.map((camera: any) => ({
                    ...camera,
                    camera_id: camera.camera_code
                }));
                setAvailableCameras(cameras);
            }
        } catch (error) {
            console.error('Error fetching cameras:', error);
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Cannot fetch cameras'),
                life: 3000
            });
        }
    };

    const openVideoDialog = async (video: Video) => {
        setSelectedVideo(video);
        setEditedVideo({ ...video });
        setSelectedPeople(video.person_ids?.map((id) => personMap[id]).filter(Boolean));
        setSelectedCamera(video.camera);
        setIsEditing(false);
        fetchPeople();
        fetchCameras();

        try {
            const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances?video_id=${video._id}`);
            if (response.data.success) {
                setPersonAppearances(response.data.data);
            }
        } catch (err) {
            console.error('Failed to fetch appearances:', err);
        }

        setDisplayVideoDialog(true);
    };

    const hideVideoDialog = () => {
        setSelectedVideo(null);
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

    const handleUpdate = async () => {
        if (!editedVideo) return;

        try {
            const updatePayload = {
                camera: {
                    camera_id: selectedCamera?.camera_id
                },
                person_ids: personAppearances.map((pa) => pa.person_id),
                video_url: editedVideo.video_url
            };

            const response = await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/videos/${editedVideo._id}`, updatePayload);

            if (response.data.success) {
                for (const pa of personAppearances) {
                    await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances/${pa._id}`, {
                        appearances: pa.appearances
                    });
                }

                toast.current.show({
                    severity: 'success',
                    summary: t('Success'),
                    detail: t('Video updated successfully'),
                    life: 3000
                });
                setIsEditing(false);
                refetch();
            }
        } catch (error) {
            console.error('Error updating video:', error);
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Failed to update video'),
                life: 3000
            });
        }
    };

    const openPersonEditDialog = (appearance: PersonAppearance) => {
        setEditingAppearance(appearance);
        setSelectedBehaviors(appearance.appearances[0].behaviors ?? []);
        setDisplayPersonEditDialog(true);
    };

    const hidePersonEditDialog = () => {
        setDisplayPersonEditDialog(false);
        setEditingPerson(null);
        setSelectedBehaviors([]);
        setSelectedPerson(null);
    };

    const handlePersonUpdate = () => {
        if (!editingAppearance) return;

        const updated = personAppearances.map((appearance) =>
            appearance._id === editingAppearance._id
                ? {
                      ...appearance,
                      appearances: [
                          {
                              ...appearance.appearances?.[0],
                              behaviors: selectedBehaviors
                          }
                      ]
                  }
                : appearance
        );

        setPersonAppearances(updated);
        hidePersonEditDialog();
    };

    const renderPersonEditDialog = () => {
        if (!editingAppearance) return null;

        const behaviors = editingAppearance.appearances[0].behaviors || [];

        return (
            <Dialog
                header={t('Edit Appearance')}
                visible={displayPersonEditDialog}
                style={{ width: '50vw' }}
                footer={
                    <div>
                        <Button label={t('Save')} icon="pi pi-check" onClick={handlePersonUpdate} className="p-button-success mr-2" />
                        <Button label={t('Cancel')} icon="pi pi-times" onClick={hidePersonEditDialog} className="p-button-text" />
                    </div>
                }
                onHide={hidePersonEditDialog}
            >
                <div className="grid p-fluid">
                    <div className="col-12">
                        <label className="font-bold block mb-2">{t('Behavior')}</label>
                        <MultiSelect value={selectedBehaviors} options={behaviorOptions} onChange={(e) => setSelectedBehaviors(e.value)} placeholder={t('Choose behavior(s)')} display="chip" className="w-full" />
                    </div>
                </div>
            </Dialog>
        );
    };

    const renderVideoDialog = () => {
        if (!selectedVideo || !editedVideo) return null;

        const videoFooter = (
            <div>
                {isEditing ? (
                    <>
                        <Button label={t('Save')} icon="pi pi-check" onClick={handleUpdate} className="p-button-success mr-2" />
                        <Button
                            label={t('Cancel')}
                            icon="pi pi-times"
                            onClick={() => {
                                setIsEditing(false);
                                setEditedVideo({ ...selectedVideo });
                                setSelectedPeople(selectedVideo.person_ids.map((id) => personMap[id]).filter(Boolean));
                                setSelectedCamera(selectedVideo.camera);
                            }}
                            className="p-button-text"
                        />
                    </>
                ) : (
                    <>
                        <Button label={t('Edit')} icon="pi pi-pencil" onClick={() => setIsEditing(true)} className="p-button-primary mr-2" />
                        <Button label={t('Close')} icon="pi pi-times" onClick={hideVideoDialog} className="p-button-text" />
                    </>
                )}
            </div>
        );

        return (
            <Dialog header={`Video details from ${selectedVideo.camera.camera_name} - ${selectedVideo.camera.location.location_name}`} visible={displayVideoDialog} style={{ width: '70vw' }} footer={videoFooter} onHide={hideVideoDialog} maximizable>
                <div className="grid">
                    <div className="col-12 mt-3">
                        <Card title={t('Video Information')}>
                            <div className="grid">
                                <div className="col-6">
                                    <h4>{t('Basic Information')}</h4>
                                    <div className="field">
                                        <label className="font-bold">{t('Video ID')}:</label>
                                        <div>{selectedVideo._id}</div>
                                    </div>
                                    <div className="field">
                                        <label className="font-bold">{t('Camera')}:</label>
                                        {isEditing ? (
                                            <Dropdown value={selectedCamera} options={availableCameras} onChange={(e) => setSelectedCamera(e.value)} optionLabel="camera_id" placeholder={t('Choose a camera')} className="w-full" />
                                        ) : (
                                            <div>
                                                {selectedVideo.camera.camera_id} ({selectedVideo.camera.location.location_display})
                                            </div>
                                        )}
                                    </div>
                                    <div className="field">
                                        <label className="font-bold">{t('Start Time')}:</label>
                                        <div>{formatDateTime(selectedVideo.start_time)}</div>
                                    </div>
                                    <div className="field">
                                        <label className="font-bold">{t('End Time')}:</label>
                                        <div>{formatDateTime(selectedVideo.end_time)}</div>
                                    </div>
                                </div>

                                <div className="col-6">
                                    <h4>{t('Other Information')}</h4>
                                    <div className="field">
                                        <label className="font-bold">{t('Status')}:</label>
                                        <div>{selectedVideo.video_url ? <Tag severity="success" value={t('Available')} /> : <Tag severity="danger" value={t('Unavailable')} />}</div>
                                    </div>
                                    <div className="field">
                                        <label className="font-bold">{t('Duration')}:</label>
                                        <div>
                                            {selectedVideo.start_time && selectedVideo.end_time && selectedVideo.start_time !== selectedVideo.end_time
                                                ? `${Math.floor((new Date(selectedVideo.end_time).getTime() - new Date(selectedVideo.start_time).getTime()) / 1000)} sec(s)`
                                                : 'N/A'}
                                        </div>
                                    </div>
                                    {/* <div className="field">
                                        <label className="font-bold">{t('Update Camera At:')}</label>
                                        <div>{formatDateTime(selectedVideo.camera.camera_last_update_at)}</div>
                                    </div> */}
                                </div>

                                <div className="col-12">
                                    <h4>{t('Appearances List')}</h4>
                                    {isEditing ? (
                                        <div className="mb-3">
                                            <MultiSelect value={selectedPeople} options={availablePeople} onChange={(e) => setSelectedPeople(e.value)} optionLabel="full_name" placeholder={t('Choose people')} filter className="w-full" />
                                        </div>
                                    ) : null}
                                    <DataTable value={personAppearances} stripedRows showGridlines size="small" emptyMessage={t('No Appearances Found in Video')} scrollable scrollHeight="400px">
                                        <Column field="person_info.full_name" header={t('Full Name')} sortable />
                                        <Column field="person_info.position" header={t('Position')} sortable />
                                        <Column
                                            header={t('Appearance Duration')}
                                            body={(rowData: PersonAppearance) => {
                                                try {
                                                    const start = new Date(rowData.appearances[0].start_time).getTime();
                                                    const end = new Date(rowData.appearances[0].end_time).getTime();
                                                    const seconds = Math.floor((end - start) / 1000);
                                                    return <span>{seconds} sec(s)</span>;
                                                } catch {
                                                    return <span>--</span>;
                                                }
                                            }}
                                        />
                                        <Column
                                            header={t('Status')}
                                            body={(rowData: PersonAppearance) => (
                                                <Tag value={rowData.person_info?.full_name === 'Unknown' ? 'Undetermined' : 'Identified'} severity={rowData.person_info?.full_name === 'Unknown' ? 'warning' : 'success'} />
                                            )}
                                        />
                                        <Column
                                            header={t('Behavior')}
                                            body={(rowData: PersonAppearance) => (rowData.appearances[0].behaviors?.length ? rowData.appearances[0].behaviors?.map((b, i) => <Tag key={i} value={b} className="mr-1" />) : <span>--</span>)}
                                        />
                                        <Column header={t('Actions')} body={(rowData: PersonAppearance) => <Button icon="pi pi-pencil" onClick={() => openPersonEditDialog(rowData)} disabled={!isEditing} text rounded />} />
                                    </DataTable>
                                </div>
                            </div>
                        </Card>
                    </div>
                </div>
            </Dialog>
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
        if (!videoToDelete) return;

        try {
            const response = await axios.delete(`${NEXT_PUBLIC_API_BASE_URL}/videos/${videoToDelete._id}`);

            if (response.data.success) {
                toast.current.show({
                    severity: 'success',
                    summary: t('Success'),
                    detail: t('Video deleted successfully'),
                    life: 3000
                });
                refetch();
            } else {
                throw new Error('Cannot delete video');
            }
        } catch (error) {
            console.error('Error deleting video:', error);
            toast.current.show({
                severity: 'error',
                summary: t('Error'),
                detail: t('Cannot delete video'),
                life: 3000
            });
        } finally {
            setDisplayDeleteDialog(false);
            setVideoToDelete(null);
        }
    };

    const renderDeleteDialog = () => {
        return (
            <Dialog
                header={t('Confirm Delete Video')}
                visible={displayDeleteDialog}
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

    // const onSearch = () => {
    //     setCurrentPage(0);
    //     fetchData(1, rowsPerPage, searchKeywords);
    // };

    // const getAll = () => {
    //     setCurrentPage(0);
    //     fetchData(1, rowsPerPage, {});
    //     setSearchKeywords({});
    // };

    const cols = [
        { field: 'video_code', header: t('Video Code'), style: { minWidth: '5rem' } },
        { field: 'camera.location.location_display', header: 'Location', style: { minWidth: '10rem' } },
        { field: 'camera.camera_display', header: 'Camera', style: { minWidth: '10rem' } },
        { field: 'start_time', header: 'Start Time', sortable: true, style: { minWidth: '10rem' }, body: (rowData: Video) => format(new Date(rowData.start_time), 'dd/MM/yyyy HH:mm:ss') },
        // { field: 'end_time', header: 'End Time', sortable: true, style: { minWidth: '10rem' }, body: (rowData: Video) => format(new Date(rowData.end_time), 'dd/MM/yyyy HH:mm:ss') },
        { header: 'Duration', sortable: true, style: { minWidth: '10rem' }, body: durationTemplate },
        { header: 'Appearances', style: { minWidth: '10rem' }, body: peopleTemplate },
        { header: 'Status', style: { minWidth: '10rem' }, body: statusTemplate }
    ];

    const fields = [
        { key: 'camera.camera_display', label: t('Camera'), type: 'text' },
        { key: 'camera.location.location_display', label: t('Location'), type: 'text' }
        // { key: 'start_time', label: t('Start Time'), type: 'text' },
        // { key: 'end_time', label: t('End Time'), type : 'text' },
        // { key: 'duration', label: t('Duration') },
        // { key: 'people', label: t('People') },
        // { key: 'status', label: t('Status') },
    ];

    return (
        <div className="main-layout">
            <Toast ref={toast} />

            <h1 className="text-3xl font-bold mb-4">{t('Video Management System')}</h1>
            {/* <SearchSection label={'Video'} endpoint={'videos'} searchConfig={fields} searchKeywords={searchKeywords} setSearchKeywords={setSearchKeywords} onSearch={onSearch} no_add={true} getAll={getAll} t={t} /> */}
            <div className="card mb-3">
                <div className="grid p-fluid">
                    <div className="col-4">
                        <label>{t('Video Code')}</label>
                        <AutoComplete
                            value={searchKeywords.video_code || ''}
                            suggestions={videoCodeSuggestions}
                            completeMethod={(e) => {
                                const q = e.query.toLowerCase();
                                const filtered = videos.filter((v) => v.video_code.toLowerCase().includes(q)).map((v) => v.video_code);
                                setVideoCodeSuggestions(filtered);
                            }}
                            onChange={(e) => setSearchKeywords({ ...searchKeywords, video_code: e.value })}
                            onSelect={(e) => {
                                const nextKeywords = { ...searchKeywords, video_code: e.value };
                                setSearchKeywords(nextKeywords);
                                refetch();
                            }}
                            placeholder={t('Search by Video Code')}
                        />
                    </div>
                    <div className="col-4 flex justify-content-end items-end gap-2 mt-4 ml-auto">
                        <Button
                            label={t('Clear Filters')}
                            className="p-button-secondary mr-2 px-4 py-1"
                            icon="pi pi-filter-slash"
                            onClick={() => {
                                setSearchKeywords({});
                                refetch();
                                // fetchVideos(1, rowsPerPage, {});
                            }}
                        />
                        <Button label={t('Search')} className="p-button-success mr-2 px-4 py-1" icon="pi pi-search" onClick={() => refetch()} />
                    </div>
                </div>
            </div>

            <div className="card">
                <DataTable value={data} loading={loading} responsiveLayout="scroll" emptyMessage={t('No videos found')} className="p-datatable-sm" showGridlines stripedRows>
                    {/* <Column field="_id" header={t('ID')} /> */}
                    <Column field="video_code" header={t('Code')} />
                    <Column field="camera.camera_display" header={t('Camera')} style={{ minWidth: '7rem' }} />
                    {/* <Column field="video_url" header={t('URL')} /> */}
                    <Column field="camera.location.location_display" header={t('Location')} style={{ minWidth: '10rem' }} />
                    <Column field="start_time" header={t('Start Time')} body={(rowData) => formatDateTime(rowData.start_time)} style={{ width: '12rem' }} />
                    {/* <Column field="end_time" header={t('End Time')} body={(rowData) => formatDateTime(rowData.end_time)} /> */}
                    <Column header={t('Duration')} body={durationTemplate} style={{ width: '120px' }} />
                    <Column header={t('Appearances')} body={peopleTemplate} style={{ minWidth: '200px' }} />
                    <Column header={t('Status')} body={statusTemplate} style={{ width: '120px', textAlign: 'center' }} />
                    <Column field="created_at" header={t('Created At')} style={{ width: '12rem' }} body={(rowData: Video) => formatDateTime((rowData as any).created_at)} />
                    <Column field="updated_at" header={t('Updated At')} style={{ width: '12rem' }} body={(rowData: Video) => formatDateTime((rowData as any).updated_at)} />
                    <Column header={t('Actions')} body={actionTemplate} style={{ width: '150px', textAlign: 'center' }} />
                </DataTable>

                <Paginator
                    first={currentPage * rowsPerPage}
                    rows={rowsPerPage}
                    totalRecords={totalRecords}
                    rowsPerPageOptions={[5, 10, 20, 50]}
                    onPageChange={onPageChange}
                    className="mt-3"
                    template="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown CurrentPageReport"
                    currentPageReportTemplate="{first} - {last} của {totalRecords} video"
                />
            </div>

            {renderVideoDialog()}
            {renderVideoPlayerDialog()}
            {renderPersonEditDialog()}
            {renderDeleteDialog()}
        </div>
    );
};

export default VideoManagement;
