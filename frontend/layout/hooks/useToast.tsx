'useclient';

import { RefObject } from 'react';
import { Toast } from 'primereact/toast';

interface ToastProps{
    toastRef: RefObject<Toast>;
    t?: (key: string) => string;
}

export function useToast({toastRef, t = (key) => key}: ToastProps) {
    const showSuccess = (message: string) => {
        toastRef.current?.show({
            severity: 'success',
            summary: t('Success'),
            detail: t(message),
            life: 3000
        });
    };

    const showError = (message: string) => {
        toastRef.current?.show({
            severity: 'error',
            summary: t('Error'),
            detail: t(message),
            life: 3000
        });
    };

    const showInfo = (message: string) => {
        toastRef.current?.show({
            severity: 'info',
            summary: t('info'),
            detail: t(message),
            life: 3000
        });
    };

    return { showSuccess, showError, showInfo };
}
