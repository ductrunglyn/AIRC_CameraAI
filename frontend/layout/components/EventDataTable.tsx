'use client';
import React, { useState, useEffect } from 'react';
import { DataTable, DataTableFilterMeta } from 'primereact/datatable';
import { Column } from 'primereact/column';
import { InputText } from 'primereact/inputtext';
import { Button } from 'primereact/button';
import { FilterMatchMode, FilterOperator } from 'primereact/api';
import { Dialog } from 'primereact/dialog';
import { Calendar } from 'primereact/calendar';
import { MultiSelect } from 'primereact/multiselect';
import { Dropdown } from 'primereact/dropdown';
import { Toolbar } from 'primereact/toolbar';

interface Event {
    id: number;
    eventName: string;
    startTime: Date;
    endTime: Date;
    peopleCount: {
        known: string[];
        unknown: number;
    };
    cameras: string[];
    location: string;
    videoUrl: string;
}

const EventTable = () => {
    const [events, setEvents] = useState<Event[]>([]);
    const [filters, setFilters] = useState<DataTableFilterMeta>({});
    const [loading, setLoading] = useState(true);
    const [globalFilterValue, setGlobalFilterValue] = useState('');
    const [displayPeopleDialog, setDisplayPeopleDialog] = useState(false);
    const [selectedPeople, setSelectedPeople] = useState<{ known: string[]; unknown: number } | null>(null);

    const [selectedKnownPeople, setSelectedKnownPeople] = useState<string[]>([]);
    const [selectedStartTime, setSelectedStartTime] = useState<Date | null>(null);
    const [selectedEvent, setSelectedEvent] = useState<string | null>(null);
    const [selectedLocation, setSelectedLocation] = useState<string | null>(null);

    // Fake data với nội dung tiếng Việt
    const generateFakeData = (): Event[] => {
        return [
            {
                id: 1,
                eventName: 'Phát hiện chuyển động',
                startTime: new Date('2024-02-24T08:00:00'),
                endTime: new Date('2024-02-24T08:05:00'),
                peopleCount: {
                    known: ['Nguyễn Văn An', 'Trần Thị Bình'],
                    unknown: 3
                },
                cameras: ['Camera Cổng Chính'],
                location: 'Lối vào chính',
                videoUrl: 'https://example.com/video1'
            },
            {
                id: 2,
                eventName: 'Phát hiện người',
                startTime: new Date('2024-02-24T09:15:00'),
                endTime: new Date('2024-02-24T09:20:00'),
                peopleCount: {
                    known: ['Lê Thị Cúc'],
                    unknown: 2
                },
                cameras: ['Camera Sân Sau'],
                location: 'Sân sau',
                videoUrl: 'https://example.com/video2'
            },
            {
                id: 3,
                eventName: 'Phát hiện xe',
                startTime: new Date('2024-02-24T10:30:00'),
                endTime: new Date('2024-02-24T10:35:00'),
                peopleCount: {
                    known: ['Phạm Văn Đức', 'Hoàng Thị Em'],
                    unknown: 1
                },
                cameras: ['Camera Bãi Đỗ Xe'],
                location: 'Bãi đỗ xe',
                videoUrl: 'https://example.com/video3'
            },
            {
                id: 4,
                eventName: 'Cảnh báo xâm nhập',
                startTime: new Date('2024-02-24T12:45:00'),
                endTime: new Date('2024-02-24T12:50:00'),
                peopleCount: {
                    known: [],
                    unknown: 2
                },
                cameras: ['Camera Hàng Rào'],
                location: 'Hàng rào phía Bắc',
                videoUrl: 'https://example.com/video4'
            },
            {
                id: 5,
                eventName: 'Phát hiện đám đông',
                startTime: new Date('2024-02-24T14:20:00'),
                endTime: new Date('2024-02-24T14:30:00'),
                peopleCount: {
                    known: ['Vũ Thị Hương', 'Đặng Văn Giang', 'Lý Thu Hà'],
                    unknown: 5
                },
                cameras: ['Camera Sảnh', 'Camera Cổng Chính'],
                location: 'Khu vực sảnh',
                videoUrl: 'https://example.com/video5'
            },
            {
                id: 6,
                eventName: 'Phát hiện hành vi đáng ngờ',
                startTime: new Date('2024-02-24T16:00:00'),
                endTime: new Date('2024-02-24T16:10:00'),
                peopleCount: {
                    known: ['Ngô Văn Khánh'],
                    unknown: 4
                },
                cameras: ['Camera Hành Lang'],
                location: 'Hành lang tầng 2',
                videoUrl: 'https://example.com/video6'
            },
            {
                id: 7,
                eventName: 'Cảnh báo an ninh',
                startTime: new Date('2024-02-24T18:30:00'),
                endTime: new Date('2024-02-24T18:35:00'),
                peopleCount: {
                    known: ['Trịnh Văn Minh', 'Bùi Thị Nga'],
                    unknown: 1
                },
                cameras: ['Camera An Ninh'],
                location: 'Cổng phụ',
                videoUrl: 'https://example.com/video7'
            },
            {
                id: 8,
                eventName: 'Phát hiện người rời đi',
                startTime: new Date('2024-02-24T20:15:00'),
                endTime: new Date('2024-02-24T20:20:00'),
                peopleCount: {
                    known: ['Phan Thị Oanh'],
                    unknown: 0
                },
                cameras: ['Camera Cổng Chính'],
                location: 'Lối ra chính',
                videoUrl: 'https://example.com/video8'
            },
            {
                id: 9,
                eventName: 'Cảnh báo khu vực cấm',
                startTime: new Date('2024-02-24T22:00:00'),
                endTime: new Date('2024-02-24T22:05:00'),
                peopleCount: {
                    known: [],
                    unknown: 2
                },
                cameras: ['Camera Khu Vực Hạn Chế'],
                location: 'Khu vực cấm',
                videoUrl: 'https://example.com/video9'
            },
            {
                id: 10,
                eventName: 'Phát hiện hoạt động đêm',
                startTime: new Date('2024-02-24T23:45:00'),
                endTime: new Date('2024-02-24T23:50:00'),
                peopleCount: {
                    known: ['Đỗ Văn Phúc'],
                    unknown: 1
                },
                cameras: ['Camera Hồng Ngoại'],
                location: 'Sân trước',
                videoUrl: 'https://example.com/video10'
            }
        ];
    };

    const getUniqueKnownPeople = () => {
        const allKnownPeople = events.flatMap((event) => event.peopleCount.known);
        return [...new Set(allKnownPeople)];
    };

    const getUniqueEvents = () => {
        return [...new Set(events.map((event) => event.eventName))];
    };

    const getUniqueLocations = () => {
        return [...new Set(events.map((event) => event.location))];
    };

    // Thêm hàm xử lý filter
    const filterData = (data: Event[]) => {
        return data.filter((event) => {
            // Filter by known people
            if (selectedKnownPeople.length > 0) {
                const hasSelectedPerson = selectedKnownPeople.some((person) => event.peopleCount.known.includes(person));
                if (!hasSelectedPerson) return false;
            }

            // Filter by start time
            if (selectedStartTime) {
                const eventDate = new Date(event.startTime);
                if (eventDate.toDateString() !== selectedStartTime.toDateString()) {
                    return false;
                }
            }

            // Filter by event type
            if (selectedEvent && event.eventName !== selectedEvent) {
                return false;
            }

            // Filter by location
            if (selectedLocation && event.location !== selectedLocation) {
                return false;
            }

            return true;
        });
    };

    // Override useEffect để áp dụng filters
    useEffect(() => {
        const rawData = generateFakeData();
        const filteredData = filterData(rawData);
        setEvents(filteredData);
        setLoading(false);
        initFilters();
    }, [selectedKnownPeople, selectedStartTime, selectedEvent, selectedLocation]);

    useEffect(() => {
        setEvents(generateFakeData());
        setLoading(false);
        initFilters();
    }, []);

    const initFilters = () => {
        setFilters({
            global: { value: null, matchMode: FilterMatchMode.CONTAINS },
            eventName: {
                operator: FilterOperator.AND,
                constraints: [{ value: null, matchMode: FilterMatchMode.STARTS_WITH }]
            },
            startTime: {
                operator: FilterOperator.AND,
                constraints: [{ value: null, matchMode: FilterMatchMode.DATE_IS }]
            },
            endTime: {
                operator: FilterOperator.AND,
                constraints: [{ value: null, matchMode: FilterMatchMode.DATE_IS }]
            },
            location: {
                operator: FilterOperator.AND,
                constraints: [{ value: null, matchMode: FilterMatchMode.STARTS_WITH }]
            }
        });
        setGlobalFilterValue('');
    };

    const clearFilter = () => {
        initFilters();
    };

    const onGlobalFilterChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value;
        let _filters = { ...filters };
        (_filters['global'] as any).value = value;

        setFilters(_filters);
        setGlobalFilterValue(value);
    };

    const toolbarStartTemplate = () => {
        return (
            <div className="grid formgrid gap-2">
                <div className="col-12 lg:col-3">
                    <span className="p-float-label">
                        <MultiSelect value={selectedKnownPeople} options={getUniqueKnownPeople()} onChange={(e) => setSelectedKnownPeople(e.value)} placeholder="Chọn người quen" className="w-full" />
                        <label>Người quen</label>
                    </span>
                </div>

                <div className="col-12 lg:col-3">
                    <span className="p-float-label">
                        <Calendar value={selectedStartTime} onChange={(e) => setSelectedStartTime(e.value ?? null)} showTime className="w-full" />
                        <label>Thời gian bắt đầu</label>
                    </span>
                </div>

                <div className="col-12 lg:col-3">
                    <span className="p-float-label">
                        <Dropdown value={selectedEvent} options={getUniqueEvents()} onChange={(e) => setSelectedEvent(e.value)} className="w-full" />
                        <label>Sự kiện</label>
                    </span>
                </div>

                <div className="col-12 lg:col-3">
                    <span className="p-float-label">
                        <Dropdown value={selectedLocation} options={getUniqueLocations()} onChange={(e) => setSelectedLocation(e.value)} className="w-full" />
                        <label>Địa điểm</label>
                    </span>
                </div>
            </div>
        );
    };

    const toolbarCenterTemplate = () => {
        return <InputText style={{ minWidth: '400px' }} value={globalFilterValue} onChange={onGlobalFilterChange} placeholder="Tìm kiếm..." />;
    };

    const toolbarEndTemplate = () => {
        return (
            <div className="flex justify-content-end">
                <Button
                    label="Xóa bộ lọc"
                    icon="pi pi-filter-slash"
                    outlined
                    onClick={() => {
                        setSelectedKnownPeople([]);
                        setSelectedStartTime(null);
                        setSelectedEvent(null);
                        setSelectedLocation(null);
                        clearFilter;
                    }}
                />
            </div>
        );
    };

    const renderHeader = () => {
        return (
            <div className="flex justify-content-between">
                <Button type="button" icon="pi pi-filter-slash" label="Xóa lọc" outlined onClick={clearFilter} />
                <span className="p-input-icon-left">
                    <i className="pi pi-search" />
                    <InputText value={globalFilterValue} onChange={onGlobalFilterChange} placeholder="Tìm kiếm..." />
                </span>
            </div>
        );
    };

    const formatDateTime = (value: Date) => {
        return value.toLocaleString('vi-VN', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const dateFilterTemplate = (options: any) => {
        return <Calendar value={options.value} onChange={(e) => options.filterCallback(e.value, options.index)} dateFormat="dd/mm/yy" placeholder="dd/mm/yyyy" mask="99/99/9999" />;
    };

    const peopleBodyTemplate = (rowData: Event) => {
        return (
            <Button
                icon="pi pi-eye"
                className="p-button-text"
                onClick={() => {
                    setSelectedPeople(rowData.peopleCount);
                    setDisplayPeopleDialog(true);
                }}
                tooltip={`${rowData.peopleCount.known.length + rowData.peopleCount.unknown} người`}
            />
        );
    };

    const cameraBodyTemplate = (rowData: Event) => {
        return (
            <div className="flex align-items-center gap-2">
                <i className="pi pi-video" />
                <span>{rowData.cameras.join(', ')}</span>
            </div>
        );
    };

    const urlBodyTemplate = (rowData: Event) => {
        return (
            <a href={rowData.videoUrl} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:text-blue-700">
                <i className="pi pi-external-link" /> Xem Video
            </a>
        );
    };

    const header = renderHeader();

    return (
        <div>
            <Toolbar className="mb-4" start={toolbarStartTemplate} center={toolbarCenterTemplate} end={toolbarEndTemplate} style={{ paddingTop: '30px' }} />
            <DataTable value={events} paginator rows={10} dataKey="id" filters={filters} filterDisplay="menu" loading={loading} globalFilterFields={['eventName', 'location']} emptyMessage="Không tìm thấy sự kiện nào.">
                <Column field="eventName" header="Sự kiện" filter filterPlaceholder="Tìm theo sự kiện" style={{ minWidth: '12rem' }} />
                <Column field="startTime" header="Thời gian bắt đầu" dataType="date" body={(rowData) => formatDateTime(rowData.startTime)} filter filterElement={dateFilterTemplate} style={{ minWidth: '12rem' }} />
                <Column field="endTime" header="Thời gian kết thúc" dataType="date" body={(rowData) => formatDateTime(rowData.endTime)} filter filterElement={dateFilterTemplate} style={{ minWidth: '12rem' }} />
                <Column field="peopleCount" header="Số người" body={peopleBodyTemplate} style={{ minWidth: '8rem' }} />
                <Column field="cameras" header="Camera" body={cameraBodyTemplate} style={{ minWidth: '12rem' }} />
                <Column field="location" header="Địa điểm" filter filterPlaceholder="Tìm theo địa điểm" style={{ minWidth: '12rem' }} />
                <Column field="videoUrl" header="Video" body={urlBodyTemplate} style={{ minWidth: '8rem' }} />
            </DataTable>

            <Dialog header="Chi tiết người" visible={displayPeopleDialog} style={{ width: '50vw' }} onHide={() => setDisplayPeopleDialog(false)}>
                {selectedPeople && (
                    <div>
                        <h3>Người quen: {selectedPeople.known.length}</h3>
                        <ul>
                            {selectedPeople.known.map((person, index) => (
                                <li key={index}>{person}</li>
                            ))}
                        </ul>
                        <h3>Người lạ: {selectedPeople.unknown}</h3>
                    </div>
                )}
            </Dialog>
        </div>
    );
};

export default EventTable;
