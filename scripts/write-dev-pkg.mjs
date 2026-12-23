// out-dev/package.json agar `electron out-dev` berjalan dengan nama app yang benar.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadProfile } from './profil.mjs'
const { app } = loadProfile()
const root = resolve(import.meta.dirname, '..')
const out = process.env.FORTRESS_OUT ?? 'out-dev'
writeFileSync(resolve(root, out, 'package.json'), JSON.stringify({ name: `${app.slug}-dev`, productName: `${app.name} (dev)`, version: JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version, main: 'main/index.js' }, null, 2))
console.log(`${out}/package.json ditulis`)
