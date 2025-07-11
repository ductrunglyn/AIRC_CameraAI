// File: frontend/app/%28main%29/video_lastest/page.tsx
'use client';
import React, { useState, useEffect, useRef } from 'react';
import { Toast } from 'primereact/toast';
import { useTranslation } from 'react-i18next';

import { EntityTable } from '@/layout/components/pages/EntityTable';
import { SearchSection, SaveDialog } from '@/layout/components/pages/FormData';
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
import { format, set } from 'date-fns';
import { Dropdown } from 'primereact/dropdown';
import { MultiSelect } from 'primereact/multiselect';
import { AutoComplete } from 'primereact/autocomplete';
import { Calendar } from 'primereact/calendar';
import { formatMatchPreview } from '@/layout/utils/highlightUtils';

// Import styles
import 'primereact/resources/themes/lara-light-indigo/theme.css';
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';
import '../../../styles/layout/layout.scss';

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
    // severity_last_update_at: Date;
}

interface Behavior {
    behavior_id: string;
    behavior_code: string;
    behavior_name: string;
    // behavior_last_update_at: Date;
    severity?: Severity;
}

interface Appearance {
    start_time: string | Date;
    end_time: string | Date;
    behaviors: Behavior[] | string[]; // Can be Behavior objects or just IDs
}

interface IDAppearance extends Appearance {
    _id: string;
    index: number;
}

interface PersonAppearance {
    _id: string;
    video_id: string;
    person_id: string;
    capture_image_ids: string[];
    updated_at: string;
    created_at: string;
    person_info: Person;
    appearances: Appearance[];
}

interface NewPersonAppearance {
    video_id: string;
    person_id: string;
    appearances: Appearance[];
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
    const { t } = useTranslation();
    const toast = useRef<any>(null);
    const [sortField, setSortField] = useState<string | undefined>(undefined);
    const [sortOrder, setSortOrder] = useState<1 | 0 | -1 | null | undefined>(undefined);
    // const [videos, setVideos] = useState<Video[]>([]);
    const [searchKeywords, setSearchKeywords] = useState<Partial<Video>>({});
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
    // const [availablePeople, setAvailablePeople] = useState<Person[]>([]);
    // const [selectedPeople, setSelectedPeople] = useState<Person[]>([]);
    // const [availableCameras, setAvailableCameras] = useState<Camera[]>([]);
    // const [selectedCamera, setSelectedCamera] = useState<Camera | null>(null);
    // const [loadingPeople, setLoadingPeople] = useState<boolean>(false);
    // const [selectedCameraID, setSelectedCameraID] = useState<string | null>(null);

    const [appearancesVideoID, setAppearancesVideoID] = useState<string>('');
    // const [personAppearances, setPersonAppearances] = useState<PersonAppearance[]>([]);
    // const [editingPersonAppearance, setEditingPersonAppearance] = useState<PersonAppearance | null>(null);
    const [editingAppearance, setEditingAppearance] = useState<IDAppearance | null>(null);

    const [editingPerson, setEditingPerson] = useState<Person | null>(null);
    const [displayPersonEditDialog, setDisplayPersonEditDialog] = useState<boolean>(false);

    // const [selectedBehaviors, setSelectedBehaviors] = useState<Behavior[]>([]);
    const [selectedBehaviorIDs, setSelectedBehaviorIDs] = useState<string[]>([]);
    // const [behaviorOptions, setBehaviorOptions] = useState<{ label: string; value: string }[]>([]);
    // const [selectedLocationID, setSelectedLocationID] = useState<string | null>(null);

    // const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
    const [displayDeleteDialog, setDisplayDeleteDialog] = useState<boolean>(false);
    const [videoToDelete, setVideoToDelete] = useState<Video | null>(null);
    const [videoCodeSuggestions, setVideoCodeSuggestions] = useState<any[]>([]);
    const [searchInputs, setSearchInputs] = useState<Partial<Video>>({});
    const [videoCodeQuery, setVideoCodeQuery] = useState<string>('');

