const fs = require('fs');
const axios = require('axios');
const path = require('path');

const EN_PATH = path.join(__dirname, 'en/translation.json');
const VI_PATH = path.join(__dirname, 'vi/translation.json');
const API_URL = 'http://localhost:5000/translate';

const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function translateLibre(text: string, from?: string, lang?: string): Promise<string> {
    try {
        const res = await axios.post(
            API_URL,
            {
                q: text,
                source: from || 'auto',
                target: lang || 'vi',
                format: 'text'
            },
            {
                headers: { 'Content-Type': 'application/json' }
            }
        );
        return res.data.translatedText;
    } catch (err) {
        console.error(`Error translating "${text}":`, (err as Error).message);
        return text;
    }
}

async function add_missing_translation() {
    const en: Record<string, string> = JSON.parse(fs.readFileSync(EN_PATH, 'utf-8'));
    const vi: Record<string, string> = fs.existsSync(VI_PATH) ? JSON.parse(fs.readFileSync(VI_PATH, 'utf-8')) : {};

    const output = { ...vi };
    const untranslated = Object.entries(en).filter(([key, _]) => !vi[key] || vi[key].trim() === '');

    console.log(`Found ${untranslated.length} untranslated strings.`);

    for (const [key, _] of untranslated) {
        const translated = await translateLibre(key, 'en', 'vi');
        output[key] = translated;
        console.log(`"${key}" → "${translated}"`);
        await delay(300); // Rate limit
    }

    fs.writeFileSync(VI_PATH, JSON.stringify(output, null, 2), 'utf-8');
    console.log('Vietnamese translation file updated.');

    const en_output = { ...en };
    const en_untranslated = Object.entries(en).filter(([key, _]) => !en[key] || en[key].trim() === '');

    console.log(`Found ${en_untranslated.length} EN untranslated strings.`);

    for (const [key, _] of en_untranslated) {
        const translated = await translateLibre(key, 'vi', 'en');
        en_output[key] = translated;
        console.log(`"${key}" → "${translated}"`);
        await delay(300); // Rate limit
    }

    fs.writeFileSync(EN_PATH, JSON.stringify(en_output, null, 2), 'utf-8');
    console.log('EN translation file updated.');
}

add_missing_translation();

