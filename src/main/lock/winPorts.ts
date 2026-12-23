import { execFile, spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { tmpdir, userInfo } from 'node:os'
import { join } from 'node:path'
import type { RegType, RegValue, SystemPorts } from './ports'

// Implementasi nyata port sistem. Hanya memakai alat bawaan Windows (reg.exe, schtasks.exe)
// dan helper kita sendiri. Tidak ada yang butuh hak admin: semua di HKCU / task milik user.

const SYS = process.env.SystemRoot || 'C:\\Windows'
const REG = join(SYS, 'System32', 'reg.exe')
const SCHTASKS = join(SYS, 'System32', 'schtasks.exe')
const TASKLIST = join(SYS, 'System32', 'tasklist.exe')

interface Run {
  code: number
  stdout: string
  stderr: string
}

function run(file: string, args: string[], timeout = 15000): Promise<Run> {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout, encoding: 'utf8' }, (err, stdout, stderr) => {
      const code = err ? (typeof (err as NodeJS.ErrnoException & { code?: unknown }).code === 'number' ? Number((err as { code: number }).code) : 1) : 0
      resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') })
    })
  })
}

const VALUE_RE = /^\s{4}(.+?)\s{4}(REG_\w+)\s{4}?(.*)$/

export function parseRegQuery(out: string): Array<{ name: string; type: string; data: string }> {
  const vals: Array<{ name: string; type: string; data: string }> = []
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(VALUE_RE)
    if (m) vals.push({ name: m[1], type: m[2], data: m[3] ?? '' })
  }
  return vals
}

function normalize(type: string, data: string): string {
  if (type === 'REG_DWORD') return String(parseInt(data, data.startsWith('0x') ? 16 : 10))
  return data
}

export function createWinPorts(helperExe: string): SystemPorts {
  return {
    registry: {
      async keyExists(key) {
        return (await run(REG, ['query', key])).code === 0
      },
      async read(key, name) {
        const r = await run(REG, ['query', key, '/v', name])
        if (r.code !== 0) return null
        const v = parseRegQuery(r.stdout).find((x) => x.name.toLowerCase() === name.toLowerCase())
        if (!v) return null
        return { type: v.type as RegType, data: normalize(v.type, v.data) }
      },
      async write(key, name, value: RegValue) {
        const r = await run(REG, ['add', key, '/v', name, '/t', value.type, '/d', value.data, '/f'])
        if (r.code !== 0) throw new Error(`reg add ${name} gagal: ${r.stderr || r.stdout}`)
      },
      async remove(key, name) {
        await run(REG, ['delete', key, '/v', name, '/f'])
      },
      async removeKeyIfEmpty(key) {
        const r = await run(REG, ['query', key])
        if (r.code !== 0) return
        const lines = r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
        // Baris pertama = nama key itu sendiri. Ada baris lain = masih ada value/subkey.
        if (lines.length <= 1) await run(REG, ['delete', key, '/f'])
      }
    },
    shell: {
      async explorerRunning() {
        const r = await run(TASKLIST, ['/fi', 'imagename eq explorer.exe', '/fo', 'csv', '/nh'])
        return /explorer\.exe/i.test(r.stdout)
      },
      async startExplorer() {
        spawn(join(SYS, 'explorer.exe'), [], { detached: true, stdio: 'ignore', windowsHide: false }).unref()
        await new Promise((r) => setTimeout(r, 2500))
      },
      async setTaskbarVisible(visible) {
        await run(helperExe, ['taskbar', visible ? 'show' : 'hide'])
      },
      async taskbarVisible() {
        const r = await run(helperExe, ['taskbar', 'status'])
        try {
          return JSON.parse(r.stdout.trim()).visible === true
        } catch {
          return true
        }
      }
    },
    tasks: {
      async exists(name) {
        return (await run(SCHTASKS, ['/query', '/tn', name])).code === 0
      },
      async create(name, command) {
        // 1) Cara standar. Pada akun non-admin pemicu ONLOGON sering ditolak.
        const a = await run(SCHTASKS, ['/create', '/tn', name, '/tr', command, '/sc', 'onlogon', '/rl', 'limited', '/f'])
        if (a.code === 0) return { ok: true }
        // 2) XML dengan LogonTrigger khusus user ini (tidak butuh admin di banyak konfigurasi).
        const user = `${process.env.USERDOMAIN ?? ''}\\${userInfo().username}`
        const exeMatch = command.match(/^"([^"]+)"\s*(.*)$/)
        const exe = exeMatch ? exeMatch[1] : command
        const args = exeMatch ? exeMatch[2] : ''
        const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
        const xml = `<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <Triggers><LogonTrigger><Enabled>true</Enabled><UserId>${esc(user)}</UserId></LogonTrigger></Triggers>
  <Principals><Principal id="Author"><UserId>${esc(user)}</UserId><LogonType>InteractiveToken</LogonType><RunLevel>LeastPrivilege</RunLevel></Principal></Principals>
  <Settings><MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy><DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries><StopIfGoingOnBatteries>false</StopIfGoingOnBatteries><ExecutionTimeLimit>PT0S</ExecutionTimeLimit><Enabled>true</Enabled></Settings>
  <Actions Context="Author"><Exec><Command>${esc(exe)}</Command><Arguments>${esc(args)}</Arguments></Exec></Actions>
</Task>`
        const file = join(tmpdir(), `fortress-task-${process.pid}.xml`)
        writeFileSync(file, '\ufeff' + xml, 'utf16le')
        const b = await run(SCHTASKS, ['/create', '/tn', name, '/xml', file, '/f'])
        if (b.code === 0) return { ok: true }
        return { ok: false, error: (b.stderr || b.stdout || a.stderr || a.stdout).trim() }
      },
      async remove(name) {
        await run(SCHTASKS, ['/delete', '/tn', name, '/f'])
      }
    }
  }
}
