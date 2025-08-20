#!/usr/bin/env ts-node

const fs = require('fs');
const fs_extra = require('fs-extra');
const { Document: DocxDocument, Packer, Paragraph, TextRun } = require('docx');

const axios = require('axios');
const path = require('path');
const { Command } = require('commander');
const { available_languages } = require('../../config/lang.config.js');
const { translate } = require('@vitalets/google-translate-api'); // Using Google Translate API for translation

const EN_PATH = path.join(__dirname, 'en/translation.json');
const VI_PATH = path.join(__dirname, 'vi/translation.json');
const API_URL = 'http://localhost:5000/translate';

const delay = (ms: number) => new Promise((res) => setTimeout(res, ms));

async function translateLibre(text: string, from?: string, to?: string): Promise<string> {
    try {
        const res = await axios.post(
            API_URL,
            {
                q: text,
                source: from || 'auto',
                target: to || 'vi',
                format: 'text'
            },
            {
                headers: { 'Content-Type': 'application/json' }
            }
        );
        return res.data.translatedText;
    } catch (err) {
        console.error(`Error translating "${text}":`, (err as Error).message);
        return '';
    }
}

async function translateGoogle(text: string, from?: string, to?: string): Promise<string> {
    try {
        const res = await translate(text, { from: from || 'auto', to: to || 'vi' });
        return res.text;
    } catch (err) {
        console.error(`Error translating "${text}":`, (err as Error).message);
        return '';
    }
}

async function add_missing_translation(mode: string = 'libre') {
    const en: Record<string, string> = JSON.parse(fs.readFileSync(EN_PATH, 'utf-8'));
    const vi: Record<string, string> = fs.existsSync(VI_PATH) ? JSON.parse(fs.readFileSync(VI_PATH, 'utf-8')) : {};

    const output = { ...vi };
    const vi_untranslated = Object.entries(en).filter(([key, _]) => !vi[key] || vi[key].trim() === '');

    console.log(`Found ${vi_untranslated.length} untranslated strings.`);

    for (const [key, _] of vi_untranslated) {
        let translated: string = '';
        if (mode === 'google') {
            translated = await translateGoogle(key, 'en', 'vi');
        } else {
            translated = await translateLibre(key, 'en', 'vi');
        }
        output[key] = translated;
        console.log(`"${key}" → "${translated}"`);
        await delay(300); // Rate limit
    }

    fs.writeFileSync(VI_PATH, JSON.stringify(output, null, 2), 'utf-8');
    console.log('Vietnamese translation file updated.');

    const en_output = { ...en };
    const enUntranslated = Object.entries(en).filter(([key, _]) => !en[key] || en[key].trim() === '');

    console.log(`Found ${enUntranslated.length} EN untranslated strings.`);

    for (const [key, _] of enUntranslated) {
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
            let translated: string = '';
            if (mode === 'google') {
                translated = await translateGoogle(key, 'en', lang.code);
            } else {
                translated = await translateLibre(key, 'en', lang.code);
            }
            langData[key] = translated;
            console.log(`"${key}" → "${translated}"`);
            await delay(300); // Rate limit
        }

        const enUntranslated = Object.entries(en).filter(([key, _]) => !langData[key] || langData[key].trim() === '');
        for (const [key, _] of enUntranslated) {
            const translated = await translateLibre(key, 'en', lang.code);
            langData[key] = translated;
            console.log(`"${key}" → "${translated}"`);
            await delay(300); // Rate limit
        }

        fs.writeFileSync(langFile, JSON.stringify(langData, null, 2), 'utf-8');
        console.log(`Updated ${langFile}`);
    });
}

