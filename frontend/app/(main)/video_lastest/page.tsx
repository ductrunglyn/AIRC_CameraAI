"use client";
import React, { useState, useEffect, useRef } from 'react';
import { DataTable } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { Card } from 'primereact/card';
import { Paginator } from 'primereact/paginator';
import { Tag } from 'primereact/tag';
import { ProgressSpinner } from 'primereact/progressspinner';
import { Toast } from 'primereact/toast';
import axios from 'axios';
import { format } from 'date-fns';
import { InputText } from 'primereact/inputtext';
import { Dropdown } from 'primereact/dropdown';
import { MultiSelect } from 'primereact/multiselect';

// Import styles
import 'primereact/resources/themes/lara-light-indigo/theme.css';
import 'primereact/resources/primereact.min.css';
import 'primeicons/primeicons.css';
import 'primeflex/primeflex.css';

const NEXT_PUBLIC_API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

// Define labels for behaviors
const LABELS_ACTION = {
    0: "JUMPING",
    1: "JUMPING_JACKS",
    2: "BOXING",
    3: "WAVING_2HANDS",
    4: "WAVING_1HAND",
    5: "CLAPPING_HANDS",
};

interface Person {
    person_id: string;
    full_name: string;
    position: string;
    lastest_image_version: number;
    updated_at: string;
    behavior: string[] | null;
    timestamps: string[] | null;
}

interface Camera {
    camera_id: string;
    location: string;
    updated_at: string;
}

interface VideoData {
    _id: string;
    camera: Camera;
    start_time: string;
    end_time: string;
    video_url: string | null;
    person_list: Person[];
}

interface ApiResponse {
    page: number;
    limit: number;
    total: number;
    pages: number;
    data: VideoData[];
    success: boolean;
}


