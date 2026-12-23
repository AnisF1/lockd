// createHash('sha256') sinkron untuk browser (crypto.subtle hanya async). Dipakai rantai hash riwayat.
const K = new Uint32Array(64)
const H0 = new Uint32Array(8)
{
  // Konstanta SHA-256: 32 bit pertama dari pecahan akar pangkat dua & tiga bilangan prima.
  const pecahan = (x: number): number => ((x - Math.floor(x)) * 2 ** 32) | 0
  for (let n = 2, i = 0; i < 64; n++) {
    let prima = true
    for (let d = 2; d * d <= n; d++) if (n % d === 0) prima = false
    if (!prima) continue
    if (i < 8) H0[i] = pecahan(Math.sqrt(n))
    K[i++] = pecahan(Math.cbrt(n))
  }
}

export function sha256(teks: string): string {
  const isi = new TextEncoder().encode(teks)
  const blok = new Uint8Array(((isi.length + 72) >> 6) << 6)
  blok.set(isi)
  blok[isi.length] = 0x80
  const lihat = new DataView(blok.buffer)
  lihat.setUint32(blok.length - 8, Math.floor((isi.length * 8) / 2 ** 32))
  lihat.setUint32(blok.length - 4, (isi.length * 8) >>> 0)
  const h = H0.slice()
  const w = new Uint32Array(64)
  const putar = (x: number, n: number): number => (x >>> n) | (x << (32 - n))
  for (let o = 0; o < blok.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = lihat.getUint32(o + i * 4)
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15]
      const b = w[i - 2]
      w[i] = w[i - 16] + (putar(a, 7) ^ putar(a, 18) ^ (a >>> 3)) + w[i - 7] + (putar(b, 17) ^ putar(b, 19) ^ (b >>> 10))
    }
    let [a, b, c, d, e, f, g, z] = h
    for (let i = 0; i < 64; i++) {
      const t1 = (z + (putar(e, 6) ^ putar(e, 11) ^ putar(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0
      const t2 = ((putar(a, 2) ^ putar(a, 13) ^ putar(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0
      z = g
      g = f
      f = e
      e = (d + t1) | 0
      d = c
      c = b
      b = a
      a = (t1 + t2) | 0
    }
    for (const [i, x] of [a, b, c, d, e, f, g, z].entries()) h[i] += x
  }
  return [...h].map((x) => x.toString(16).padStart(8, '0')).join('')
}

export function createHash(jenis: string) {
  let teks = ''
  const api = {
    update(s: string) {
      teks += s
      return api
    },
    digest(): string {
      if (jenis !== 'sha256') throw new Error(`hash ${jenis} tidak ada di versi web`)
      return sha256(teks)
    }
  }
  return api
}
