import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import HttpBackend from 'i18next-http-backend';
import LanguageDetector from 'i18next-browser-languagedetector';

i18n.use(HttpBackend) // load translation files
    .use(LanguageDetector) // detect user language
    .use(initReactI18next) // bind react-i18next to i18n
    .init({
        fallbackLng: 'en',
        debug: false,
        interpolation: {
            escapeValue: false // React already escapes
        },
        backend: {
            loadPath: '/locales/{{lng}}/translation.json'
        }
    });

export default i18n;
