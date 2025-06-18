import { useTranslation } from 'react-i18next';
import { Menu } from 'primereact/menu';
import React, { useRef } from 'react';

interface ChangeLangMenuProps {
    style?: React.CSSProperties;
    wrapperClassName?: string;
    buttonClassName?: string;
}

export default function ChangeLangMenu({ style, wrapperClassName, buttonClassName }: ChangeLangMenuProps) {
    const { t, i18n } = useTranslation();
    const langMenu = useRef<any>(null);

    const changeLanguage = (lng: string) => {
        i18n.changeLanguage(lng);
        localStorage.setItem('appLanguage', lng);
    };

    const languageOptions = [
        {
            label: 'English',
            icon: <img src="layout/images/flags/en.png" alt="en" width="20" className="mr-2" />,
            command: () => changeLanguage('en')
        },
        {
            label: 'Tiếng Việt',
            icon: <img src="layout/images/flags/vn.png" alt="vi" width="20" className="mr-2" />,
            command: () => changeLanguage('vi')
        }
    ];

    return (
        <span style={style} className={wrapperClassName}>
            <Menu model={languageOptions} popup ref={langMenu} />
            <button type="button" className={buttonClassName} onClick={(e) => langMenu.current.toggle(e)}>
                <i className="pi pi-globe"></i>
                <span>{t('Language')}</span>
            </button>
        </span>
    );
}
