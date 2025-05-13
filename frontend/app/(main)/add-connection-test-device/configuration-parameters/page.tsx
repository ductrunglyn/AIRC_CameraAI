'use client';

import React, { Suspense } from 'react';
import Menu from '../page';
import SerialForm from '@/layout/forms/TypeOfConnect/SerialForm';

function ConfigurationParameters() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <Menu>
                <SerialForm />
            </Menu>
        </Suspense>
    );
}

export default ConfigurationParameters;
