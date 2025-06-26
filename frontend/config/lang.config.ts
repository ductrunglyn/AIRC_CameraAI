export const available_languages: { code: string, name: string, flag: string }[] = [
  { code: 'en', name: 'English', flag: 'gb' },       // UK flag (for English)
  { code: 'ar', name: 'العربية', flag: 'sa' },        // Saudi Arabia
  { code: 'az', name: 'Azərbaycan dili', flag: 'az' },
  { code: 'bg', name: 'Български', flag: 'bg' },
  { code: 'bn', name: 'বাংলা', flag: 'bd' },          // Bangladesh
  { code: 'ca', name: 'Català', flag: 'es' },         // Spain (or use Catalonia flag if custom)
  { code: 'cs', name: 'Čeština', flag: 'cz' },
  { code: 'da', name: 'Dansk', flag: 'dk' },
  { code: 'de', name: 'Deutsch', flag: 'de' },
  { code: 'el', name: 'Ελληνικά', flag: 'gr' },
  { code: 'eo', name: 'Esperanto', flag: 'un' },      // No country—use custom or "un" (UN flag as placeholder)
  { code: 'es', name: 'Español', flag: 'es' },
  { code: 'et', name: 'Eesti', flag: 'ee' },
  { code: 'eu', name: 'Euskara', flag: 'es' },        // Basque—Spain (or Basque flag if custom)
  { code: 'fa', name: 'فارسی', flag: 'ir' },
  { code: 'fi', name: 'Suomi', flag: 'fi' },
  { code: 'fr', name: 'Français', flag: 'fr' },
  { code: 'ga', name: 'Gaeilge', flag: 'ie' },        // Ireland
  { code: 'gl', name: 'Galego', flag: 'es' },         // Galicia—Spain
  { code: 'he', name: 'עברית', flag: 'il' },
  { code: 'hi', name: 'हिन्दी', flag: 'in' },
  { code: 'hu', name: 'Magyar', flag: 'hu' },
  { code: 'id', name: 'Bahasa Indonesia', flag: 'id' },
  { code: 'it', name: 'Italiano', flag: 'it' },
  { code: 'ja', name: '日本語', flag: 'jp' },
  { code: 'ko', name: '한국어', flag: 'kr' },
  { code: 'lt', name: 'Lietuvių', flag: 'lt' },
  { code: 'lv', name: 'Latviešu', flag: 'lv' },
  { code: 'ms', name: 'Bahasa Melayu', flag: 'my' },  // Malaysia
  { code: 'nb', name: 'Norsk Bokmål', flag: 'no' },   // Norway
  { code: 'nl', name: 'Nederlands', flag: 'nl' },
  { code: 'pl', name: 'Polski', flag: 'pl' },
  { code: 'pb', name: 'Português (BR)', flag: 'br' }, // Brazil
  { code: 'pt', name: 'Português', flag: 'pt' },      // Portugal
  { code: 'ro', name: 'Română', flag: 'ro' },
  { code: 'ru', name: 'Русский', flag: 'ru' },
  { code: 'sk', name: 'Slovenčina', flag: 'sk' },
  { code: 'sl', name: 'Slovenščina', flag: 'si' },
  { code: 'sq', name: 'Shqip', flag: 'al' },          // Albania
  { code: 'sv', name: 'Svenska', flag: 'se' },
  { code: 'th', name: 'ภาษาไทย', flag: 'th' },
  { code: 'tl', name: 'Tagalog', flag: 'ph' },        // Philippines
  { code: 'tr', name: 'Türkçe', flag: 'tr' },
  { code: 'uk', name: 'Українська', flag: 'ua' },
  { code: 'ur', name: 'اردو', flag: 'pk' },           // Pakistan
  { code: 'vi', name: 'Tiếng Việt', flag: 'vn' },
  { code: 'zh', name: '中文 (简体)', flag: 'cn' },      // China (Simplified)
  { code: 'zt', name: '中文 (繁體)', flag: 'tw' }       // Taiwan (Traditional)
];

// console.log('Available languages:', available_languages.map(lang => `'${lang.code}'`).join(', '));