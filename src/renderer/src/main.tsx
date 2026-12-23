import { initI18n } from '../../shared/i18n'

// Bahasa dipasang SEBELUM modul lain dimuat: banyak teks dibuat saat modulnya dimuat. Kamus Inggris hanya diunduh
// (dan memakai memori) bila app memang dipakai dalam bahasa Inggris.
const lang = window.fortress.lang === 'en' ? 'en' : 'id'
document.documentElement.lang = lang
if (lang === 'en') initI18n('en', (await import('../../shared/i18n/en')).EN)
await import('./boot')
