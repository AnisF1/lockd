// Data contoh yang sama untuk demo web, uji tampilan, dan foto layar (scripts/demo/lib.mjs). Tanpa impor, supaya bisa
// dipakai Node langsung.
type Lang = 'id' | 'en'
type Panggil = (ch: string, ...a: unknown[]) => unknown
interface Profil {
  subjects: Array<{ id: string; scored: boolean; scoreMax?: number | null; errorCategories: readonly string[] }>
  score: { max: number; step: number }
}
interface Db {
  prepare(sql: string): { run(...p: Array<string | number | null>): unknown }
}

const CONTOH = {
  id: {
    salah: [
      ['Kuis statistika bab 4', 'p-value adalah peluang H₀ benar', 'peluang data seekstrem ini bila H₀ benar', 'Definisi dihafal terbalik', 'p-value dihitung dengan menganggap H₀ benar'],
      ['Latihan bab 3 no. 12', 'Elastisitas −0,4 disebut elastis', 'inelastis', 'Lupa memakai nilai mutlak', '|E| < 1 berarti inelastis'],
      ['Kartu istilah', 'Spaced repetition = belajar lama sekaligus', 'mengulang dengan jarak yang makin panjang', 'Tertukar dengan cramming', 'Spaced = jaraknya makin panjang'],
      ['Tryout 2 no. 27', 'Turunan x² adalah x', '2x', 'Terburu-buru', 'Pangkat turun jadi pengali'],
      ['Latihan bab 3 no. 15', '∫ 2x dx = 2x²', 'x² + C', 'Lupa membagi dan lupa C', 'Integral tak tentu selalu diakhiri + C'],
      ['Kuis statistika bab 4', 'Korelasi 0,9 berarti sebab-akibat', 'hanya hubungan yang kuat', 'Menyimpulkan terlalu jauh', 'Korelasi bukan sebab-akibat']
    ],
    skor: ['Kuis bab 2', 'Tryout 1', 'Tryout 2'],
    kartu: ['Statistika', 'Kesalahan tipe I', 'Menolak H₀ padahal H₀ benar', 'Alarm berbunyi padahal tidak ada kebakaran'],
    tulisan: ['Kenapa jeda membuat belajar lebih awet', 'Otak memperkuat ingatan saat kita berhenti sebentar, bukan saat kita memaksakan satu jam lagi.\n\nKarena itu jadwal yang pendek tetapi berulang mengalahkan satu malam penuh menjelang ujian.'],
    judulCatatan: 'Catatan cepat',
    catatan: 'Besok: ulang rumus elastisitas, lalu 20 soal bab 4.',
    tugas: ['Kerjakan 20 soal bab 3', 'Rangkum materi minggu ini', 'Kirim draf proyek', 'Hafalkan 30 istilah', 'Rapikan catatan']
  },
  en: {
    salah: [
      ['Statistics quiz, chapter 4', 'The p-value is the chance that H₀ is true', 'the chance of data this extreme if H₀ is true', 'Learned the definition backwards', 'The p-value assumes H₀ is true'],
      ['Chapter 3 drill, no. 12', 'An elasticity of −0.4 is elastic', 'inelastic', 'Forgot to use the absolute value', '|E| < 1 means inelastic'],
      ['Term cards', 'Spaced repetition = one long study session', 'reviewing at longer and longer intervals', 'Mixed up with cramming', 'Spaced = the gaps keep growing'],
      ['Mock test 2, no. 27', 'The derivative of x² is x', '2x', 'Rushed', 'The power comes down as a multiplier'],
      ['Chapter 3 drill, no. 15', '∫ 2x dx = 2x²', 'x² + C', 'Forgot to divide and forgot C', 'Indefinite integrals always end with + C'],
      ['Statistics quiz, chapter 4', 'A correlation of 0.9 proves causation', 'only a strong relationship', 'Jumped to a conclusion', 'Correlation is not causation']
    ],
    skor: ['Chapter 2 quiz', 'Mock test 1', 'Mock test 2'],
    kartu: ['Statistics', 'Type I error', 'Rejecting H₀ when H₀ is true', 'The alarm rings but there is no fire'],
    tulisan: ['Why breaks make learning last', 'The brain strengthens memories while we pause, not while we force one more hour.\n\nThat is why a short but repeated schedule beats one full night before the exam.'],
    judulCatatan: 'Quick note',
    catatan: 'Tomorrow: review the elasticity formula, then 20 questions from chapter 4.',
    tugas: ['Do 20 questions from chapter 3', 'Summarise this week', 'Send the project draft', 'Memorise 30 terms', 'Tidy up my notes']
  }
}

