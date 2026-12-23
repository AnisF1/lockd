// Dibuat dari palet Tailwind. Setiap aksen sudah dipilih agar teks putih di atas tombol ≥ 4,5:1 (WCAG AA).
import type { AccentId } from './profileCore'

export interface AccentVars {
  label: string
  /** Contoh warna untuk pemilih & ikon app. */
  swatch: string
  vars: Record<string, string>
  light: Record<string, string>
}
export const ACCENTS: Record<AccentId, AccentVars> = {
  indigo: { label: 'Indigo', swatch: '#4f46e5', vars: {}, light: {} },
  blue: {
    label: 'Biru',
    swatch: '#155dfc',
    vars: { '--accent': 'oklch(62.3% 0.214 259.815)', '--accent-strong': 'oklch(54.6% 0.245 262.881)', '--accent-text': 'oklch(80.9% 0.105 251.813)', '--accent-soft': 'color-mix(in srgb, oklch(62.3% 0.214 259.815) 14%, transparent)', '--accent-line': 'oklch(70.7% 0.165 254.624)', '--brand-200': 'oklch(88.2% 0.059 254.128)', '--brand-300': 'oklch(80.9% 0.105 251.813)', '--brand-400': 'oklch(70.7% 0.165 254.624)', '--brand-500': 'oklch(62.3% 0.214 259.815)', '--brand-600': 'oklch(54.6% 0.245 262.881)', '--brand-700': 'oklch(48.8% 0.243 264.376)', '--brand-900': 'oklch(37.9% 0.146 265.522)' },
    light: { '--accent-text': 'oklch(48.8% 0.243 264.376)', '--accent-soft': 'color-mix(in srgb, oklch(62.3% 0.214 259.815) 10%, transparent)' }
  },
  sky: {
    label: 'Biru langit',
    swatch: '#0069a8',
    vars: { '--accent': 'oklch(58.8% 0.158 241.966)', '--accent-strong': 'oklch(50% 0.134 242.749)', '--accent-text': 'oklch(82.8% 0.111 230.318)', '--accent-soft': 'color-mix(in srgb, oklch(68.5% 0.169 237.323) 14%, transparent)', '--accent-line': 'oklch(74.6% 0.16 232.661)', '--brand-200': 'oklch(90.1% 0.058 230.902)', '--brand-300': 'oklch(82.8% 0.111 230.318)', '--brand-400': 'oklch(74.6% 0.16 232.661)', '--brand-500': 'oklch(58.8% 0.158 241.966)', '--brand-600': 'oklch(50% 0.134 242.749)', '--brand-700': 'oklch(50% 0.134 242.749)', '--brand-900': 'oklch(39.1% 0.09 240.876)' },
    light: { '--accent-text': 'oklch(50% 0.134 242.749)', '--accent-soft': 'color-mix(in srgb, oklch(68.5% 0.169 237.323) 10%, transparent)' }
  },
  cyan: {
    label: 'Sian',
    swatch: '#007595',
    vars: { '--accent': 'oklch(60.9% 0.126 221.723)', '--accent-strong': 'oklch(52% 0.105 223.128)', '--accent-text': 'oklch(86.5% 0.127 207.078)', '--accent-soft': 'color-mix(in srgb, oklch(71.5% 0.143 215.221) 14%, transparent)', '--accent-line': 'oklch(78.9% 0.154 211.53)', '--brand-200': 'oklch(91.7% 0.08 205.041)', '--brand-300': 'oklch(86.5% 0.127 207.078)', '--brand-400': 'oklch(78.9% 0.154 211.53)', '--brand-500': 'oklch(60.9% 0.126 221.723)', '--brand-600': 'oklch(52% 0.105 223.128)', '--brand-700': 'oklch(52% 0.105 223.128)', '--brand-900': 'oklch(39.8% 0.07 227.392)' },
    light: { '--accent-text': 'oklch(52% 0.105 223.128)', '--accent-soft': 'color-mix(in srgb, oklch(71.5% 0.143 215.221) 10%, transparent)' }
  },
  teal: {
    label: 'Toska',
    swatch: '#00786f',
    vars: { '--accent': 'oklch(60% 0.118 184.704)', '--accent-strong': 'oklch(51.1% 0.096 186.391)', '--accent-text': 'oklch(85.5% 0.138 181.071)', '--accent-soft': 'color-mix(in srgb, oklch(70.4% 0.14 182.503) 14%, transparent)', '--accent-line': 'oklch(77.7% 0.152 181.912)', '--brand-200': 'oklch(91% 0.096 180.426)', '--brand-300': 'oklch(85.5% 0.138 181.071)', '--brand-400': 'oklch(77.7% 0.152 181.912)', '--brand-500': 'oklch(60% 0.118 184.704)', '--brand-600': 'oklch(51.1% 0.096 186.391)', '--brand-700': 'oklch(51.1% 0.096 186.391)', '--brand-900': 'oklch(38.6% 0.063 188.416)' },
    light: { '--accent-text': 'oklch(51.1% 0.096 186.391)', '--accent-soft': 'color-mix(in srgb, oklch(70.4% 0.14 182.503) 10%, transparent)' }
  },
  emerald: {
    label: 'Hijau',
    swatch: '#007a55',
    vars: { '--accent': 'oklch(59.6% 0.145 163.225)', '--accent-strong': 'oklch(50.8% 0.118 165.612)', '--accent-text': 'oklch(84.5% 0.143 164.978)', '--accent-soft': 'color-mix(in srgb, oklch(69.6% 0.17 162.48) 14%, transparent)', '--accent-line': 'oklch(76.5% 0.177 163.223)', '--brand-200': 'oklch(90.5% 0.093 164.15)', '--brand-300': 'oklch(84.5% 0.143 164.978)', '--brand-400': 'oklch(76.5% 0.177 163.223)', '--brand-500': 'oklch(59.6% 0.145 163.225)', '--brand-600': 'oklch(50.8% 0.118 165.612)', '--brand-700': 'oklch(50.8% 0.118 165.612)', '--brand-900': 'oklch(37.8% 0.077 168.94)' },
    light: { '--accent-text': 'oklch(50.8% 0.118 165.612)', '--accent-soft': 'color-mix(in srgb, oklch(69.6% 0.17 162.48) 10%, transparent)' }
  },
  lime: {
    label: 'Hijau limau',
    swatch: '#497d00',
    vars: { '--accent': 'oklch(64.8% 0.2 131.684)', '--accent-strong': 'oklch(53.2% 0.157 131.589)', '--accent-text': 'oklch(89.7% 0.196 126.665)', '--accent-soft': 'color-mix(in srgb, oklch(76.8% 0.233 130.85) 14%, transparent)', '--accent-line': 'oklch(84.1% 0.238 128.85)', '--brand-200': 'oklch(93.8% 0.127 124.321)', '--brand-300': 'oklch(89.7% 0.196 126.665)', '--brand-400': 'oklch(84.1% 0.238 128.85)', '--brand-500': 'oklch(64.8% 0.2 131.684)', '--brand-600': 'oklch(53.2% 0.157 131.589)', '--brand-700': 'oklch(53.2% 0.157 131.589)', '--brand-900': 'oklch(40.5% 0.101 131.063)' },
    light: { '--accent-text': 'oklch(53.2% 0.157 131.589)', '--accent-soft': 'color-mix(in srgb, oklch(76.8% 0.233 130.85) 10%, transparent)' }
  },
  amber: {
    label: 'Kuning',
    swatch: '#bb4d00',
    vars: { '--accent': 'oklch(66.6% 0.179 58.318)', '--accent-strong': 'oklch(55.5% 0.163 48.998)', '--accent-text': 'oklch(87.9% 0.169 91.605)', '--accent-soft': 'color-mix(in srgb, oklch(76.9% 0.188 70.08) 14%, transparent)', '--accent-line': 'oklch(82.8% 0.189 84.429)', '--brand-200': 'oklch(92.4% 0.12 95.746)', '--brand-300': 'oklch(87.9% 0.169 91.605)', '--brand-400': 'oklch(82.8% 0.189 84.429)', '--brand-500': 'oklch(66.6% 0.179 58.318)', '--brand-600': 'oklch(55.5% 0.163 48.998)', '--brand-700': 'oklch(55.5% 0.163 48.998)', '--brand-900': 'oklch(41.4% 0.112 45.904)' },
    light: { '--accent-text': 'oklch(55.5% 0.163 48.998)', '--accent-soft': 'color-mix(in srgb, oklch(76.9% 0.188 70.08) 10%, transparent)' }
  },
  orange: {
    label: 'Oranye',
    swatch: '#ca3500',
    vars: { '--accent': 'oklch(64.6% 0.222 41.116)', '--accent-strong': 'oklch(55.3% 0.195 38.402)', '--accent-text': 'oklch(83.7% 0.128 66.29)', '--accent-soft': 'color-mix(in srgb, oklch(70.5% 0.213 47.604) 14%, transparent)', '--accent-line': 'oklch(75% 0.183 55.934)', '--brand-200': 'oklch(90.1% 0.076 70.697)', '--brand-300': 'oklch(83.7% 0.128 66.29)', '--brand-400': 'oklch(75% 0.183 55.934)', '--brand-500': 'oklch(64.6% 0.222 41.116)', '--brand-600': 'oklch(55.3% 0.195 38.402)', '--brand-700': 'oklch(55.3% 0.195 38.402)', '--brand-900': 'oklch(40.8% 0.123 38.172)' },
    light: { '--accent-text': 'oklch(55.3% 0.195 38.402)', '--accent-soft': 'color-mix(in srgb, oklch(70.5% 0.213 47.604) 10%, transparent)' }
  },
  red: {
    label: 'Merah',
    swatch: '#e7000b',
    vars: { '--accent': 'oklch(63.7% 0.237 25.331)', '--accent-strong': 'oklch(57.7% 0.245 27.325)', '--accent-text': 'oklch(80.8% 0.114 19.571)', '--accent-soft': 'color-mix(in srgb, oklch(63.7% 0.237 25.331) 14%, transparent)', '--accent-line': 'oklch(70.4% 0.191 22.216)', '--brand-200': 'oklch(88.5% 0.062 18.334)', '--brand-300': 'oklch(80.8% 0.114 19.571)', '--brand-400': 'oklch(70.4% 0.191 22.216)', '--brand-500': 'oklch(63.7% 0.237 25.331)', '--brand-600': 'oklch(57.7% 0.245 27.325)', '--brand-700': 'oklch(50.5% 0.213 27.518)', '--brand-900': 'oklch(39.6% 0.141 25.723)' },
    light: { '--accent-text': 'oklch(50.5% 0.213 27.518)', '--accent-soft': 'color-mix(in srgb, oklch(63.7% 0.237 25.331) 10%, transparent)' }
  },
  rose: {
    label: 'Mawar',
    swatch: '#ec003f',
    vars: { '--accent': 'oklch(64.5% 0.246 16.439)', '--accent-strong': 'oklch(58.6% 0.253 17.585)', '--accent-text': 'oklch(81% 0.117 11.638)', '--accent-soft': 'color-mix(in srgb, oklch(64.5% 0.246 16.439) 14%, transparent)', '--accent-line': 'oklch(71.2% 0.194 13.428)', '--brand-200': 'oklch(89.2% 0.058 10.001)', '--brand-300': 'oklch(81% 0.117 11.638)', '--brand-400': 'oklch(71.2% 0.194 13.428)', '--brand-500': 'oklch(64.5% 0.246 16.439)', '--brand-600': 'oklch(58.6% 0.253 17.585)', '--brand-700': 'oklch(51.4% 0.222 16.935)', '--brand-900': 'oklch(41% 0.159 10.272)' },
    light: { '--accent-text': 'oklch(51.4% 0.222 16.935)', '--accent-soft': 'color-mix(in srgb, oklch(64.5% 0.246 16.439) 10%, transparent)' }
  },
  pink: {
    label: 'Merah muda',
    swatch: '#e60076',
    vars: { '--accent': 'oklch(65.6% 0.241 354.308)', '--accent-strong': 'oklch(59.2% 0.249 0.584)', '--accent-text': 'oklch(82.3% 0.12 346.018)', '--accent-soft': 'color-mix(in srgb, oklch(65.6% 0.241 354.308) 14%, transparent)', '--accent-line': 'oklch(71.8% 0.202 349.761)', '--brand-200': 'oklch(89.9% 0.061 343.231)', '--brand-300': 'oklch(82.3% 0.12 346.018)', '--brand-400': 'oklch(71.8% 0.202 349.761)', '--brand-500': 'oklch(65.6% 0.241 354.308)', '--brand-600': 'oklch(59.2% 0.249 0.584)', '--brand-700': 'oklch(52.5% 0.223 3.958)', '--brand-900': 'oklch(40.8% 0.153 2.432)' },
    light: { '--accent-text': 'oklch(52.5% 0.223 3.958)', '--accent-soft': 'color-mix(in srgb, oklch(65.6% 0.241 354.308) 10%, transparent)' }
  },
  fuchsia: {
    label: 'Fuchsia',
    swatch: '#c800de',
    vars: { '--accent': 'oklch(66.7% 0.295 322.15)', '--accent-strong': 'oklch(59.1% 0.293 322.896)', '--accent-text': 'oklch(83.3% 0.145 321.434)', '--accent-soft': 'color-mix(in srgb, oklch(66.7% 0.295 322.15) 14%, transparent)', '--accent-line': 'oklch(74% 0.238 322.16)', '--brand-200': 'oklch(90.3% 0.076 319.62)', '--brand-300': 'oklch(83.3% 0.145 321.434)', '--brand-400': 'oklch(74% 0.238 322.16)', '--brand-500': 'oklch(66.7% 0.295 322.15)', '--brand-600': 'oklch(59.1% 0.293 322.896)', '--brand-700': 'oklch(51.8% 0.253 323.949)', '--brand-900': 'oklch(40.1% 0.17 325.612)' },
    light: { '--accent-text': 'oklch(51.8% 0.253 323.949)', '--accent-soft': 'color-mix(in srgb, oklch(66.7% 0.295 322.15) 10%, transparent)' }
  },
  purple: {
    label: 'Ungu',
    swatch: '#9810fa',
    vars: { '--accent': 'oklch(62.7% 0.265 303.9)', '--accent-strong': 'oklch(55.8% 0.288 302.321)', '--accent-text': 'oklch(82.7% 0.119 306.383)', '--accent-soft': 'color-mix(in srgb, oklch(62.7% 0.265 303.9) 14%, transparent)', '--accent-line': 'oklch(71.4% 0.203 305.504)', '--brand-200': 'oklch(90.2% 0.063 306.703)', '--brand-300': 'oklch(82.7% 0.119 306.383)', '--brand-400': 'oklch(71.4% 0.203 305.504)', '--brand-500': 'oklch(62.7% 0.265 303.9)', '--brand-600': 'oklch(55.8% 0.288 302.321)', '--brand-700': 'oklch(49.6% 0.265 301.924)', '--brand-900': 'oklch(38.1% 0.176 304.987)' },
    light: { '--accent-text': 'oklch(49.6% 0.265 301.924)', '--accent-soft': 'color-mix(in srgb, oklch(62.7% 0.265 303.9) 10%, transparent)' }
  },
  violet: {
    label: 'Violet',
    swatch: '#7f22fe',
    vars: { '--accent': 'oklch(60.6% 0.25 292.717)', '--accent-strong': 'oklch(54.1% 0.281 293.009)', '--accent-text': 'oklch(81.1% 0.111 293.571)', '--accent-soft': 'color-mix(in srgb, oklch(60.6% 0.25 292.717) 14%, transparent)', '--accent-line': 'oklch(70.2% 0.183 293.541)', '--brand-200': 'oklch(89.4% 0.057 293.283)', '--brand-300': 'oklch(81.1% 0.111 293.571)', '--brand-400': 'oklch(70.2% 0.183 293.541)', '--brand-500': 'oklch(60.6% 0.25 292.717)', '--brand-600': 'oklch(54.1% 0.281 293.009)', '--brand-700': 'oklch(49.1% 0.27 292.581)', '--brand-900': 'oklch(38% 0.189 293.745)' },
    light: { '--accent-text': 'oklch(49.1% 0.27 292.581)', '--accent-soft': 'color-mix(in srgb, oklch(60.6% 0.25 292.717) 10%, transparent)' }
  },
  slate: {
    label: 'Abu-abu',
    swatch: '#45556c',
    vars: { '--accent': 'oklch(55.4% 0.046 257.417)', '--accent-strong': 'oklch(44.6% 0.043 257.281)', '--accent-text': 'oklch(86.9% 0.022 252.894)', '--accent-soft': 'color-mix(in srgb, oklch(55.4% 0.046 257.417) 14%, transparent)', '--accent-line': 'oklch(70.4% 0.04 256.788)', '--brand-200': 'oklch(92.9% 0.013 255.508)', '--brand-300': 'oklch(86.9% 0.022 252.894)', '--brand-400': 'oklch(70.4% 0.04 256.788)', '--brand-500': 'oklch(55.4% 0.046 257.417)', '--brand-600': 'oklch(44.6% 0.043 257.281)', '--brand-700': 'oklch(37.2% 0.044 257.287)', '--brand-900': 'oklch(20.8% 0.042 265.755)' },
    light: { '--accent-text': 'oklch(37.2% 0.044 257.287)', '--accent-soft': 'color-mix(in srgb, oklch(55.4% 0.046 257.417) 10%, transparent)' }
  }
}
