const fs = require('fs');
const fs_extra = require('fs-extra');
const { Document: DocxDocument, Packer, Paragraph, TextRun } = require('docx');

const axios = require('axios');
const path = require('path');
const { available_languages } = require('../../config/lang.config.js');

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
    const vi_untranslated = Object.entries(en).filter(([key, _]) => !vi[key] || vi[key].trim() === '');

    console.log(`Found ${vi_untranslated.length} untranslated strings.`);

    for (const [key, _] of vi_untranslated) {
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
        // const translated = await translateLibre(key, 'vi', 'en');
        const translated = key;
        en_output[key] = translated;
        console.log(`"${key}" → "${translated}"`);
        await delay(300); // Rate limit
    }

    fs.writeFileSync(EN_PATH, JSON.stringify(en_output, null, 2), 'utf-8');
    console.log('EN translation file updated.');

    available_languages.forEach(async (lang: { code: string; name: string; flag: string }) => {
        if (lang.code === 'en' || lang.code === 'vi') return; // Skip EN and VI
        const langDir = path.resolve(__dirname, `${lang.code}`);
        const langFile = path.join(langDir, 'translation.json');

        // Ensure directory exists
        if (!fs.existsSync(langDir)) fs.mkdirSync(langDir, { recursive: true });
        // Load existing file or start empty
        let langData: Record<string, string> = {};
        if (fs.existsSync(langFile)) {
            langData = JSON.parse(fs.readFileSync(langFile, 'utf-8'));
        }

        const untranslated = Object.entries(langData).filter(([key, _]) => !langData[key] || langData[key].trim() === '');
        for (const [key, _] of untranslated) {
            const translated = await translateLibre(key, 'en', lang.code);
            langData[key] = translated;
            console.log(`"${key}" → "${translated}"`);
            await delay(300); // Rate limit
        }

        const en_untranslated = Object.entries(en).filter(([key, _]) => !langData[key] || langData[key].trim() === '');
        for (const [key, _] of en_untranslated) {
            const translated = await translateLibre(key, 'en', lang.code);
            langData[key] = translated;
            console.log(`"${key}" → "${translated}"`);
            await delay(300); // Rate limit
        }

        fs.writeFileSync(langFile, JSON.stringify(langData, null, 2), 'utf-8');
        console.log(`Updated ${langFile}`);
    });
}

async function exportKeysToDocx(outputPath: string) {
    const en: Record<string, string> = JSON.parse(fs.readFileSync(EN_PATH, 'utf-8'));
    const doc = new DocxDocument({
        sections: [
            {
                children: Object.keys(en).map(
                    (key) =>
                        new Paragraph({
                            children: [new TextRun(key)]
                        })
                )
            }
        ]
    });

    const buffer = await Packer.toBuffer(doc);
    fs_extra.writeFileSync(outputPath, buffer);
    console.log(`✅ Exported keys to ${outputPath}`);
}

async function importTranslationsFromDocx(translationPath: string, targetLangCode: string) {
    const docxParser = await import('mammoth'); // docx to plain text
    const translation = await docxParser.extractRawText({ path: translationPath });
    const translationLines = translation.value
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
    const en: Record<string, string> = JSON.parse(fs.readFileSync(EN_PATH, 'utf-8'));
    const en_keys = Object.keys(en);
    if (translationLines.length !== en_keys.length) {
        console.warn(`⚠️ Mismatch: ${translationLines.length} translations vs ${en_keys.length} keys`);
        console.warn(`❗ Import translations for ${targetLangCode} failed.`);
        return;
    }

    const translationMap: Record<string, string> = {};
    en_keys.forEach((key, index) => {
        translationMap[key] = translationLines[index] || '';
    });
    const langDir = path.join(__dirname, targetLangCode);
    const langFile = path.join(langDir, 'translation.json');
    if (!fs.existsSync(langDir)) fs.mkdirSync(langDir, { recursive: true });
    fs.writeFileSync(langFile, JSON.stringify(translationMap, null, 2), 'utf-8');
    console.log(`✅ Imported translations to ${langFile}`);
}

async function importAvailableTranslations() {
    available_languages.forEach(async (lang: { code: string; name: string; flag: string }) => {
        if (lang.code === 'en' || lang.code === 'vi') return; // Skip EN and VI
        const translationPath = path.join(__dirname, `translated_docx/${lang.code}.docx`);
        if (!fs.existsSync(translationPath)) {
            console.warn(`❗ Translation file not found for ${lang.code}: ${translationPath}`);
            return;
        }
        try {
            await importTranslationsFromDocx(translationPath, lang.code);
        } catch (err) {
            console.error(`❗ Error importing translations for ${lang.code}:`, (err as Error).message);
        }
    });
}

// add_missing_translation(); // Add missing translations using LibreTranslate API
// exportKeysToDocx(path.join(__dirname, 'translation_keys.docx')) // Export translation keys to DOCX file, then translate using GG Translate or other services
// importTranslationsFromDocx(path.join(__dirname, 'translated_docx/az.docx'), 'az'); // Import translations from DOCX
importAvailableTranslations(); // Import translations from available languages