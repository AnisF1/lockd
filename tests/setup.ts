// Tes mesin (kebijakan, sesi, kartu, darurat) selalu memakai profil IELTS yang tetap, supaya hasilnya tidak
// bergantung pada profil app ini. Profil app ini sendiri diperiksa di tests/profile.test.ts.
// Pengaman: tes tidak pernah boleh menulis ke data app sungguhan di laptop ini.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import base from './fixtures/ielts/profil.json'
import content from './fixtures/ielts/konten.json'
import { normalizeProfile } from '../src/shared/profileCore'
process.env.APPDATA = mkdtempSync(join(tmpdir(), 'fortress-appdata-'))
;(globalThis as Record<string, unknown>).__FORTRESS_PROFILE__ = normalizeProfile(base, content)
