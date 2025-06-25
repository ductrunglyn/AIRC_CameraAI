'use client';

import { useEffect, useState } from 'react';
import i18n from 'i18next';
// import fs from 'fs';
import axios from 'axios';
// import path from 'path';

const runtimeCache: Record<string, string> = {};

const LIBRE_TRANSLATE_URL = 'http://localhost:5000/translate';

export function useDynamicTranslation(text: string, targetLang: string, sourceLang: string = 'en'): string {
    const [translated, setTranslated] = useState<string>(text);
    const cacheKey = `${text}|${sourceLang}|${targetLang}`;

    useEffect(() => {
        let active = true;

        // 1. Use original text as fallback while loading
        setTranslated(text);

        // 2. Check if translation exists in i18n (for hard-coded keys)
        if (i18n.exists(text, { lng: targetLang })) {
            setTranslated(i18n.t(text, { lng: targetLang }));
            return;
        }

        // 3. Check cache
        if (runtimeCache[cacheKey]) {
            setTranslated(runtimeCache[cacheKey]);
            return;
        }

        // 4. Fetch from LibreTranslate
        fetch(LIBRE_TRANSLATE_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ q: text, source: sourceLang, target: targetLang, format: 'text' })
        })
            .then(res => res.json())
            .then(data => {
                if (!active) return;
                if (data.translatedText) {
                    setTranslated(data.translatedText);
                    runtimeCache[cacheKey] = data.translatedText;
                    // Optionally: Add to i18n at runtime (not persisted)
                    // i18n.addResource(targetLang, 'translation', text, data.translatedText);
                }
            })
            .catch(() => {
                if (active) setTranslated(text); // fallback on error
            });

        // Cleanup in case component unmounts
        return () => { active = false; };
    }, [text, targetLang, sourceLang]);

    return translated;
}