'use client';
import React from 'react';
import { useTranslation } from 'react-i18next';
import StatusPage from '@/layout/components/pages/StatusPage';

const ErrorPage = () => {
    const { t } = useTranslation();

    return (
        <StatusPage
            icon="pi-exclamation-triangle"
            tone="danger"
            title={t('Error Occured')}
            message={t('Something went wrong.')}
            actionLabel={t('Retry login')}
            actionHref="/auth/login"
        />
    );
};

export default ErrorPage;