const QuanLyVideo = () => {
    const [videos, setVideos] = useState<VideoData[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [totalRecords, setTotalRecords] = useState<number>(0);
    const [currentPage, setCurrentPage] = useState<number>(0);
    const [rowsPerPage, setRowsPerPage] = useState<number>(10);
    const [selectedVideo, setSelectedVideo] = useState<VideoData | null>(null);
    const [displayVideoDialog, setDisplayVideoDialog] = useState<boolean>(false);
    const [displayVideoPlayerDialog, setDisplayVideoPlayerDialog] = useState<boolean>(false);
    const toast = useRef<any>(null);
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [editedVideo, setEditedVideo] = useState<VideoData | null>(null);
    const [availablePersons, setAvailablePersons] = useState<Person[]>([]);
    const [selectedPersons, setSelectedPersons] = useState<Person[]>([]);
    const [availableCameras, setAvailableCameras] = useState<Camera[]>([]);
    const [selectedCamera, setSelectedCamera] = useState<Camera | null>(null);
    const [loadingPersons, setLoadingPersons] = useState<boolean>(false);
    const [editingPerson, setEditingPerson] = useState<Person | null>(null);
    const [displayPersonEditDialog, setDisplayPersonEditDialog] = useState<boolean>(false);
    const [selectedBehaviors, setSelectedBehaviors] = useState<string[]>([]);
    const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
    const [displayDeleteDialog, setDisplayDeleteDialog] = useState<boolean>(false);
    const [videoToDelete, setVideoToDelete] = useState<VideoData | null>(null);

    // Prepare behaviors for dropdown
    const behaviorOptions = Object.values(LABELS_ACTION).map(label => ({
        label: label,
        value: label
    }));

    useEffect(() => {
        fetchVideos(currentPage + 1, rowsPerPage);
    }, [currentPage, rowsPerPage]);

    const fetchVideos = async (page: number, limit: number) => {
        try {
            setLoading(true);
            const response = await axios.get<ApiResponse>(`${NEXT_PUBLIC_API_BASE_URL}/videos?page=${page}&limit=${limit}`);

            if (response.data.success) {
                setVideos(response.data.data);
                setTotalRecords(response.data.total);
            } else {
                throw new Error('Không thể tải dữ liệu video');
            }
        } catch (error) {
            toast.current.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Không thể tải danh sách video',
                life: 3000
            });
            console.error('Lỗi khi tải video:', error);
        } finally {
            setLoading(false);
        }
    };

    const onPageChange = (event: { page: number; rows: number }) => {
        setCurrentPage(event.page);
        setRowsPerPage(event.rows);
    };

    const formatDateTime = (dateTimeStr: string) => {
        try {
            return format(new Date(dateTimeStr), 'dd/MM/yyyy HH:mm:ss');
        } catch (error) {
            return 'Ngày không hợp lệ';
        }
    };

    const durationTemplate = (rowData: VideoData) => {
        if (!rowData.start_time || !rowData.end_time || rowData.start_time === rowData.end_time) {
            return <span>N/A</span>;
        }

        const start = new Date(rowData.start_time);
        const end = new Date(rowData.end_time);
        const durationMs = end.getTime() - start.getTime();
        const seconds = Math.floor(durationMs / 1000);

        return <span>{seconds} giây</span>;
    };

    const statusTemplate = (rowData: VideoData) => {
        if (rowData.video_url) {
            return <Tag severity="success" value="Có sẵn" />;
        } else {
            return <Tag severity="danger" value="Không có sẵn" />;
        }
    };

    const personsTemplate = (rowData: VideoData) => {
        if (!rowData.person_list || rowData.person_list.length === 0) {
            return <span>Không có người</span>;
        }

        return (
            <div>
                {rowData.person_list.slice(0, 2).map((person, index) => (
                    <Tag
                        key={index}
                        severity={person.full_name === "Unknown" ? "warning" : "info"}
                        value={person.full_name}
                        className="mr-1"
                    />
                ))}
                {rowData.person_list.length > 2 && (
                    <Tag severity="info" value={`+${rowData.person_list.length - 2}`} />
                )}
            </div>
        );
    };

    const actionTemplate = (rowData: VideoData) => {
        return (
            <div className="flex justify-content-center">
                <Button
                    icon="pi pi-video"
                    rounded
                    text
                    disabled={!rowData.video_url}
                    onClick={() => openVideoPlayerDialog(rowData)}
                    tooltip="Xem Video"
                />
                <Button
                    icon="pi pi-info-circle"
                    rounded
                    text
                    onClick={() => openVideoDialog(rowData)}
                    tooltip="Xem Chi Tiết"
                />
                <Button
                    icon="pi pi-trash"
                    rounded
                    text
                    className="p-button-danger"
                    onClick={() => {
                        setVideoToDelete(rowData);
                        setDisplayDeleteDialog(true);
                    }}
                    tooltip="Xóa Video"
                />
            </div>
        );
    };

    const fetchPersons = async () => {
        try {
            setLoadingPersons(true);
            const response = await axios.get(`${NEXT_PUBLIC_API_BASE_URL}/persons`);
            if (response.data.success) {
                setAvailablePersons(response.data.data);
            }
        } catch (error) {
            console.error('Error fetching persons:', error);
            toast.current.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Không thể tải danh sách người dùng',
                life: 3000
            });
        } finally {
            setLoadingPersons(false);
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
                summary: 'Lỗi',
                detail: 'Không thể tải danh sách camera',
                life: 3000
            });
        }
    };

    const openVideoDialog = (video: VideoData) => {
        setSelectedVideo(video);
        setEditedVideo({ ...video });
        setSelectedPersons(video.person_list);
        setSelectedCamera(video.camera);
        setIsEditing(false);
        fetchPersons();
        fetchCameras();
        setDisplayVideoDialog(true);
    };

    const hideVideoDialog = () => {
        setSelectedVideo(null);
        setDisplayVideoDialog(false);
    };

    const openVideoPlayerDialog = (video: VideoData) => {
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
                person_list: selectedPersons.map(person => ({
                    person_id: person.person_id,
                    lastest_image_version: person.lastest_image_version,
                    behavior: person.behavior || []
                })),
                video_url: editedVideo.video_url
            };

            const response = await axios.put(
                `${NEXT_PUBLIC_API_BASE_URL}/videos/${editedVideo._id}`,
                updatePayload
            );

            if (response.data.success) {
                toast.current.show({
                    severity: 'success',
                    summary: 'Thành công',
                    detail: 'Cập nhật video thành công',
                    life: 3000
                });
                setIsEditing(false);
                fetchVideos(currentPage + 1, rowsPerPage);
            }
        } catch (error) {
            console.error('Error updating video:', error);
            toast.current.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Không thể cập nhật video',
                life: 3000
            });
        }
    };

    const openPersonEditDialog = (person: Person) => {
        setEditingPerson(person);
        setSelectedBehaviors(person.behavior || []);
        setSelectedPerson(person);
        setDisplayPersonEditDialog(true);
    };

    const hidePersonEditDialog = () => {
        setDisplayPersonEditDialog(false);
        setEditingPerson(null);
        setSelectedBehaviors([]);
        setSelectedPerson(null);
    };

    const handlePersonUpdate = () => {
        if (!editingPerson || !selectedPerson) return;

        // Find index of the person being edited
        const personIndex = selectedPersons.findIndex(p => p.person_id === editingPerson.person_id);
        
        if (personIndex !== -1) {
            // Create updated person list
            const updatedPersons = [...selectedPersons];
            
            // Update the person with selected behaviors and potentially new person
            updatedPersons[personIndex] = {
                ...selectedPerson,
                behavior: selectedBehaviors
            };
            
            setSelectedPersons(updatedPersons);
            hidePersonEditDialog();
        }
    };

    const renderPersonEditDialog = () => {
        if (!editingPerson) return null;

        return (
            <Dialog
                header="Chỉnh sửa thông tin người dùng"
                visible={displayPersonEditDialog}
                style={{ width: '50vw' }}
                footer={
                    <div>
                        <Button 
                            label="Lưu" 
                            icon="pi pi-check" 
                            onClick={handlePersonUpdate} 
                            className="p-button-success mr-2"
                        />
                        <Button 
                            label="Hủy" 
                            icon="pi pi-times" 
                            onClick={hidePersonEditDialog} 
                            className="p-button-text"
                        />
                    </div>
                }
                onHide={hidePersonEditDialog}
            >
                <div className="grid p-fluid">
                    <div className="col-12 mb-3">
                        <label htmlFor="person" className="font-bold block mb-2">Người dùng</label>
                        <Dropdown
                            id="person"
                            value={selectedPerson}
                            options={availablePersons}
                            onChange={(e) => setSelectedPerson(e.value)}
                            optionLabel="full_name"
                            placeholder="Chọn người dùng"
                            className="w-full"
                            filter
                        />
                    </div>
                    <div className="col-12">
                        <label htmlFor="behaviors" className="font-bold block mb-2">Hành vi</label>
                        <MultiSelect
                            id="behaviors"
                            value={selectedBehaviors}
                            options={behaviorOptions}
                            onChange={(e) => setSelectedBehaviors(e.value)}
                            optionLabel="label"
                            optionValue="value"
                            placeholder="Chọn hành vi"
                            display="chip"
                            className="w-full"
                        />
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
                        <Button 
                            label="Lưu" 
                            icon="pi pi-check" 
                            onClick={handleUpdate} 
                            className="p-button-success mr-2" 
                        />
                        <Button 
                            label="Hủy" 
                            icon="pi pi-times" 
                            onClick={() => {
                                setIsEditing(false);
                                setEditedVideo({ ...selectedVideo });
                                setSelectedPersons(selectedVideo.person_list);
                                setSelectedCamera(selectedVideo.camera);
                            }} 
                            className="p-button-text" 
                        />
                    </>
                ) : (
                    <>
                        <Button 
                            label="Chỉnh sửa" 
                            icon="pi pi-pencil" 
                            onClick={() => setIsEditing(true)} 
                            className="p-button-primary mr-2" 
                        />
                        <Button 
                            label="Đóng" 
                            icon="pi pi-times" 
                            onClick={hideVideoDialog} 
                            className="p-button-text" 
                        />
                    </>
                )}
            </div>
        );

        return (
            <Dialog
                header={`Chi tiết video từ ${selectedVideo.camera.camera_id} - ${selectedVideo.camera.location}`}
                visible={displayVideoDialog}
                style={{ width: '70vw' }}
                footer={videoFooter}
                onHide={hideVideoDialog}
                maximizable
            >
                <div className="grid">
                    <div className="col-12 mt-3">
                        <Card title="Thông Tin Video">
                            <div className="grid">
                                <div className="col-6">
                                    <h4>Thông Tin Cơ Bản</h4>
                                    <div className="field">
                                        <label className="font-bold">Mã Video:</label>
                                        <div>{selectedVideo._id}</div>
                                    </div>
                                    <div className="field">
                                        <label className="font-bold">Camera:</label>
                                        {isEditing ? (
                                            <Dropdown
                                                value={selectedCamera}
                                                options={availableCameras}
                                                onChange={(e) => setSelectedCamera(e.value)}
                                                optionLabel="camera_id"
                                                placeholder="Chọn camera"
                                                className="w-full"
                                            />
                                        ) : (
                                            <div>{selectedVideo.camera.camera_id} ({selectedVideo.camera.location})</div>
                                        )}
                                    </div>
                                    <div className="field">
                                        <label className="font-bold">Thời Gian Bắt Đầu:</label>
                                        <div>{formatDateTime(selectedVideo.start_time)}</div>
                                    </div>
                                    <div className="field">
                                        <label className="font-bold">Thời Gian Kết Thúc:</label>
                                        <div>{formatDateTime(selectedVideo.end_time)}</div>
                                    </div>
                                </div>

                                <div className="col-6">
                                    <h4>Thông Tin Khác</h4>
                                    <div className="field">
                                        <label className="font-bold">Trạng Thái:</label>
                                        <div>
                                            {selectedVideo.video_url ? (
                                                <Tag severity="success" value="Có sẵn" />
                                            ) : (
                                                <Tag severity="danger" value="Không có sẵn" />
                                            )}
                                        </div>
                                    </div>
                                    <div className="field">
                                        <label className="font-bold">Thời Lượng:</label>
                                        <div>
                                            {selectedVideo.start_time && selectedVideo.end_time && selectedVideo.start_time !== selectedVideo.end_time ? (
                                                `${Math.floor((new Date(selectedVideo.end_time).getTime() - new Date(selectedVideo.start_time).getTime()) / 1000)} giây`
                                            ) : (
                                                'Không xác định'
                                            )}
                                        </div>
                                    </div>
                                    <div className="field">
                                        <label className="font-bold">Cập Nhật Camera:</label>
                                        <div>{formatDateTime(selectedVideo.camera.updated_at)}</div>
                                    </div>
                                </div>

                                <div className="col-12">
                                    <h4>Danh Sách Người Xuất Hiện</h4>
                                    {isEditing ? (
                                        <div className="mb-3">
                                            <MultiSelect
                                                value={selectedPersons}
                                                options={availablePersons}
                                                onChange={(e) => setSelectedPersons(e.value)}
                                                optionLabel="full_name"
                                                placeholder="Chọn người"
                                                filter
                                                className="w-full"
                                            />
                                        </div>
                                    ) : null}
                                    <DataTable
                                        value={selectedPersons}
                                        stripedRows
                                        showGridlines
                                        size="small"
                                        emptyMessage="Không có người xuất hiện trong video"
                                        scrollable
                                        scrollHeight="400px"
                                    >
                                        <Column field="full_name" header="Họ và Tên" sortable />
                                        <Column field="position" header="Chức Vụ" sortable />
                                        <Column 
                                            header="Tổng thời gian xuất hiện" 
                                            body={(rowData) => {
                                                if (rowData.timestamps) {
                                                    try {
                                                        const timestampArray = Array.isArray(rowData.timestamps) 
                                                            ? rowData.timestamps 
                                                            : JSON.parse(rowData.timestamps);
                                                        
                                                        if (Array.isArray(timestampArray) && timestampArray.length >= 2) {
                                                            const firstTimestamp = new Date(timestampArray[0]).getTime();
                                                            const lastTimestamp = new Date(timestampArray[timestampArray.length - 1]).getTime();
                                                            const durationMs = lastTimestamp - firstTimestamp;
                                                            const seconds = Math.floor(durationMs / 1000);
                                                            return <span>{seconds} giây</span>;
                                                        }
                                                        return <span>--</span>;
                                                    } catch (error) {
                                                        console.error("Error parsing timestamps:", error);
                                                        return <span>--</span>;
                                                    }
                                                }
                                                return <span>--</span>;
                                            }}
                                        />
                                        <Column 
                                            field="behavior" 
                                            header="Hành vi" 
                                            body={(rowData) => {
                                                if (!rowData.behavior || rowData.behavior.length === 0) return <span>--</span>;
                                            
                                                const behaviorMap: { [key: string]: string } = {
                                                    normal: "success",
                                                    suspicious: "warning",
                                                    dangerous: "danger"
                                                };
                                            
                                                return (
                                                    <>
                                                        {rowData.behavior.map((b: string, index: number) => {
                                                            const severity = behaviorMap[b] || "info";
                                                            return (
                                                                <Tag
                                                                    key={index}
                                                                    severity={severity as any}
                                                                    value={b}
                                                                    style={{ marginRight: "0.25rem" }}
                                                                />
                                                            );
                                                        })}
                                                    </>
                                                );
                                            }}
                                        />
                                        <Column
                                            header="Trạng Thái"
                                            body={(rowData) => (
                                                <Tag
                                                    severity={rowData.full_name === "Unknown" ? "warning" : "success"}
                                                    value={rowData.full_name === "Unknown" ? "Không xác định" : "Đã xác định"}
                                                />
                                            )}
                                        />
                                        <Column 
                                            header="Thao tác" 
                                            body={(rowData) => (
                                                <Button 
                                                    icon="pi pi-pencil" 
                                                    rounded 
                                                    text 
                                                    onClick={() => openPersonEditDialog(rowData)}
                                                    tooltip="Chỉnh sửa"
                                                    disabled={!isEditing}
                                                />
                                            )}
                                            style={{ width: '80px', textAlign: 'center' }}
                                        />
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
                <Button label="Đóng" icon="pi pi-times" onClick={hideVideoPlayerDialog} className="p-button-text" />
            </div>
        );

        return (
            <Dialog
                header={`Video từ ${selectedVideo.camera.camera_id} - ${selectedVideo.camera.location}`}
                visible={displayVideoPlayerDialog}
                style={{ width: '80vw' }}
                footer={videoFooter}
                onHide={hideVideoPlayerDialog}
                maximizable
            >
                <div className="video-container" style={{ position: 'relative', paddingTop: '56.25%' }}>
                    <video
                        controls
                        autoPlay
                        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}
                        src={selectedVideo.video_url}
                    />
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
                    summary: 'Thành công',
                    detail: 'Đã xóa video thành công',
                    life: 3000
                });
                fetchVideos(currentPage + 1, rowsPerPage);
            } else {
                throw new Error('Không thể xóa video');
            }
        } catch (error) {
            console.error('Error deleting video:', error);
            toast.current.show({
                severity: 'error',
                summary: 'Lỗi',
                detail: 'Không thể xóa video',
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
                header="Xác nhận xóa"
                visible={displayDeleteDialog}
                style={{ width: '450px' }}
                modal
                footer={
                    <div>
                        <Button 
                            label="Không" 
                            icon="pi pi-times" 
                            onClick={() => {
                                setDisplayDeleteDialog(false);
                                setVideoToDelete(null);
                            }} 
                            className="p-button-text" 
                        />
                        <Button 
                            label="Có" 
                            icon="pi pi-check" 
                            onClick={handleDeleteVideo} 
                            className="p-button-danger" 
                        />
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
                        Bạn có chắc chắn muốn xóa video từ camera <b>{videoToDelete?.camera.camera_id}</b> lúc <b>{videoToDelete ? formatDateTime(videoToDelete.start_time) : ''}</b>?
                    </span>
                </div>
            </Dialog>
        );
    };

    return (
        <div className='main-layout'>

            <Toast ref={toast} />

            <h1 className="text-3xl font-bold mb-4">Hệ Thống Quản Lý Video Giám Sát</h1>

            <div className="card">
                <DataTable
                    value={videos}
                    loading={loading}
                    responsiveLayout="scroll"
                    emptyMessage="Không tìm thấy video nào"
                    className="p-datatable-sm"
                    showGridlines
                    stripedRows
                >
                    <Column field="camera.camera_id" header="Camera" sortable />
                    <Column field="camera.location" header="Vị Trí" sortable />
                    <Column
                        field="start_time"
                        header="Thời Gian Bắt Đầu"
                        sortable
                        body={(rowData) => formatDateTime(rowData.start_time)}
                    />
                    <Column
                        header="Thời Lượng"
                        body={durationTemplate}
                        style={{ width: '120px' }}
                    />
                    <Column
                        header="Người Xuất Hiện"
                        body={personsTemplate}
                        style={{ minWidth: '200px' }}
                    />
                    <Column
                        header="Trạng Thái"
                        body={statusTemplate}
                        style={{ width: '120px', textAlign: 'center' }}
                    />
                    <Column
                        header="Thao Tác"
                        body={actionTemplate}
                        style={{ width: '150px', textAlign: 'center' }}
                    />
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

export default QuanLyVideo;
