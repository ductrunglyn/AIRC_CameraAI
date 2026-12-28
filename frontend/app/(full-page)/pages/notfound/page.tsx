'use client';
import React from 'react';
import { useTranslation } from 'react-i18next';
import StatusPage from '@/layout/components/pages/StatusPage';

const NotFoundPage = () => {
    const { t } = useTranslation();

    return (
        <StatusPage
            code="404"
            icon="pi-compass"
            tone="info"
            title={t('Not Found')}
            message={t('Requested resource is not available')}
            actionLabel={t('Go to Dashboard')}
            actionHref="/"
        />
    );
};

export default NotFoundPage;
