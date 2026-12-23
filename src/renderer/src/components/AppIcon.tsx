import {
  AppWindow,
  Calculator,
  Camera,
  Gamepad2,
  Settings,
  Database,
  FileText,
  Folder,
  Globe,
  Image,
  Mail,
  MessageCircle,
  Music,
  NotebookTabs,
  Palette,
  Presentation,
  Sheet,
  Sparkles,
  StickyNote,
  Video,
  type LucideIcon
} from 'lucide-react'
import { Logo } from './Logo'
import { cx } from './ui'

const ICONS: Record<string, { icon: LucideIcon; color: string }> = {
  browser: { icon: Globe, color: '#0284c7' },
  word: { icon: FileText, color: '#2b579a' },
  excel: { icon: Sheet, color: '#217346' },
  powerpoint: { icon: Presentation, color: '#c43e1c' },
  onenote: { icon: NotebookTabs, color: '#7719aa' },
  outlook: { icon: Mail, color: '#0078d4' },
  access: { icon: Database, color: '#a4373a' },
  notepad: { icon: StickyNote, color: '#2563eb' },
  explorer: { icon: Folder, color: '#ca8a04' },
  calculator: { icon: Calculator, color: '#475569' },
  paint: { icon: Palette, color: '#0891b2' },
  photos: { icon: Image, color: '#7c3aed' },
  snipping: { icon: Camera, color: '#0f766e' },
  gamebar: { icon: Gamepad2, color: '#107c10' },
  settings: { icon: Settings, color: '#475569' },
  zoom: { icon: Video, color: '#2d8cff' },
  spotify: { icon: Music, color: '#16a34a' },
  claude: { icon: Sparkles, color: '#d97757' },
  whatsapp: { icon: MessageCircle, color: '#25d366' }
}

/** Ikon app: ikon asli exe bila ada, kalau tidak ubin berwarna dengan ikon garis. */
export function AppIcon({ id, src, size = 32, className }: { id: string | null; src?: string | null; size?: number; className?: string }) {
  if (id === 'fortress') return <Logo size={size} className={cx('shrink-0', className)} />
  if (src) return <img src={src} alt="" width={size} height={size} draggable={false} className={cx('shrink-0 object-contain', className)} style={{ width: size, height: size }} />
  const m = (id && ICONS[id]) || { icon: AppWindow, color: '#475569' }
  const Icon = m.icon
  return (
    <span
      className={cx('inline-flex shrink-0 items-center justify-center rounded-[28%] text-white shadow-sm', className)}
      style={{ width: size, height: size, background: `linear-gradient(145deg, ${m.color}, color-mix(in srgb, ${m.color} 70%, black))` }}
      aria-hidden
    >
      <Icon style={{ width: size * 0.56, height: size * 0.56 }} strokeWidth={2} />
    </span>
  )
}