const tanggal = (d: number): string => {
  const x = new Date(Date.now() - d * 864e5)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

/** Kesalahan, skor, kartu, catatan, tugas, dan tanggal ujian, lewat kanal yang sama dengan pengguna. */
export async function isiContoh(inv: Panggil, profil: Profil, lang: Lang, kategori?: string): Promise<void> {
  const c = CONTOH[lang]
  const s3 = profil.subjects.slice(0, 3)
  for (const [i, [source, mine, right, why, rule]] of c.salah.entries()) {
    const s = s3[i % s3.length]
    await inv('study:mistake-add', { day: tanggal(i), skill: s.id, category: kategori ?? s.errorCategories[i % 2] ?? s.errorCategories[0], source, mine, right, why, rule })
  }
  const { max, step } = profil.score
  for (const [i, s] of profil.subjects.filter((x) => x.scored).entries())
    for (const k of [0, 1, 2]) await inv('study:score-add', { skill: s.id, band: Math.min(s.scoreMax ?? max, Math.round(((s.scoreMax ?? max) * (0.6 + 0.05 * k + 0.02 * i)) / step) * step), day: tanggal(20 - k * 7), source: c.skor[k], note: '' })
  await inv('settings:update', 'testDate', tanggal(-10))
  await inv('study:card-add', { topic: c.kartu[0], front: c.kartu[1], back: c.kartu[2], ex: c.kartu[3] })
  await inv('notes:save', 'writing:1700000000000', c.tulisan[0], c.tulisan[1])
  await inv('notes:save', 'catatan:1', c.judulCatatan, c.catatan)
  for (const [i, [s, d]] of ([[0, 0], [1, 1], [3, -1], [2, 5], [0, null]] as Array<[number, number | null]>).entries())
    await inv('task:add', { title: c.tugas[i], subject: profil.subjects[s % profil.subjects.length].id, due: d == null ? null : tanggal(-d) })
}

/**
 * Riwayat belajar ±10 minggu, langsung ke tabelnya. Angkanya tetap, jadi foto layar selalu sama.
 * `riwayat` mencatat sesi ke riwayat berantai (hash-chain).
 */
export function isiRiwayat(db: Db, profil: Profil, riwayat: (type: string, payload: Record<string, unknown>, ts: number) => void): void {
  const daily = db.prepare('INSERT OR REPLACE INTO daily (day, skill, ms) VALUES (?, ?, ?)')
  const act = db.prepare('INSERT OR REPLACE INTO activity (day, kind, n, xp) VALUES (?, ?, ?, ?)')
  const ids = profil.subjects.map((s) => s.id)
  const pola = [42, 75, 60, 0, 95, 50, 80, 65, 30, 110, 55, 70, 0, 45, 90, 60, 35, 85, 50, 75, 40, 65, 100, 55]
  for (let d = 70; d >= 0; d--) {
    const m = d === 0 ? 38 : d <= 11 ? Math.max(35, pola[d % pola.length]) : Math.round(pola[(d * 7) % pola.length] * (1 - d / 160))
    if (!m) continue
    const day = tanggal(d)
    daily.run(day, ids[d % ids.length], Math.round(m * 0.65) * 60_000)
    daily.run(day, ids[(d + 1) % ids.length], Math.round(m * 0.35) * 60_000)
    act.run(day, 'card', 14 + (d % 9), 14 + (d % 9))
    act.run(day, 'right', 10 + (d % 7), 10 + (d % 7))
    if (d % 2 === 0) act.run(day, 'round', 1, 15)
    if (d % 5 === 0) act.run(day, 'combo', 6 + (d % 6), 0)
    if (d % 4 === 0) act.run(day, 'note', 1, 10)
    if (d % 3 === 0) act.run(day, 'task', 1, 5)
    if (d % 6 === 0) act.run(day, 'material', 1, 5)
  }
  const ses = db.prepare("INSERT INTO sessions (id, created_at, started_at, ended_at, status, plan, planned_minutes, elapsed_ms, clean_shutdown) VALUES (?, ?, ?, ?, 'exited', ?, ?, ?, 1)")
  for (const [i, [d, m]] of [[33, 90], [26, 120], [19, 90], [12, 120], [8, 180], [5, 90], [3, 120], [1, 90]].entries()) {
    const at = new Date(tanggal(d) + 'T19:00:00').getTime()
    const id = i + 1
    ses.run(id, at, at, at + m * 60_000, JSON.stringify({ preset: 'pomodoro', blocks: [{ kind: 'study', minutes: m, skill: ids[0] }], goals: [] }), m, m * 60_000)
    riwayat('session_started', { sessionId: id, plannedMinutes: m, preset: 'pomodoro', blocks: 1, dev: false }, at)
    riwayat('session_completed', { sessionId: id, plannedMinutes: m, totalMinutes: m }, at + m * 60_000)
    riwayat('session_exited', { sessionId: id }, at + m * 60_000 + 20_000)
  }
}
