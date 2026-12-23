# {{name}} user guide

[Bahasa Indonesia](PANDUAN.md)

A Windows app that locks your laptop while you study {{topic}}. During a session you can only use:
- materials in the `Documents\{{name}}` folder (or the folder you choose in Customisation);
- allowed study sites, including a restricted Google (Gmail, Docs, Drive, Translate, Gemini, Meet, Search);
- YouTube videos from allowed channels;
- allowed apps (Office, Notepad, File Explorer, Calculator and others; the full list is in Settings).

You use all of it **inside** {{short}}: a backdrop and a dock replace the desktop and taskbar, windows can sit side by side, and Alt+Tab only switches between allowed windows. During breaks the laptop is free to use. When a break ends, {{short}} locks again.

All data stays on your laptop, in `%APPDATA%\{{dataFolder}}`. There is no online account, cloud sync or telemetry. Your materials folder is only read, and converted videos are kept in `%APPDATA%\{{dataFolder}}\fortress\cache\` (when you run it from source, in the project's `cache\` folder).

> This guide is generated from `scripts/panduan.en.tpl.md` on every `npm run profil`. Edit the template, not this file.

## 1. How to use it

| Mode | Command | What it is for |
|---|---|---|
| Web demo | `npm run web` | The same app in a browser, without locking the laptop. Filled with sample data. |
| Dev (safe to try) | `npm run build:dev`, then `npm run start:dev` | 1 planned minute = 1 second, the waits for leaving early are sped up too, other apps are **not** closed (only logged), and there is a **DEV: End** button. Its data is kept separately in `%APPDATA%\{{dataFolder}}\dev`. |
| Production | `npm run dist`, then run `dist\win-unpacked\{{name}}.exe`, the portable version or the installer | Really locks the laptop. Read section 9 first. |

How a session goes:
1. **Plan a session**: {{presets}}. You set the length of blocks and breaks yourself, to any number of minutes. Above 12 hours you get a warning, in case it was a typing mistake. Choose a {{subject}} for each block and a concrete goal.
2. **First confirmation**: the timeline, start and end time, and total.
3. **Second confirmation**: type `{{commitment}}` (capitals don't matter, pasting is blocked, and sessions under 1 hour are written in minutes). After a 10-second countdown the laptop locks.
4. **Break = free laptop.** A small marker at the top of the screen shows the time left. You can shrink or hide it. When it is hidden, click the tiny handle at the top edge of the screen to bring it back. The bell icon turns its notifications off. The break screen in the {{short}} window can be hidden too, and the **Break** button in the top bar brings it back. One minute before locking again, the *save your work* warning still appears once. You can postpone a break by any number of minutes. If you start a break and then go back to studying: with less than 3 minutes used, you keep the full break for later; with 3 minutes or more used, you get the rest of it later.
5. **Time's up**: *Leave now* or *Keep studying* ({{extensions}} minutes, or your own number), as many times as you like.

### Shortcuts
- `Ctrl+K`: search for a screen, material or command.
- `Ctrl+1`…`Ctrl+0`: Dashboard, Tasks, Library, Blitz, Review, Evaluation, Notes, Timer, Browser, Progress. `Ctrl+H`: History. `Ctrl+,`: Settings.
- While locked: {{short}} can be minimised like a normal window (you then see the backdrop and the dock; click its icon in the dock to open it again), `Alt+Tab` switches windows, `Win+arrow` arranges a window, `Alt+F4` closes the app you are using. These keep working: `Win+Shift+S`, `PrintScreen`, `Win+G`, `Win+I`, `Win+A`, `Win+V`, `Win+.`, `Win+H`, `F11`, Fn keys. Blocked: `Win` on its own, `Win+R/S/E/X/D/Tab/N`, `Ctrl+Esc`, `Ctrl+Shift+Esc`, `Alt+Esc`.
- Browser: `Ctrl+T/W/L/R/N`, `Ctrl+Tab`, `Alt+←/→`, zoom `Ctrl +/−/0`.
- Media: `Space`, `←/→` ±5 s, `J/L` ±10 s, `A`/`B` loop, `N` note at that second. Cards: `Space` flips, `1/2/3` Forgot/Unsure/Got it.

## 2. Leaving before time is up

Once the session time is up, you can always leave. This setting is only about stopping **before** that. Choose a mode in **Settings → Exit mode while studying**; the default is *Very strict*.

| | Not strict | Strict | Very strict |
|---|---|---|---|
| Best for | Just building the habit, or days that are hard to predict | Regular studying | The run-up to an exam, or if you often give up halfway |
| How to start | The **Leave** button at the top right, or the emergency shortcut | Emergency shortcut only | Emergency shortcut only |
| What you have to do | Wait {{easyWait}} min | A {{strictWords}}-word reason, wait {{strictWait}} min | A {{reasonWords}}-word reason, retype one paragraph, a {{essayWords}}-word {{essayTitle}} ({{essayParagraphs}} paragraphs, {{essayMinutes}} min), wait {{waitMinutes}} min |
| Streak | Stays safe | Back to 0 | Back to 0 |
| Minimum for the next session | No change | No change | Goes up (`max(×1.25; +30 minutes)`) until you finish one full session |
| Shown in History as | Left early | Violation | Violation |
| Laptop shut down mid-session | Only recorded | Violation | Violation |

**The emergency shortcut** works in every mode: press **`Ctrl+Alt+Shift+F12`**, then within 5 seconds type **`EMERGENCY`** or **`DARURAT`** (both work in either language).

**Changing the mode**: you can switch freely until your first locked session. After that, a stricter mode takes effect at once and a looser one waits {{cooldownHours}} hours. The mode cannot be changed during a session. The blocked sites and apps are the same in every mode.

If Windows itself needs to be restored (for example the taskbar is gone): press `Ctrl+Alt+Del`, open Task Manager, choose *Run new task* and run **`%APPDATA%\{{dataFolder}}\PEMULIHAN_SISTEM.bat`** (the name means "system recovery"). The same file is also in the app folder.

## 3. Studying and progress

- **Dashboard** is made of widgets you can add, remove, drag and resize with *Arrange widgets*, plus five ready-made layouts.
- **Blitz**: one round is 12 cards and takes about two minutes, then it stops by itself. There is no endless scroll.
- **My material** (a button in Blitz and Review): make cards from a PDF, Word, Excel, PowerPoint, OpenDocument, EPUB, CSV, HTML, Markdown, text or video subtitle file, paste your notes, or write the cards yourself. You can also drag files onto the screen. The cards are made automatically and the round starts right away.
  - What becomes a card: tables, "term: meaning", "X is Y", questions and answers, multiple-choice questions with their answer key, and important sentences (fill in the ____). The tidier the file, the better the cards.
  - Files are only read on this laptop using fixed rules, with no internet and no AI, so some cards may not be quite right. Edit or remove them in the *Saved* tab, or right from the round.
  - Scanned PDFs (images) and old Office formats (`.doc`, `.xls`, `.ppt`) cannot be read yet.
- **Review** uses Leitner boxes, so the better you remember a card, the less often it appears. Every mistake you log in Evaluation becomes a card automatically.
- **XP, levels, daily quests, badges and the fortress** only grow from real studying: focus minutes, cards, tasks and notes. Just opening the app earns nothing.
- **Streaks** have shields, so missing one day does not wipe everything out.
- **The weekly recap** can be saved as an image.

## 4. Customisation

**Language**: Indonesian or English, with the ID/EN button at the top right. The app reloads briefly.

**Study packs**: Settings → Open customisation → General. There are nine packs, from school and economics to Japanese and two Indonesian exams (UTBK and CPNS).

**From inside the app** (Settings → Open customisation): name, colours, wording, the {{subject}} list, which features are on, presets, exam simulations, the {{score}} scale, cards, strategies, quick links, accounts and the materials folder. You can export and import all of it as JSON. It is saved in `%APPDATA%\{{dataFolder}}\kustom.json`, and your history does not change.

**Lock rules** (exit mode, domains, channels, apps, minimum duration, browser) are in Settings. Making them stricter takes effect at once. Loosening them waits {{cooldownHours}} hours (checked against server time).

**The app's defaults** are in `profil.json` (settings) and `konten.json` (cards, strategies, emergency texts). After changing them, run `npm run build:dev` (to try) or `npm run dist` (to use).

**Video transcripts**: put a `.srt`/`.vtt`/`.txt` file with the same name next to the video. For large collections: `npm run transkrip -- <subtitle folder>`.

## 5. What happens while locked

| Layer | How it works |
|---|---|
| Shell | A backdrop on every monitor and a dock replace the desktop and taskbar. |
| Keyboard hook | `{{helper}}` (C#, built with the `csc.exe` that comes with Windows). |
| Registry | HKCU only: `Policies\System` (if allowed) and `Run\{{dataFolder}}`. |
| Task Scheduler | A `{{dataFolder}}` task at logon, without administrator rights. |
| Process monitor | Every 1.5 s. Apps with a window that are not on the list are closed (production). System processes are never touched. |
| Web filter | Only domains on the allowlist. YouTube only plays allowed channels; Shorts, recommendations and comments are hidden. Ads are blocked. |
| Watchdog | Starts the app again if it stops during a session, and the session continues. |

The original system values are saved to `snapshot.json` before anything changes, then restored and checked again when the session ends.

## 6. Data

`%APPDATA%\{{dataFolder}}\`: `fortress.db` (a SHA-256 chained history that cannot be edited, notes, Error Log, {{score}} records, cards), `kustom.json`, `snapshot.json`, `session-state.json`, `chromium\` (browser sign-ins), `Unduhan\` (downloads), `logs\`.

## 7. Limits

- `Ctrl+Alt+Del`, the power button, Safe Mode and other Windows accounts cannot be blocked. A restart during a session is recorded as a violation (in *Not strict* it is only recorded), and the session continues after you sign in.
- `DisableTaskMgr` usually needs administrator rights. The app does not ask for them, so that layer is skipped and noted in the log.
- The whole history can still be *deleted* while the app is not running. What gets detected is *editing* it.
- Allowed apps can open other apps (a link in Word, File Explorer, a terminal inside a code editor). Apps opened that way are closed within 1.5 s in production, but a terminal inside an allowed app cannot be restricted.
- Google may refuse a sign-in or ask for a captcha. The ad blocker only recognises domains, so some ads can get through.
- `.ts` videos need ffmpeg installed on Windows. docx/pptx files cannot be opened directly inside the app. Open them in Word/PowerPoint, or turn them into cards with *My material*.
- The exe files are not digitally signed, so SmartScreen may show a warning the first time you open them.
- You need 64-bit Windows 10 or 11; Electron does not support 32-bit Windows.
- Install it on an internal SSD. From an external or USB drive, the app can stutter, or stop if the connection drops.

## 8. Developing and testing

| Command | What it does |
|---|---|
| `npm run uji` | Every check that does not lock the laptop (about 2 minutes): types, unit tests, tests of every feature and the web demo in both languages, and a layout audit at several screen sizes |
| `npm run build:web` | Builds the website and its demo into `out-web/`; tested with `node scripts/demo/cek-halaman.mjs` and `node scripts/demo/cek-web.mjs` |
| `npm run cek` | Feature tests on an existing dev build |
| `node scripts/demo/potret.mjs [folder]` | Screenshots of every screen |
| `npm test`, `npm run typecheck` | Unit tests, type checking |
| `npm run icon` | Rebuilds the icon after changing the accent colour |
| `node scripts/demo/m5-lock.mjs` | **Locks the laptop for about 1 minute** (dev). Save your work first. |

## 9. Switching to production

1. Save your work and close other apps. During a session, other apps with a window are **closed**.
2. Make sure you know how to run `PEMULIHAN_SISTEM.bat`: Ctrl+Alt+Del → Task Manager → *Run new task* → choose that file. It is in the app folder, and once the app has been opened it is also in `%APPDATA%\{{dataFolder}}`.
3. Run `npm run dist`, then `dist\win-unpacked\{{name}}.exe`.
4. Start with a short **Custom** session, for example 5 minutes.

If the app is already installed and you want to install a new build: `scripts\pasang-build-baru.ps1` (it refuses to run during an active session).
