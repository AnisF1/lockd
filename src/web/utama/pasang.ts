import './gerak'

// Halaman cara pasang: menandai langkah yang sedang dibaca, menyalin perintah, dan mengingat versi yang dipilih.
document.documentElement.classList.add('siap')

const tautan = new Map([...document.querySelectorAll<HTMLAnchorElement>('.rel li a')].map((a) => [a.hash.slice(1), a]))
const langkah = [...document.querySelectorAll<HTMLElement>('.tahapan > li')]
let sekarang: HTMLAnchorElement | undefined
let antre = false
/** Langkah terakhir yang atasnya sudah lewat sepertiga layar. */
function tandai(): void {
  antre = false
  const ada = langkah.filter((x) => x.offsetParent)
  const aktif = ada.filter((x) => x.getBoundingClientRect().top < innerHeight * 0.4).at(-1)
  const a = aktif && tautan.get(aktif.id)
  if (a === sekarang) return
  sekarang?.removeAttribute('aria-current')
  a?.setAttribute('aria-current', 'step')
  sekarang = a
}
const nanti = (): void => {
  if (!antre) requestAnimationFrame(tandai)
  antre = true
}
addEventListener('scroll', nanti, { passive: true })
addEventListener('resize', nanti)
tandai()

const KUNCI = 'lockd-versi'
const versi = [...document.querySelectorAll<HTMLInputElement>('input[name=versi]')]
try {
  const v = versi.find((x) => x.value === localStorage.getItem(KUNCI))
  if (v) v.checked = true
} catch { /* penyimpanan dimatikan: pilihannya tidak diingat */ }
for (const v of versi)
  v.addEventListener('change', () => {
    try {
      localStorage.setItem(KUNCI, v.value)
    } catch { /* sama seperti di atas */ }
    nanti()
  })

for (const b of document.querySelectorAll<HTMLButtonElement>('[data-salin]')) {
  const label = b.querySelector('span')!
  const awal = label.textContent
  let jeda = 0
  b.addEventListener('click', () => {
    void navigator.clipboard.writeText(b.dataset.salin!).then(() => {
      label.textContent = b.dataset.sudah!
      clearTimeout(jeda)
      jeda = window.setTimeout(() => (label.textContent = awal), 1800)
    })
  })
}
