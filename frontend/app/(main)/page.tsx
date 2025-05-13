'use client';
import { LayoutContext } from '@/layout/context/layoutcontext';
import { ChartOptions } from 'chart.js';
import Link from 'next/link';
import { Button } from 'primereact/button';
import { Chart } from 'primereact/chart';
import { Menu } from 'primereact/menu';
import { SelectButton } from 'primereact/selectbutton';
import { useContext, useEffect, useRef, useState } from 'react';

const Dashboard = () => {
    const menu1 = useRef<Menu>(null);
    const menu2 = useRef<Menu>(null);
    const menu = useRef<Menu>(null);
    const [lineOptions, setLineOptions] = useState<ChartOptions>({});
    const { layoutConfig } = useContext(LayoutContext);

    // Time period selection state
    const [trafficPeriod, setTrafficPeriod] = useState('week');
    const [strangersPeriod, setStrangersPeriod] = useState('week');
    const [behaviorPeriod, setBehaviorPeriod] = useState('week');

    const periodOptions = [
        { label: 'Tuần', value: 'week' },
        { label: 'Tháng', value: 'month' }
    ];

    // Chart data generators remain the same...
    const generateWeeklyTrafficData = () => ({
        labels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
        datasets: [
            {
                label: 'Tổng lượt người',
                data: [245, 280, 265, 310, 285, 340, 220],
                fill: true,
                borderColor: '#4CAF50',
                backgroundColor: 'rgba(76, 175, 80, 0.2)',
                tension: 0.4
            }
        ]
    });

    const generateMonthlyTrafficData = () => ({
        labels: Array.from({ length: 30 }, (_, i) => `${i + 1}`),
        datasets: [
            {
                label: 'Tổng lượt người',
                data: Array.from({ length: 30 }, () => Math.floor(Math.random() * (350 - 200) + 200)),
                fill: true,
                borderColor: '#4CAF50',
                backgroundColor: 'rgba(76, 175, 80, 0.2)',
                tension: 0.4
            }
        ]
    });

    const generateWeeklyStrangersData = () => ({
        labels: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
        datasets: [
            {
                label: 'Số người lạ',
                backgroundColor: '#42A5F5',
                data: [12, 8, 15, 10, 14, 7, 5]
            }
        ]
    });

    const generateMonthlyStrangersData = () => ({
        labels: Array.from({ length: 30 }, (_, i) => `${i + 1}`),
        datasets: [
            {
                label: 'Số người lạ',
                backgroundColor: '#42A5F5',
                data: Array.from({ length: 30 }, () => Math.floor(Math.random() * (20 - 5) + 5))
            }
        ]
    });

    const generateWeeklyBehaviorData = () => ({
        labels: ['Nhẹ', 'Có khả năng', 'Nguy hiểm'],
        datasets: [
            {
                data: [30, 45, 25], // Phần trăm cho mỗi mức độ
                backgroundColor: [
                    '#FFA726', // Màu cam cho mức độ nhẹ
                    '#FF7043', // Màu đỏ cam cho mức độ có khả năng
                    '#E53935' // Màu đỏ đậm cho mức độ nguy hiểm
                ],
                hoverBackgroundColor: ['#FFB74D', '#FF8A65', '#E57373']
            }
        ]
    });

    const generateMonthlyBehaviorData = () => ({
        labels: ['Nhẹ', 'Có khả năng', 'Nguy hiểm'],
        datasets: [
            {
                data: [35, 40, 25], // Phần trăm cho mỗi mức độ
                backgroundColor: ['#FFA726', '#FF7043', '#E53935'],
                hoverBackgroundColor: ['#FFB74D', '#FF8A65', '#E57373']
            }
        ]
    });

    const pieOptions = {
        maintainAspectRatio: false,
        aspectRatio: 0.8,
        plugins: {
            legend: {
                position: 'bottom',
                labels: {
                    usePointStyle: true
                    // color: '#495057'
                }
            },
            tooltip: {
                callbacks: {
                    label: function (context: any) {
                        return `${context.label}: ${context.raw}%`;
                    }
                }
            }
        }
        // Biểu đồ hình tròn không cần cấu hình scales vì không có lưới
    };

    // State for chart data
    const [trafficData, setTrafficData] = useState(generateWeeklyTrafficData());
    const [strangersData, setStrangersData] = useState(generateWeeklyStrangersData());
    const [behaviorData, setBehaviorData] = useState(generateWeeklyBehaviorData());

    // Update data when period changes
    useEffect(() => {
        setTrafficData(trafficPeriod === 'week' ? generateWeeklyTrafficData() : generateMonthlyTrafficData());
    }, [trafficPeriod]);

    useEffect(() => {
        setStrangersData(strangersPeriod === 'week' ? generateWeeklyStrangersData() : generateMonthlyStrangersData());
    }, [strangersPeriod]);

    useEffect(() => {
        setBehaviorData(behaviorPeriod === 'week' ? generateWeeklyBehaviorData() : generateMonthlyBehaviorData());
    }, [behaviorPeriod]);

    const chartOptions = {
        maintainAspectRatio: false,
        aspectRatio: 0.8,
        plugins: {
            legend: {
                position: 'bottom',
                labels: {
                    usePointStyle: true
                }
            }
        },
        scales: {
            x: {
                grid: {
                    display: false
                }
            },
            y: {
                beginAtZero: true
            }
        }
    };

    const notifications = {
        today: [
            {
                icon: 'pi pi-exclamation-circle',
                color: 'blue',
                message: 'Phát hiện người lạ tại Phòng A1.01',
                time: '10:30 AM'
            },
            {
                icon: 'pi pi-warning',
                color: 'orange',
                message: 'Hành vi bất thường tại Sảnh chính',
                time: '09:15 AM'
            }
        ],
        yesterday: [
            {
                icon: 'pi pi-camera',
                color: 'blue',
                message: 'Camera C12 mất kết nối',
                time: '15:45 PM'
            },
            {
                icon: 'pi pi-user',
                color: 'pink',
                message: 'Nhân viên mới được thêm vào hệ thống',
                time: '11:30 AM'
            }
        ]
    };

    // Đầu tiên định nghĩa interface cho thông báo
    interface Notification {
        id: string;
        icon: string;
        iconBg: string; // Background color for icon
        iconColor: string; // Icon color
        message: string;
        time: string;
        type: string; // Loại thông báo để phân loại
    }

    // Tạo dữ liệu giả cho thông báo
    const notificationData: Notification[] = [
        // Thông báo hôm nay
        {
            id: '1',
            icon: 'pi pi-exclamation-circle',
            iconBg: 'bg-red-100',
            iconColor: 'text-red-500',
            message: 'Phát hiện người lạ tại Phòng A1.01',
            time: '10:30',
            type: 'today'
        },
        {
            id: '2',
            icon: 'pi pi-video',
            iconBg: 'bg-blue-100',
            iconColor: 'text-blue-500',
            message: 'Camera C12 hoạt động trở lại',
            time: '09:45',
            type: 'today'
        },
        {
            id: '3',
            icon: 'pi pi-user',
            iconBg: 'bg-orange-100',
            iconColor: 'text-orange-500',
            message: 'Nhân viên mới được thêm vào hệ thống',
            time: '08:15',
            type: 'today'
        },
        // Thông báo hôm qua
        {
            id: '4',
            icon: 'pi pi-warning',
            iconBg: 'bg-yellow-100',
            iconColor: 'text-yellow-500',
            message: 'Phát hiện hành vi bất thường tại Sảnh chính',
            time: '15:30',
            type: 'yesterday'
        },
        {
            id: '5',
            icon: 'pi pi-clock',
            iconBg: 'bg-purple-100',
            iconColor: 'text-purple-500',
            message: 'Camera C12 mất kết nối',
            time: '14:20',
            type: 'yesterday'
        }
    ];

    const menuItems = [
        { label: 'Xem tất cả', icon: 'pi pi-list' },
        { label: 'Đánh dấu đã đọc', icon: 'pi pi-check' },
        { label: 'Cài đặt thông báo', icon: 'pi pi-cog' }
    ];

    return (
        <div className="grid">
            <div className="col-12 lg:col-6 xl:col-3">
                <div className="card mb-0">
                    <div className="flex justify-content-between mb-3">
                        <div>
                            <span className="block font-bold mb-3">Camera đang hoạt động</span>
                            <div className="text-900 font-medium text-xl">152</div>
                        </div>
                        <div className="flex align-items-center justify-content-center bg-green-100 border-round" style={{ width: '2.5rem', height: '2.5rem' }}>
                            <i className="pi pi-camera text-green-500 text-xl" />
                        </div>
                    </div>
                    <span className="text-green-500 font-medium">24 new </span>
                    <span className="text-500">since last visit</span>
                </div>
            </div>
            <div className="col-12 lg:col-6 xl:col-3">
                <div className="card mb-0">
                    <div className="flex justify-content-between mb-3">
                        <div>
                            <span className="block font-bold mb-3">Camera mất kết nối</span>
                            <div className="text-900 font-medium text-xl">20</div>
                        </div>
                        <div className="flex align-items-center justify-content-center bg-orange-100 border-round" style={{ width: '2.5rem', height: '2.5rem' }}>
                            <i className="pi pi-camera text-red-500 text-xl" />
                        </div>
                    </div>
                    <span className="text-green-500 font-medium">%52+ </span>
                    <span className="text-500">since last week</span>
                </div>
            </div>
            <div className="col-12 lg:col-6 xl:col-3">
                <div className="card mb-0">
                    <div className="flex justify-content-between mb-3">
                        <div>
                            <span className="block font-bold mb-3">Hành động bất thường</span>
                            <div className="text-900 font-medium text-xl">28441</div>
                        </div>
                        <div className="flex align-items-center justify-content-center bg-cyan-100 border-round" style={{ width: '2.5rem', height: '2.5rem' }}>
                            <i className="pi pi-exclamation-triangle text-cyan-500 text-xl" />
                        </div>
                    </div>
                    <span className="text-green-500 font-medium">520 </span>
                    <span className="text-500">newly</span>
                </div>
            </div>
            <div className="col-12 lg:col-6 xl:col-3">
                <div className="card mb-0">
                    <div className="flex justify-content-between mb-3">
                        <div>
                            <span className="block font-bold mb-3">Người lạ được phát hiện</span>
                            <div className="text-900 font-medium text-xl">152</div>
                        </div>
                        <div className="flex align-items-center justify-content-center bg-purple-100 border-round" style={{ width: '2.5rem', height: '2.5rem' }}>
                            <i className="pi pi-user text-purple-500 text-xl" />
                        </div>
                    </div>
                    <span className="text-green-500 font-medium">85 </span>
                    <span className="text-500">responded</span>
                </div>
            </div>

            <div className="col-12 xl:col-6">
                <div className="card">
                    <div className="flex align-items-center justify-content-between mb-4">
                        <h5 className="m-0">Thông báo</h5>
                        <div>
                            <Button type="button" icon="pi pi-ellipsis-v" rounded text className="p-button-plain" onClick={(event) => menu2.current?.toggle(event)} />
                            <Menu ref={menu2} popup model={menuItems} />
                        </div>
                    </div>

                    {/* Thông báo hôm nay */}
                    <span className="block text-600 font-medium mb-3">Hôm nay</span>
                    <ul className="p-0 mx-0 mt-0 mb-4 list-none">
                        {notificationData
                            .filter((notification) => notification.type === 'today')
                            .map((notification) => (
                                <li key={notification.id} className="flex align-items-center py-2 border-bottom-1 surface-border">
                                    <div className={`w-3rem h-3rem flex align-items-center justify-content-center ${notification.iconBg} border-circle mr-3 flex-shrink-0`}>
                                        <i className={`${notification.icon} text-xl ${notification.iconColor}`} />
                                    </div>
                                    <div className="flex flex-column">
                                        <span className="text-900 line-height-3">{notification.message}</span>
                                        <span className="text-500 text-sm">{notification.time}</span>
                                    </div>
                                </li>
                            ))}
                    </ul>

                    {/* Thông báo hôm qua */}
                    <span className="block text-600 font-medium mb-3">Hôm qua</span>
                    <ul className="p-0 m-0 list-none">
                        {notificationData
                            .filter((notification) => notification.type === 'yesterday')
                            .map((notification) => (
                                <li key={notification.id} className="flex align-items-center py-2 border-bottom-1 surface-border">
                                    <div className={`w-3rem h-3rem flex align-items-center justify-content-center ${notification.iconBg} border-circle mr-3 flex-shrink-0`}>
                                        <i className={`${notification.icon} text-xl ${notification.iconColor}`} />
                                    </div>
                                    <div className="flex flex-column">
                                        <span className="text-900 line-height-3">{notification.message}</span>
                                        <span className="text-500 text-sm">{notification.time}</span>
                                    </div>
                                </li>
                            ))}
                    </ul>
                </div>

                <div className="card flex flex-column gap-2">
                    <div className="flex gap-2 align-items-center justify-content-between">
                        <h5>Số lượng người lạ</h5>
                        <div className="flex align-items-center justify-content-between">
                            <SelectButton value={strangersPeriod} onChange={(e) => setStrangersPeriod(e.value)} options={periodOptions} className="mr-2" />
                            <Button type="button" icon="pi pi-ellipsis-v" className="p-button-rounded p-button-text p-button-plain" onClick={(event) => menu1.current?.toggle(event)} />
                        </div>
                    </div>

                    <div>
                        <Chart type="bar" data={strangersData} options={chartOptions} />
                    </div>
                </div>
            </div>

            <div className="col-12 xl:col-6">
                <div className="card flex flex-column gap-2">
                    <h5>Số lượng người vào ra</h5>
                    {/* <div className="flex align-items-center justify-content-between">
                        <SelectButton value={trafficPeriod} onChange={(e) => setTrafficPeriod(e.value)} options={periodOptions} className="mr-2" />
                        <Button type="button" icon="pi pi-ellipsis-v" className="p-button-rounded p-button-text p-button-plain" onClick={(event) => menu.current?.toggle(event)} />
                    </div> */}
                    <div>
                        <Chart type="line" data={trafficData} options={chartOptions} />
                    </div>
                </div>

                <div className="card flex flex-column gap-2">
                    <div className="flex gap-2 align-items-center justify-content-between">
                        <h5>Số lượng hành vi bất thường</h5>
                        <div className="flex align-items-center justify-content-between">
                            <SelectButton value={behaviorPeriod} onChange={(e) => setBehaviorPeriod(e.value)} options={periodOptions} className="mr-2" />
                            <Button type="button" icon="pi pi-ellipsis-v" className="p-button-rounded p-button-text p-button-plain" onClick={(event) => menu2.current?.toggle(event)} />
                        </div>
                    </div>

                    <div>
                        <Chart type="pie" data={behaviorData} options={pieOptions} />
                    </div>
                </div>

                <div className="card">
                    <div className="flex justify-content-between align-items-center mb-5">
                        <h5>Tần suất nhân viên theo tuần</h5>
                    </div>
                    <ul className="list-none p-0 m-0">
                        <li className="flex flex-column md:flex-row md:align-items-center md:justify-content-between mb-4">
                            <div>
                                <span className="text-900 font-medium mr-2 mb-1 md:mb-0">Nguyễn Văn A</span>
                                <div className="mt-1 text-600">Giảng viên</div>
                            </div>
                            <div className="mt-2 md:mt-0 flex align-items-center">
                                <div className="surface-300 border-round overflow-hidden w-10rem lg:w-6rem" style={{ height: '8px' }}>
                                    <div className="bg-orange-500 h-full" style={{ width: '50%' }} />
                                </div>
                                <span className="text-orange-500 ml-3 font-medium">%50</span>
                            </div>
                        </li>
                        <li className="flex flex-column md:flex-row md:align-items-center md:justify-content-between mb-4">
                            <div>
                                <span className="text-900 font-medium mr-2 mb-1 md:mb-0">Nguyễn Văn B</span>
                                <div className="mt-1 text-600">Giảng viên</div>
                            </div>
                            <div className="mt-2 md:mt-0 ml-0 md:ml-8 flex align-items-center">
                                <div className="surface-300 border-round overflow-hidden w-10rem lg:w-6rem" style={{ height: '8px' }}>
                                    <div className="bg-cyan-500 h-full" style={{ width: '16%' }} />
                                </div>
                                <span className="text-cyan-500 ml-3 font-medium">%16</span>
                            </div>
                        </li>
                        <li className="flex flex-column md:flex-row md:align-items-center md:justify-content-between mb-4">
                            <div>
                                <span className="text-900 font-medium mr-2 mb-1 md:mb-0">Nguyễn Văn C</span>
                                <div className="mt-1 text-600">Bảo vệ</div>
                            </div>
                            <div className="mt-2 md:mt-0 ml-0 md:ml-8 flex align-items-center">
                                <div className="surface-300 border-round overflow-hidden w-10rem lg:w-6rem" style={{ height: '8px' }}>
                                    <div className="bg-pink-500 h-full" style={{ width: '67%' }} />
                                </div>
                                <span className="text-pink-500 ml-3 font-medium">%67</span>
                            </div>
                        </li>
                        <li className="flex flex-column md:flex-row md:align-items-center md:justify-content-between mb-4">
                            <div>
                                <span className="text-900 font-medium mr-2 mb-1 md:mb-0">Nguyễn Văn D</span>
                                <div className="mt-1 text-600">Office</div>
                            </div>
                            <div className="mt-2 md:mt-0 ml-0 md:ml-8 flex align-items-center">
                                <div className="surface-300 border-round overflow-hidden w-10rem lg:w-6rem" style={{ height: '8px' }}>
                                    <div className="bg-green-500 h-full" style={{ width: '35%' }} />
                                </div>
                                <span className="text-green-500 ml-3 font-medium">%35</span>
                            </div>
                        </li>
                        <li className="flex flex-column md:flex-row md:align-items-center md:justify-content-between mb-4">
                            <div>
                                <span className="text-900 font-medium mr-2 mb-1 md:mb-0">Nguyễn Văn E</span>
                                <div className="mt-1 text-600">Office</div>
                            </div>
                            <div className="mt-2 md:mt-0 ml-0 md:ml-8 flex align-items-center">
                                <div className="surface-300 border-round overflow-hidden w-10rem lg:w-6rem" style={{ height: '8px' }}>
                                    <div className="bg-purple-500 h-full" style={{ width: '75%' }} />
                                </div>
                                <span className="text-purple-500 ml-3 font-medium">%75</span>
                            </div>
                        </li>
                        <li className="flex flex-column md:flex-row md:align-items-center md:justify-content-between mb-4">
                            <div>
                                <span className="text-900 font-medium mr-2 mb-1 md:mb-0">Nguyễn Văn F</span>
                                <div className="mt-1 text-600">Giảng viên</div>
                            </div>
                            <div className="mt-2 md:mt-0 ml-0 md:ml-8 flex align-items-center">
                                <div className="surface-300 border-round overflow-hidden w-10rem lg:w-6rem" style={{ height: '8px' }}>
                                    <div className="bg-teal-500 h-full" style={{ width: '40%' }} />
                                </div>
                                <span className="text-teal-500 ml-3 font-medium">%40</span>
                            </div>
                        </li>
                    </ul>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
