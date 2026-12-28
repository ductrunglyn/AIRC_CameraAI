'use client';
import React from 'react';
import { useTranslation } from 'react-i18next';
import StatusPage from '@/layout/components/pages/StatusPage';

const AccessDeniedPage = () => {
    const { t } = useTranslation();

    return (
        <StatusPage
            icon="pi-lock"
            tone="warning"
            title={t('Access Denied')}
            message={t('You do not have the necessary permisions.')}
            actionLabel={t('Go to Dashboard')}
            actionHref="/"
        />
    );
};

export default AccessDeniedPage;