    const [displayAddAppearanceDialog, setDisplayAddAppearanceDialog] = useState(false);
    const [newPersonAppearance, setNewPersonAppearance] = useState<NewPersonAppearance>({
        video_id: '',
        person_id: '',
        appearances: []
    });

    const [displayDeleteAppearanceDialog, setDisplayDeleteAppearanceDialog] = useState<boolean>(false);
    const [appearanceToDelete, setAppearanceToDelete] = useState<IDAppearance | null>(null);
    // const [newPersonID, setNewPersonID] = useState<string | null>(null);
    // const [newAppearances, setNewAppearances] = useState<Appearance[]>([]);

    const LABEL = `${t('Video')}`;
    const TITLE = `${t('Video Management System')}`;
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
        keywords: searchKeywords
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

    // Fetching data
    const fetchPeople = async () => {
        let peopleArray: IDPerson[] = [];
        try {
            const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/people`);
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

    // const fetchCameras = async () => {
    //     try {
    //         const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/cameras`);
    //         if (response.data.success) {
    //             const cameras = response.data.data.map((camera: any) => ({
    //                 camera_id: camera._id,
    //                 camera_code: camera.camera_code,
    //                 camera_name: camera.camera_name,
    //                 camera_display: `${camera.camera_code} - ${camera.camera_name}`,
    //                 camera_last_update_at: new Date(camera.updated_at),
    //                 location: { location_id: camera.location_id } as Location
    //             }));
    //             const enrichedCameras: Camera[] = await Promise.all(
    //                 cameras.map(async (camera: any) => {
    //                     if (!camera.location || !camera.location.location_id) {
    //                         return { ...camera }; // Return camera without enriched location
    //                     }
    //                     try {
    //                         console.log(`Fetching location for camera: ${camera.camera_name} (${camera.location.location_id})`);
    //                         const locationResponse = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/locations/${camera.location.location_id}`);
    //                         if (locationResponse.data.success) {
    //                             const locationData = locationResponse.data.data;
    //                             console.log(`Enriched location for camera: ${camera.camera_name} - ${locationData.location_name}`);
    //                             return {
    //                                 ...camera,
    //                                 location: {
    //                                     location_id: locationData._id,
    //                                     location_code: locationData.location_code,
    //                                     location_name: locationData.location_name,
    //                                     location_display: `${locationData.location_code} - ${locationData.location_name}`,
    //                                     location_last_update_at: new Date(locationData.updated_at)
    //                                 } as Location
    //                             };
    //                         }
    //                     } catch (error) {
    //                         console.error('Cannot fetch camera location:', error);
    //                     }
    //                     console.warn(`No location found for camera: ${camera.camera_name} (${camera.location.location_id})`);
    //                     return { ...camera };
    //                 })
    //             );
    //             console.log('Enriched cameras:', enrichedCameras);
    //             // setAvailableCameras(cameras);
    //             setCameraOptions(
    //                 enrichedCameras.map((camera: Camera) => ({
    //                     label: `${camera.camera_display} (${camera.location.location_display ?? 'Unknown Location'})`,
    //                     value: camera
    //                 }))
    //             );
    //             return enrichedCameras;
    //         }
    //     } catch (error) {
    //         console.error('Error fetching cameras:', error);
    //         toast.current.show({
    //             severity: 'error',
    //             summary: t('Error'),
    //             detail: t('Cannot fetch cameras'),
    //             life: 3000
    //         });
    //     }
    // };

    // const {
    //     data: camerasData,
    //     isLoading: loadingCameras,
    //     refetch: refetchCameras
    // } = useQuery({
    //     queryKey: ['cameras'],
    //     queryFn: fetchCameras,
    //     staleTime: 3 * 60 * 1000
    // });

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

    // const fetchBehaviors = async () => {
    //     try {
    //         const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/behaviors`);
    //         if (response.data.success) {
    //             const data = response.data.data;
    //             const enrichedData: Behavior[] = data.map((behavior: any) => ({
    //                 behavior_id: behavior._id,
    //                 behavior_code: behavior.behavior_code,
    //                 behavior_name: behavior.behavior_name
    //             }));
    //             setBehaviorOptions(
    //                 enrichedData.map((behavior: Behavior) => ({
    //                     label: behavior.behavior_name,
    //                     value: behavior.behavior_id
    //                 }))
    //             );
    //             return enrichedData;
    //         }
    //     } catch (error) {
    //         console.error('Error fetching behaviors:', error);
    //         showError(t('Cannot fetch behaviors'));
    //         return [];
    //     }
    // };

    // const {
    //     data: behaviorsData,
    //     isLoading: loadingBehaviors,
    //     refetch: refetchBehaviors
    // } = useQuery({
    //     queryKey: [selectedBehaviorIDs, 'behaviors'],
    //     queryFn: fetchBehaviors,
    //     staleTime: 3 * 60 * 1000
    // });

    const { data: behaviorsData, refetch: refetchBehaviors } = useForeignKeyDropdown('behaviors', 'behavior_display');

    // Dialog handlers
    const openVideoDialog = async (video: Video) => {
        setSelectedVideo(video);
        setEditedVideo({ ...video });
        // setSelectedPeople(video.person_ids?.map((id) => personMap[id]).filter(Boolean));
        // setSelectedCamera(video.camera);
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
        // setNewPersonID(null);
        // setNewAppearances([{ start_time: '', end_time: '', behaviors: [] }]);
        setNewPersonAppearance({
            video_id: selectedVideo!._id,
            person_id: '',
            appearances: [{ start_time: '', end_time: '', behaviors: [] }]
        });
        setDisplayAddAppearanceDialog(true);
    };

    const hideAddAppearanceDialog = () => {
        setDisplayAddAppearanceDialog(false);
    };

    const openPersonEditDialog = (ap: IDAppearance) => {
        setEditingAppearance(ap);
        setSelectedBehaviorIDs(ap.behaviors?.filter((b): b is Behavior => typeof b !== 'string').map((b) => b.behavior_id) || []);
        setDisplayPersonEditDialog(true);
    };

    const hidePersonEditDialog = () => {
        setDisplayPersonEditDialog(false);
        setEditingPerson(null);
        setSelectedBehaviorIDs([]);
        // setSelectedPerson(null);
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
    // Need Fixing
    const handlePersonUpdate = async () => {
        if (!editingAppearance || !selectedVideo?._id) return;

        let personAppearance: PersonAppearance | null = personAppearancesData.find((pa: PersonAppearance) => pa._id === editingAppearance._id) || null;
        if (!personAppearance) {
            return;
        }
        // const behaviors: Behavior[] = await Promise.all(
        //     selectedBehaviorIDs
        //         .map((behaviorID) => {
        //             return behaviorsData?.find((b) => b.behavior_id === behaviorID);
        //         })
        //         .filter((b) => b !== undefined)
        //         .map(async (behavior: Behavior) => {
        //             try {
        //                 const res = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/abnormal-settings?location_id=${selectedLocationID}&behavior_id=${behavior.behavior_id}`);
        //                 if (res.data.success && res.data.data?.severity_id) {
        //                     const severityId = res.data.data.severity_id;
        //                     // Directly fetch severity details
        //                     const severityRes = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/severities/${severityId}`);

        //                     if (severityRes.data.success && severityRes.data.data._id) {
        //                         const s = severityRes.data.data;
        //                         return {
        //                             ...behavior,
        //                             severity: {
        //                                 severity_id: s._id,
        //                                 severity_code: s.severity_code,
        //                                 severity_name: s.severity_name,
        //                                 level: s.level
        //                             }
        //                         };
        //                     }
        //                 }
        //             } catch (error) {
        //                 console.error('Error fetching severity:', error);
        //             }
        //             return behavior;
        //         })
        // );
        // console.log(behaviors);

        // personAppearance.appearances[editingAppearance.index] = {
        //     start_time: new Date(editingAppearance.start_time)!.toISOString(),
        //     end_time: new Date(editingAppearance.end_time)!.toISOString(),
        //     behaviors: selectedBehaviorIDs
        // };

        personAppearance.appearances = personAppearance.appearances.map((ap: Appearance, idx: number) => {
            const payload = { start_time: new Date(editingAppearance.start_time)!.toISOString(), end_time: new Date(editingAppearance.end_time)!.toISOString() };
            if (idx === editingAppearance.index) return { ...payload, behaviors: selectedBehaviorIDs };
            else {
                return {
                    ...payload,
                    behaviors: ap.behaviors.filter((b): b is Behavior => typeof b != 'string').map((b: Behavior) => b.behavior_id)
                };
            }
        });

        try {
            console.log('Updating person appearance:', personAppearance?.appearances ?? []);
            const response = await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances/${editingAppearance._id}`, {
                video_id: selectedVideo._id,
                appearances: personAppearance?.appearances ?? []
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
            appearances: newPersonAppearance.appearances?.map((ap) => ({
                start_time: new Date(ap.start_time)!.toISOString(),
                end_time: new Date(ap.end_time)!.toISOString(),
                behaviors: ap.behaviors
            }))
        };
        const existing = personAppearancesData?.find((pa: PersonAppearance) => pa.person_id === newPersonAppearance.person_id);
        try {
            if (existing) {
                await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances/${existing._id}`, {
                    video_id: selectedVideo._id,
                    appearances: [
                        ...existing.appearances.map((ap: Appearance) => {
                            return {
                                ...ap,
                                behaviors: ap.behaviors.filter((b): b is Behavior => typeof b !== 'string').map((b: Behavior) => b.behavior_id)
                            };
                        }),
                        ...(payload.appearances ?? [])
                    ]
                });
            } else {
                await axios.post(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances`, payload);
                await updatePersonIDs(); // Add the new person to the video’s person_ids
            }
            showSuccess(t('Person appearance(s) saved'));
            refetchPersonAppearances();
            hideAddAppearanceDialog();
        } catch {
            showError(t('Failed to save appearance(s)'));
        }
    };

    const handleDeleteAppearance = async (appearance: IDAppearance) => {
        if (!selectedVideo) return;

        try {
            const personAppearance = personAppearancesData?.find((pa: PersonAppearance) => pa._id === appearance._id);
            if (!personAppearance) return;

            // Remove the appearance from the person's appearances
            personAppearance.appearances.splice(appearance.index, 1);

            // If no appearances left, delete the person appearance entry
            if (personAppearance.appearances.length === 0) {
                await axios.delete(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances/${personAppearance._id}`);
                await updatePersonIDs(); // Remove the person from the video’s person_ids
            } else {
                await axios.put(`${NEXT_PUBLIC_API_BASE_URL}/person-appearances/${personAppearance._id}`, {
                    video_id: selectedVideo._id,
                    appearances: personAppearance.appearances.map((ap: Appearance) => {
                        return {
                            ...ap,
                            behaviors: ap.behaviors.filter((b): b is Behavior => typeof b !== 'string').map((b: Behavior) => b.behavior_id)
                        };
                    })
                });
            }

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
        const timesValid = new Date(editingAppearance.start_time).getTime() < new Date(editingAppearance.end_time).getTime();

        return (
            <Dialog
                header={t('Edit Appearance')}
                visible={displayPersonEditDialog}
                style={{ width: '50vw' }}
                footer={
                    <div>
                        <Button label={t('Save')} icon="pi pi-check" onClick={handlePersonUpdate} className="p-button-success mr-2" disabled={!timesValid} />
                        <Button label={t('Cancel')} icon="pi pi-times" onClick={hidePersonEditDialog} className="p-button-text" />
                    </div>
                }
                onHide={hidePersonEditDialog}
            >
                <div className="grid p-fluid">
                    <div className="col-6">
                        <label className="font-bold block mb-2">{t('Start Time')}</label>
                        <Calendar
                            value={editingAppearance.start_time ? new Date(editingAppearance.start_time) : null}
                            onChange={(e) => setEditingAppearance({ ...editingAppearance, start_time: e.value ?? '' })}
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
                    <div className="col-6">
                        <label className="font-bold block mb-2">{t('End Time')}</label>
                        <Calendar
                            value={editingAppearance.end_time ? new Date(editingAppearance.end_time) : null}
                            onChange={(e) => setEditingAppearance({ ...editingAppearance, end_time: e.value ?? '' })}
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
        const peopleOptions = peopleData?.map((p) => ({ label: p.full_name, value: p._id })) ?? [];
        const videoStart = new Date(selectedVideo.start_time);
        const videoEnd = new Date(selectedVideo.end_time);
        return (
            <Dialog
                header={t('Add Appearance')}
                visible={displayAddAppearanceDialog}
                style={{ width: '50vw' }}
                footer={
                    <div>
                        <Button
                            label={t('Save')}
                            icon="pi pi-check"
                            onClick={handleAddPersonAppearance}
                            className="p-button-success mr-2"
                            disabled={!newPersonAppearance?.person_id || newPersonAppearance.appearances?.some((a) => !a.start_time || !a.end_time)}
                        />
                        <Button label={t('Cancel')} icon="pi pi-times" onClick={hideAddAppearanceDialog} className="p-button-text" />
                    </div>
                }
                onHide={hideAddAppearanceDialog}
            >
                <div className="grid p-fluid">
                    {/* 4a) Select the person */}
                    <div className="col-12">
                        <label className="font-bold block mb-2">{t('Person')}</label>
                        <Dropdown value={newPersonAppearance.person_id} options={peopleOptions} placeholder={t('Choose a person')} onChange={(e) => setNewPersonAppearance({ ...newPersonAppearance, person_id: e.value })} className="w-full" />
                    </div>

                    {/* 4b) One sub‐form per appearance */}
                    {newPersonAppearance.appearances.map((ap, idx) => (
                        <React.Fragment key={idx}>
                            <div className="col-6">
                                <label className="font-bold block mb-2">{t('Start Time')}</label>
                                <Calendar
                                    value={ap.start_time ? new Date(ap.start_time) : null}
                                    onChange={(e) =>
                                        setNewPersonAppearance((prev) => ({
                                            ...prev,
                                            appearances: prev.appearances.map((a, i) => (i === idx ? { ...a, start_time: e.value as Date } : a))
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
                            <div className="col-6">
                                <label className="font-bold block mb-2">{t('End Time')}</label>
                                <Calendar
                                    value={ap.end_time ? new Date(ap.end_time) : null}
                                    onChange={(e) =>
                                        setNewPersonAppearance((prev) => ({
                                            ...prev,
                                            appearances: prev.appearances.map((a, i) => (i === idx ? { ...a, end_time: e.value as Date } : a))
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
                            <div className={newPersonAppearance.appearances.length > 1 ? 'col-11' : 'col-12'}>
                                <label className="font-bold block mb-2">{t('Behavior')}</label>
                                <MultiSelect
                                    value={ap.behaviors}
                                    options={behaviorsData?.options ?? []}
                                    optionLabel="label"
                                    optionValue="value"
                                    onChange={(e) =>
                                        setNewPersonAppearance((prev) => ({
                                            ...prev,
                                            appearances: prev.appearances.map((a, i) => (i === idx ? { ...a, behaviors: e.value as string[] } : a))
                                        }))
                                    }
                                    placeholder={t('Choose behavior(s)')}
                                    display="chip"
                                    className="w-full"
                                />
                            </div>
                            {newPersonAppearance.appearances.length > 1 && (
                                <div className="col-1 flex align-items-center">
                                    <Button
                                        icon="pi pi-trash"
                                        className="p-button-text p-button-danger"
                                        onClick={() =>
                                            setNewPersonAppearance((prev) => ({
                                                ...prev,
                                                appearances: prev.appearances.filter((_, i) => i !== idx)
                                            }))
                                        }
                                    />
                                </div>
                            )}
                        </React.Fragment>
                    ))}

                    {/* 4c) Add another row */}
                    <div className="col-12">
                        <Button
                            icon="pi pi-plus"
                            label={t('Add another appearance')}
                            className="p-button-text"
                            onClick={() =>
                                setNewPersonAppearance((prev) => ({
                                    ...prev,
                                    appearances: [...prev.appearances, { start_time: '', end_time: '', behaviors: [] }]
                                }))
                            }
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
                        <Button label={t('Save')} icon="pi pi-check" onClick={handleUpdate} className="p-button-success mr-2" />
                        <Button
                            label={t('Cancel')}
                            icon="pi pi-times"
                            onClick={() => {
                                setIsEditing(false);
                                setEditedVideo({ ...selectedVideo });
                                // setSelectedPeople(selectedVideo.person_ids.map((id) => personMap[id]).filter(Boolean));
                                // setSelectedCamera(selectedVideo.camera);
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

        {
            /* Need Fixing */
        }
        const flatAppearances = personAppearancesData?.flatMap((pa: PersonAppearance) =>
            pa.appearances.map((ap: Appearance, idx: number) => ({
                ...pa,
                index: idx,
                start_time: ap.start_time,
                end_time: ap.end_time,
                behaviors: ap.behaviors
            }))
        );

        const getSeverityTag = (severityLvl: number) => (severityLvl === 0 ? 'success' : severityLvl === 1 ? 'info' : severityLvl === 2 ? null : severityLvl === 3 ? 'warning' : 'danger');

        const behaviorTemplate = (rowData: any) => {
            if (!rowData.behaviors?.length) {
                return <span>--</span>;
            }
            return rowData.behaviors.map((b: Behavior, i: number) => {
                const severityLvl = b.severity?.level || 0;
                return <Tag key={i} value={b.behavior_name} className="mr-1" severity={getSeverityTag(severityLvl)} />;
            });
        };

        const severityTagTemplate = (rowData: any) => {
            if (!rowData.behaviors?.length) return <span>--</span>;
            const severityLvl = Math.max(rowData.behaviors?.map((b: Behavior) => b.severity?.level).filter((lvl: number): lvl is number => typeof lvl === 'number' && lvl > 0) ?? []) || 0;
            return <Tag value={severityLvl} className="mr-1" severity={getSeverityTag(severityLvl)} />;
        };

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

                                <div className="col-6">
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
                                    {/* <div className="field">
                                        <label className="font-bold">{t('Update Camera At:')}</label>
                                        <div>{formatDateTime(selectedVideo.camera.camera_last_update_at)}</div>
                                    </div> */}
                                </div>

                                <div className="col-12">
                                    <h4>{t('Appearances List')}</h4>
                                    <DataTable value={flatAppearances} stripedRows showGridlines size="small" emptyMessage={t('No Appearances Found in Video')} scrollable scrollHeight="400px">
                                        <Column field="person_info.person_code" header={t('Person Code')} sortable style={{ minWidth: '5rem' }} />
                                        <Column field="person_info.full_name" header={t('Full Name')} sortable style={{ minWidth: '5rem' }} />
                                        <Column field="person_info.position_display" header={t('Position')} sortable style={{ minWidth: '10rem' }} />
                                        <Column field="start_time" header={t('Start Time')} body={(rowData) => formatDateTime(rowData.start_time)} sortable style={{ minWidth: '8rem' }} />
                                        <Column
                                            header={t('Appearance Duration')}
                                            style={{ minWidth: '5rem' }}
                                            body={(rowData) => {
                                                try {
                                                    const start = new Date(rowData.start_time).getTime();
                                                    const end = new Date(rowData.end_time).getTime();
                                                    const seconds = Math.floor((end - start) / 1000);
                                                    return <span>{seconds} sec(s)</span>;
                                                } catch {
                                                    return <span>--</span>;
                                                }
                                            }}
                                        />
                                        <Column
                                            header={t('Status')}
                                            body={(rowData) => <Tag value={rowData.full_name === 'Unknown' ? 'Undetermined' : 'Identified'} severity={rowData.full_name === 'Unknown' ? 'warning' : 'success'} />}
                                            style={{ minWidth: '5rem' }}
                                        />
                                        <Column header={<HeaderWithLegend labelKey={t('Behavior')} legendText={t('Severity Level: 0=Green, 1=Cyan, 2=Blue, 3=Orange, 4+=Red')} />} body={behaviorTemplate} style={{ minWidth: '10rem' }} />
                                        <Column header={t('Highest Severity Level')} body={severityTagTemplate} style={{ maxWidth: '5rem', justifyContent: 'center', textAlign: 'center' }} />
                                        <Column
                                            header={t('Actions')}
                                            headerClassName="center-datatable-header"
                                            body={(rowData) => (
                                                <div className="flex justify-content-center">
                                                    <Button
                                                        icon="pi pi-pencil"
                                                        onClick={() =>
                                                            openPersonEditDialog(
                                                                {
                                                                    _id: rowData._id,
                                                                    index: rowData.index,
                                                                    start_time: rowData.start_time,
                                                                    end_time: rowData.end_time,
                                                                    behaviors: rowData.behaviors || []
                                                                } as IDAppearance
                                                                // selectedVideo?.camera.location.location_id || ''
                                                            )
                                                        }
                                                        disabled={!isEditing}
                                                        text
                                                        rounded
                                                    />
                                                    <Button
                                                        icon="pi pi-trash"
                                                        className="p-button-danger"
                                                        onClick={() => {
                                                            setAppearanceToDelete({
                                                                _id: rowData._id,
                                                                index: rowData.index,
                                                                start_time: rowData.start_time,
                                                                end_time: rowData.end_time,
                                                                behaviors: rowData.behaviors || []
                                                            });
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
        { field: 'video_code', header: t('Video Code'), style: { minWidth: '5rem' } },
        { field: 'camera.camera_display', header: 'Camera', style: { minWidth: '10rem' } },
        { field: 'camera.location.location_display', header: 'Location', style: { minWidth: '10rem' } },
        { field: 'start_time', header: 'Start Time', sortable: true, style: { minWidth: '8rem' }, body: (rowData: Video) => format(new Date(rowData.start_time), 'dd/MM/yyyy HH:mm:ss') },
        { header: 'Duration', sortable: true, style: { minWidth: '5rem' }, body: durationTemplate },
        { header: 'Appearances', style: { minWidth: '10rem' }, body: peopleTemplate },
        { header: 'Status', style: { minWidth: '5rem' }, body: statusTemplate }
    ];

    const fields = [
        { key: 'camera_id' as keyof Video, label: t('Camera'), type: 'foreignkey', endpoint: 'cameras', displayField: 'camera_display', searchClassNames: ['col-6'] },
        { key: 'location_id' as keyof Video, label: t('Location'), type: 'foreignkey', endpoint: 'locations', displayField: 'location_display', searchClassNames: ['col-6'] }
    ];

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

            <h1 className="text-3xl font-bold mb-4">{TITLE}</h1>
            <SearchSection
                noAdd={true}
                label={'Video'}
                endpoint={'videos'}
                openEditDialog={() => {}}
                searchConfig={fields}
                searchKeywords={searchInputs}
                setSearchKeywords={setSearchInputs}
                onSearch={onSearch}
                getAll={getAll}
                t={t}
                components={[
                    <div className="col-6" key="video_code">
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
                    <div className="col-6" key="people">
                        <label>{t('People')}</label>
                        <MultiSelect
                            value={searchInputs.person_ids || []}
                            options={(peopleData ?? []).map((p) => ({ label: p.full_name, value: p._id }))}
                            onChange={(e) => setSearchInputs({ ...searchInputs, person_ids: e.value as string[] })}
                            placeholder={t('Select People')}
                            filter
                            display="chip"
                            className="w-full"
                            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
                        />
                    </div>,
                    // ----- precise Start Time -----
                    <div className="col-6" key="start">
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

                    // ----- precise End Time -----
                    <div className="col-6" key="end">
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
                label={LABEL}
                actionBody={actionTemplate}
                t={t}
            />

            {renderVideoDialog()}
            {renderVideoPlayerDialog()}
            {renderPersonEditDialog()}
            {renderAddAppearanceDialog()}
            {renderDeleteAppearanceDialog()}
            {renderDeleteDialog()}
        </div>
    );
}

export default VideoManagement;
