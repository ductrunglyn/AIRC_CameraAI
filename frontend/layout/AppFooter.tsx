/* eslint-disable @next/next/no-img-element */

import React, { useContext } from 'react';
import { LayoutContext } from './context/layoutcontext';
import { useTranslation } from 'react-i18next';

const AppFooter = () => {
    const { layoutConfig } = useContext(LayoutContext);
    const { t } = useTranslation();
    return (
        <div className="layout-footer">
            {/* Năm lấy từ đồng hồ máy, không ghi cứng — chuỗi "Copyright © 2024"
                trước đây nằm trong tệp dịch, nên mỗi lần sang năm mới là phải sửa
                cả 48 bản dịch mới hết cũ. */}
            <span className="mr-2">{`© ${new Date().getFullYear()}`}</span>
            {t('Developed by')}
            <span className="font-medium ml-2">{t('AIRC')}</span>
        </div>
    );
};

export default AppFooter;
