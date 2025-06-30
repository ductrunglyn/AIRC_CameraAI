import { useTranslation } from 'react-i18next';
import { Menu } from 'primereact/menu';
import React, { useMemo, useRef } from 'react';
import { available_languages } from '@/config/lang.config';
import '@/styles/layout/layout.scss';

interface ChangeLangMenuProps {
    style?: React.CSSProperties;
    wrapperClassName?: string;
    buttonClassName?: string;
}

export default function ChangeLangMenu({ style, wrapperClassName, buttonClassName }: ChangeLangMenuProps) {
    const { t, i18n } = useTranslation();
    const langMenu = useRef<any>(null);
    const currentLanguage = i18n.language;

    const changeLanguage = (lng: string) => {
        i18n.changeLanguage(lng);
    };

    const sorted_languages = useMemo(() => {
        const annotated = available_languages.map((lang) => ({
            ...lang,
            isCurrent: lang.code === currentLanguage
        }));
        return [
            ...annotated.filter(lang => lang.isCurrent),
            ...annotated.filter(lang => !lang.isCurrent)
        ]
    }, [currentLanguage]);

    const languageOptions = sorted_languages.map((lang) => ({
        label: lang.name,
        icon: <img src={`https://flagcdn.com/w20/${lang.flag}.png`} srcSet={`https://flagcdn.com/w40/${lang.flag}.png 2x`} alt={lang.code} width="20" className="mr-2" />,
        command: () => changeLanguage(lang.code),
        className: lang.isCurrent ? 'current-language' : ''
    }));

    return (
        <span style={style} className={wrapperClassName}>
            <Menu model={languageOptions} popup ref={langMenu} className="language-menu-scroll"/>
            <button type="button" className={buttonClassName} onClick={(e) => langMenu.current.toggle(e)}>
                <i className="pi pi-globe"></i>
                <span>{t('Language')}</span>
            </button>
        </span>
    );
}
