// Gerakan yang dipakai halaman utama dan halaman cara pasang.

/** Animasi dimatikan di Windows: gerakannya diperpendek di utama.css, dan yang mengikuti guliran tidak dipakai. */
const TENANG = matchMedia('(prefers-reduced-motion: reduce)').matches
;(window as unknown as { __jalan: boolean }).__jalan = true
const angka = new Intl.NumberFormat(document.documentElement.lang === 'en' ? 'en-GB' : 'id-ID', { maximumFractionDigits: 0 })

// ---------- muncul saat digulir (gerakannya ditulis di utama.css) ----------
/** Angka menghitung naik sampai nilai aslinya. */
function hitung(el: HTMLElement, tunda: number): void {
  const n = +el.dataset.hitung!
  const mulai = performance.now() + tunda * 1000
  const maju = (now: number): void => {
    const k = Math.min(1, Math.max(0, (now - mulai) / 1500))
    el.textContent = angka.format(Math.round(n * (1 - (1 - k) ** 4)))
    if (k < 1) requestAnimationFrame(maju)
  }
  requestAnimationFrame(maju)
}
/** Yang belum tampil, urut dari atas halaman. */
const sisa = [...document.querySelectorAll<HTMLElement>('[data-m]')]
const tampilkan = (el: HTMLElement, tunda: number): void => {
  io.unobserve(el)
  el.style.setProperty('--d', `${tunda.toFixed(2)}s`)
  el.classList.add('tampak')
  el.querySelectorAll<HTMLElement>('[data-hitung]').forEach((x) => hitung(x, tunda + 0.1))
  // Setelah selesai, tandanya dilepas supaya transisi milik elemen itu sendiri (mis. hover) berlaku lagi.
  setTimeout(() => {
    el.removeAttribute('data-m')
    el.classList.remove('tampak')
  }, tunda * 1000 + 2100)
}
const io = new IntersectionObserver((es) => {
  const lihat = es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
  if (!lihat.length) return
  const baru = lihat.map((e) => e.target as HTMLElement)
  baru.forEach((el, k) => tampilkan(el, Math.min(k, 9) * 0.085))
  // Yang terlewat karena digulir cepat atau lewat tautan menu langsung tampil, supaya tidak ada bagian kosong di atas.
  const batas = Math.max(...baru.map((el) => sisa.indexOf(el)))
  sisa.splice(0, batas + 1).forEach((el) => baru.includes(el) || tampilkan(el, 0))
}, { rootMargin: '0px 0px -8% 0px' })
sisa.forEach((el) => io.observe(el))

// Setelah halamannya selesai dimuat, foto di bawah ikut diambil, supaya sudah siap saat kartunya muncul.
addEventListener('load', () => setTimeout(() => document.querySelectorAll<HTMLImageElement>('img[loading=lazy]').forEach((x) => (x.loading = 'eager')), 1500))

const lihatJalan = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('istirahat', !e.isIntersecting)))
document.querySelectorAll('.pita, .gulir').forEach((el) => lihatJalan.observe(el))

// ---------- cahaya kartu mengikuti penunjuk ----------
if (matchMedia('(pointer: fine)').matches) {
  document.addEventListener('pointermove', (e) => {
    const c = (e.target as Element).closest?.<HTMLElement>('.kartu')
    if (!c) return
    const r = c.getBoundingClientRect()
    c.style.setProperty('--x', `${e.clientX - r.left}px`)
    c.style.setProperty('--y', `${e.clientY - r.top}px`)
  }, { passive: true })
  // Gulir halus dimuat belakangan, dan tidak dipakai di laptop yang lemah.
  if (!TENANG && navigator.hardwareConcurrency > 4)
    addEventListener('load', () => setTimeout(() => void import('lenis').then(({ default: Lenis }) => new Lenis({ lerp: 0.1, anchors: true, autoRaf: true })), 300))
}
if (!TENANG) {
  const cahaya = document.querySelector<HTMLElement>('.hero .cahaya')!
  let antre = false
  addEventListener('scroll', () => {
    if (antre || scrollY > innerHeight * 1.3) return
    antre = true
    requestAnimationFrame(() => {
      antre = false
      cahaya.style.transform = `translate3d(0, ${(scrollY * 0.28).toFixed(1)}px, 0)`
    })
  }, { passive: true })
}
