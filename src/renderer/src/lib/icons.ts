import type { IconName } from '../../../shared/profileCore'
import {
  Atom, BookOpen, Brain, Briefcase, CalendarClock, Calculator, ClipboardList, Clock, Code, Dumbbell, FileText, FlaskConical, Gavel, Globe, GraduationCap, Headphones, HeartPulse, Landmark, Languages, Lightbulb,
  ListChecks, Mic, Users, Zap, Wrench, Stethoscope, Leaf, ChartLine, Database, Camera, Rocket, Trophy, Cog, Plane, Music, Flame, Layers, ShieldCheck, CircleCheck, Bug, GalleryVerticalEnd, Palette, PenLine, Puzzle, Scale, Sigma, Sliders, Target, Timer, Video, type LucideIcon
} from 'lucide-react'

/** Nama ikon yang bisa dipakai di profil (presets[].icon, timers.exams[].icon). */
export const PROFILE_ICONS: Record<IconName, LucideIcon> = {
  timer: Timer, brain: Brain, calendar: CalendarClock, sliders: Sliders, clock: Clock, target: Target, headphones: Headphones, book: BookOpen, pen: PenLine, mic: Mic, calculator: Calculator, code: Code, flask: FlaskConical,
  atom: Atom, globe: Globe, languages: Languages, music: Music, sigma: Sigma, scale: Scale, gavel: Gavel, landmark: Landmark, heart: HeartPulse, dumbbell: Dumbbell, palette: Palette, briefcase: Briefcase, puzzle: Puzzle,
  file: FileText, list: ListChecks, clipboard: ClipboardList, lightbulb: Lightbulb, graduation: GraduationCap, video: Video,
  users: Users, zap: Zap, wrench: Wrench, stethoscope: Stethoscope, leaf: Leaf, chart: ChartLine, database: Database, camera: Camera, rocket: Rocket, trophy: Trophy, cog: Cog, plane: Plane, flame: Flame, layers: Layers, shield: ShieldCheck, check: CircleCheck, bug: Bug, cards: GalleryVerticalEnd
}
export const profileIcon = (name: string | undefined, fallback: LucideIcon = BookOpen): LucideIcon => PROFILE_ICONS[name as IconName] ?? fallback
