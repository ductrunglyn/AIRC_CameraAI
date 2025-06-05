/* eslint-disable @next/next/no-img-element */

import React, { useContext } from 'react';
import { LayoutContext } from './context/layoutcontext';
import { useTranslation } from 'react-i18next';

const AppFooter = () => {
    const { layoutConfig } = useContext(LayoutContext);
    const { t } = useTranslation();
    return (
        <div className="layout-footer">
            {/* <img src={`/layout/images/logo.svg`} alt="Logo" height="20" className="mr-2" /> */}
            <span className="mr-2">{t('Copyright © 2024')}</span>
            {t('Developed by')}
            <span className="font-medium ml-2">{t('AIRC')}</span>
        </div>
    );
};

export default AppFooter;