async function exportAllKeysToDocx(outputPath: string) {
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

async function exportMissingTranslationsToDocx(langCode: string, outputPath: string) {
    const langDir = path.join(__dirname, langCode);
    const langFile = path.join(langDir, 'translation.json');
    if (!fs.existsSync(langFile)) {
        console.warn(`❗ Translation file not found for ${langCode}: ${langFile}`);
        return;
    }

    const translations: Record<string, string> = JSON.parse(fs.readFileSync(langFile, 'utf-8'));
    const en: Record<string, string> = JSON.parse(fs.readFileSync(EN_PATH, 'utf-8'));

    const missingTranslations = Object.entries(en).filter(([key, _]) => !translations[key] || translations[key].trim() === '');

    if (missingTranslations.length === 0) {
        console.log(`✅ No missing translations for ${langCode}`);
        return;
    }

    const doc = new DocxDocument({
        sections: [
            {
                children: missingTranslations.map(
                    ([key, _]) =>
                        new Paragraph({
                            children: [new TextRun(key)]
                        })
                )
            }
        ]
    });

    const buffer = await Packer.toBuffer(doc);
    fs_extra.writeFileSync(outputPath, buffer);
    console.log(`✅ Exported missing translations for ${langCode} to ${outputPath}`);
}

async function importTranslationsFromDocx(keysPath: string, translationPath: string, targetLangCode: string, mode: 'default' | 'override' | 'replace' = 'default') {
    const docxParser = await import('mammoth'); // docx to plain text
    const keys = await docxParser.extractRawText({ path: keysPath });
    const keysLines = keys.value
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
    const translation = await docxParser.extractRawText({ path: translationPath });
    const translationLines = translation.value
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);

    const translationMap: Record<string, string> = {};
    keysLines.forEach((key, index) => {
        translationMap[key] = translationLines[index];
    });
    const langDir = path.join(__dirname, targetLangCode);
    const langFile = path.join(langDir, 'translation.json');
    if (!fs.existsSync(langDir)) fs.mkdirSync(langDir, { recursive: true });
    const currentTranslations: Record<string, string> = fs.existsSync(langFile) ? JSON.parse(fs.readFileSync(langFile, 'utf-8')) : {};
    const en: Record<string, string> = JSON.parse(fs.readFileSync(EN_PATH, 'utf-8'));
    const enKeys = Object.keys(en);
    let merged: Record<string, string> = {};
    if (mode === 'replace') {
        // Replace all translations
        if (translationLines.length !== enKeys.length) {
            console.warn(`⚠️ Mismatch: ${translationLines.length} translations vs ${enKeys.length} keys`);
            console.warn(`❗ Import translations for ${targetLangCode} failed.`);
            return;
        }
        merged = translationMap;
    } else if (mode === 'override') {
        // Override existing translations
        merged = { ...currentTranslations, ...translationMap };
    } else if (mode === 'default') {
        // Default mode: only add new translations
        merged = { ...currentTranslations };
        for (const key of enKeys) {
            if (!currentTranslations[key] || currentTranslations[key].trim() === '') {
                merged[key] = translationMap[key];
            }
        }
    }
    fs.writeFileSync(langFile, JSON.stringify(merged, null, 2), 'utf-8');
    console.log(`✅ Imported translations (${mode}) to ${langFile}`);
}

async function importAvailableTranslations(keysPath: string, mode: 'default' | 'override' | 'replace' = 'default') {
    available_languages.forEach(async (lang: { code: string; name: string; flag: string }) => {
        if (lang.code === 'en' || lang.code === 'vi') return; // Skip EN and VI
        const translationPath = path.join(__dirname, `translated_docx/${lang.code}.docx`);
        if (!fs.existsSync(translationPath)) {
            console.warn(`❗ Translation file not found for ${lang.code}: ${translationPath}`);
            return;
        }
        try {
            await importTranslationsFromDocx(keysPath, translationPath, lang.code, mode);
        } catch (err) {
            console.error(`❗ Error importing translations for ${lang.code}:`, (err as Error).message);
        }
    });
}

// add_missing_translation(); // Add missing translations using LibreTranslate API
// exportAllKeysToDocx(path.join(__dirname, 'translation_keys.docx')) // Export translation keys to DOCX file, then translate using GG Translate or other services
// importTranslationsFromDocx(path.join(__dirname, 'translated_docx/az.docx'), 'az'); // Import translations from DOCX
// importAvailableTranslations(); // Import translations from available languages

// CLI Setup
const program = new Command();

program.name('translate').description('Manage locale translations via CLI').version('1.0.0');

program.command('add-missing [mode]').description('Add missing translations for all languages using LibreTranslate API').action(add_missing_translation);

program.command('export-all-keys <outputPath>').description('Export all EN keys to a DOCX file').action(exportAllKeysToDocx);

program.command('export-missing-keys <langCode> <outputPath>').description('Export missing keys for a language to DOCX').action(exportMissingTranslationsToDocx);

program
    .command('import-docx <keysPath> <translationPath> <langCode> [mode]')
    .description('Import translations from a DOCX into a given language')
    .action((keysPath: string, translationPath: string, langCode: string, mode: 'default' | 'override' | 'replace' = 'default') => importTranslationsFromDocx(keysPath, translationPath, langCode, mode as any));

program
    .command('import-all <keysPath> [mode]')
    .description('Import all available translations from docx directory')
    .action((keysPath: string, mode: 'default' | 'override' | 'replace' = 'default') => importAvailableTranslations(keysPath, mode as any));

program.parse(process.argv);
