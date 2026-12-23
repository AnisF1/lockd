import './gerak'

// Simulasi benteng di halaman utama web. Tanpa berkas ini halamannya tetap lengkap dan terbaca.

interface Data { jam: number[]; tahap: string[]; level: number[]; xpMenit: number; xpSesi: number; lang: 'id' | 'en'; teks: { hari: string; tahap: string; benteng: string } }
const $ = <T extends Element = HTMLElement>(id: string): T => document.getElementById(id) as unknown as T
const D = JSON.parse($('data').textContent!) as Data
const angka = new Intl.NumberFormat(D.lang === 'en' ? 'en-GB' : 'id-ID', { maximumFractionDigits: 0 })

// ---------- simulasi benteng ----------
const geser = $<HTMLInputElement>('s-geser')
const benteng = $<SVGSVGElement>('benteng')
const pilihan = [...document.querySelectorAll<HTMLButtonElement>('[data-menit]')]
let menit = 50
let tahap = -1
let animasi = 0

function gambar(hari: number): void {
  const jam = (hari * menit) / 60
  const xp = hari * (menit * D.xpMenit + D.xpSesi)
  const t = D.jam.filter((x) => jam >= x).length - 1
  $('s-hari').textContent = D.teks.hari.replace('{n}', String(hari))
  $('s-jam').textContent = angka.format(Math.floor(jam))
  $('s-xp').textContent = angka.format(xp)
  $('s-level').textContent = String(D.level.filter((x) => xp >= x).length)
  geser.style.setProperty('--isi', `calc(12px + (100% - 24px) * ${hari / 365})`)
  if (t === tahap) return
  // Tahap baru naik di atas tahap lama, jadi bentengnya terlihat tumbuh, bukan berkedip.
  const naik = tahap >= 0 && t > tahap
  tahap = t
  const baru = document.createElementNS('http://www.w3.org/2000/svg', 'use')
  baru.setAttribute('href', `#b${t}`)
  baru.setAttribute('width', '100%')
  baru.setAttribute('height', '100%')
  const lama = [...benteng.children]
  if (naik) {
    baru.setAttribute('class', 'baru')
    lama.slice(0, -1).forEach((x) => x.remove())
    baru.addEventListener('animationend', () => lama.at(-1)?.remove(), { once: true })
  } else lama.forEach((x) => x.remove())
  benteng.append(baru)
  benteng.setAttribute('aria-label', D.teks.benteng.replace('{n}', String(t + 1)).replace('{nama}', D.tahap[t]))
  $('s-tahap').textContent = D.teks.tahap.replace('{n}', String(t + 1))
  $('s-nama').textContent = D.tahap[t]
}
function tanda(): void {
  $('s-tanda').innerHTML = D.jam.map((h) => (h * 60) / menit).filter((x) => x > 0 && x <= 365).map((x) => `<i style="left:${((x / 365) * 100).toFixed(2)}%"></i>`).join('')
}
/** Putar harinya dari `dari` ke `ke`; berhenti begitu pengunjung memegang gesernya. */
function putar(dari: number, ke: number, lama: number): void {
  cancelAnimationFrame(animasi)
  const mulai = performance.now()
  const maju = (now: number): void => {
    const k = Math.min(1, Math.max(0, (now - mulai) / lama))
    const hari = Math.round(dari + (ke - dari) * (1 - (1 - k) ** 2))
    if (+geser.value !== hari || tahap < 0) {
      geser.value = String(hari)
      gambar(hari)
    }
    if (k < 1) animasi = requestAnimationFrame(maju)
  }
  animasi = requestAnimationFrame(maju)
}
geser.addEventListener('input', () => {
  cancelAnimationFrame(animasi)
  gambar(+geser.value)
})
for (const e of ['pointerdown', 'keydown']) geser.addEventListener(e, () => cancelAnimationFrame(animasi))
for (const b of pilihan)
  b.addEventListener('click', () => {
    menit = +b.dataset.menit!
    pilihan.forEach((x) => x.setAttribute('aria-pressed', String(x === b)))
    tanda()
    putar(0, Math.max(+geser.value, 120), 2600)
  })
const TUJUAN = +geser.defaultValue
geser.value = '0'
gambar(0)
document.documentElement.classList.add('siap')
// Di HP panelnya ada di bawah: baru diputar saat terlihat, setelah panelnya selesai masuk.
new IntersectionObserver((es, o) => {
  if (!es.some((e) => e.isIntersecting)) return
  o.disconnect()
  setTimeout(() => +geser.value === 0 && putar(0, TUJUAN, 5200), 1200)
}, { threshold: 0.35 }).observe($('simulasi'))
