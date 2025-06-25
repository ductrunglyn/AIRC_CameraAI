'use client';

import React, { Suspense } from 'react';
import TestIndex from '../add-connection-test-device/test-index/page';
import DeviceDetailForm from '@/layout/forms/Device/DeviceDetailForm';

export default function Page() {
    // ! Test component - Đang không dùng
    return <DeviceDetailForm id="678dfb52e407ee1a328cd19d" />;
    // return (
    //   <Suspense fallback={<div>Loading...</div>}>
    //     <TestIndex />
    //   </Suspense>
    // );
}
