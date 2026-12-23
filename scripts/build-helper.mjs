// Kompilasi helper C# dengan csc.exe bawaan .NET Framework (ada di semua Windows 10/11).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadProfile } from './profil.mjs'

const root = resolve(import.meta.dirname, '..')
const src = resolve(root, 'native/helper/FortressHelper.cs')
const out = resolve(root, `resources/bin/${loadProfile().app.slug}-helper.exe`)
const csc = `${process.env.WINDIR || 'C:\\Windows'}\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe`
if (!existsSync(csc)) throw new Error(`csc.exe tidak ditemukan: ${csc}`)
mkdirSync(resolve(root, 'resources/bin'), { recursive: true })
if (existsSync(out) && statSync(out).mtimeMs > statSync(src).mtimeMs && !process.argv.includes('--force')) {
  console.log('helper: sudah terbaru')
} else {
  execFileSync(csc, ['/nologo', '/optimize+', '/platform:x64', '/target:exe', `/out:${out}`, src], { stdio: 'inherit' })
  console.log('helper:', out)
}
