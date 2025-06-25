'use client';

import React, { Suspense } from 'react';
import Menu from '../page';

function TestIndex() {
    return (
        <Suspense fallback={<div>Loading Menu...</div>}>
            <Menu>
                <div className="flex align-items-center py-5 px-3">
                    <i className="pi pi-fw pi-ticket mr-2 text-2xl" />
                    <p className="m-0 text-lg">Test Index Component Content via Child Route</p>
                </div>
            </Menu>
        </Suspense>
    );
}

export default TestIndex;
