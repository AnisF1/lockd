<p align="center"><img src="build/icon.png" width="88" alt=""></p>
<h1 align="center">Lockd</h1>
<p align="center">
  <b>Lock in. Level up.</b><br>
  A Windows study app that locks out distraction and makes learning anything feel like a game.<br>
  <a href="https://anisf1.github.io/lockd/?lang=en"><b>Website</b></a> ·
  <a href="https://anisf1.github.io/lockd/demo/?lang=en"><b>Try it in your browser</b></a> ·
  <a href="https://github.com/AnisF1/lockd/releases/latest"><b>Download for Windows</b></a> ·
  <a href="https://anisf1.github.io/lockd/install/?lang=en"><b>How to install</b></a> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="docs/PANDUAN.md">User guide (Indonesian)</a>
</p>

![Dashboard with today's goal, daily quests, streak, level and weekly chart](docs/gambar/dashboard.webp)

## Why

Social apps are good at one thing study tools are bad at: they always show you what you just gained and what comes next. Lockd borrows that feedback loop and points it at studying, then removes the competition by locking the laptop to your study materials for as long as you planned.

The loop only pays out for real work. XP, levels, quests and the growing fortress come from focus minutes, reviewed cards, finished tasks and notes. Opening the app earns nothing, a card round ends after two minutes, and streaks have shields, so one bad day does not erase a month.

The name is short for *locked in*: completely focused. Here it is also literal.

## What it does

| | |
|---|---|
| **Locked sessions** | Plan blocks of any length, type a commitment sentence, and the desktop is replaced by a study shell with its own dock and Alt+Tab. Only the apps, sites and YouTube channels you allowed will open. Breaks unlock everything. |
| **Blitz** | Rounds of about 12 swipeable cards: recall, multiple choice, true or false. Built from your own decks and your own mistakes. |
| **Cards from your files** | Drop a PDF, Word, Excel or PowerPoint file, or paste notes, into Blitz or Review: cards are made on your laptop, offline, and the round starts right away. |
| **Spaced repetition** | Leitner boxes, with intervals pulled forward when an exam date is near. Every logged mistake becomes a card. |
| **Your dashboard** | 22 widgets you can add, resize and drag, plus five ready-made layouts. |
| **Any subject** | Nine study packs with 299 cards (school, university, economics, English, Japanese, programming and two Indonesian exams). Subjects, scales, timers, colours and wording can all be changed inside the app and exported as JSON. |
| **Library** | PDFs, video, audio and text from one folder, with searchable transcripts, per-file notes and remembered positions. |
| **Two languages** | Indonesian and English, including the study content. |

<table>
  <tr>
    <td><img src="docs/gambar/widgets.webp" alt="Arranging dashboard widgets"></td>
    <td><img src="docs/gambar/blitz.webp" alt="A Blitz card round"></td>
  </tr>
  <tr>
    <td><img src="docs/gambar/progress.webp" alt="Progress screen with the fortress"></td>
    <td><img src="docs/gambar/desktop.webp" alt="The study shell that replaces the desktop during a session"></td>
  </tr>
  <tr>
    <td><img src="docs/gambar/evaluation.webp" alt="Error log where each mistake becomes a review card"></td>
    <td><img src="docs/gambar/customise.webp" alt="Editing subjects, colours and scoring inside the app"></td>
  </tr>
</table>

## Getting out is always possible

An app that locks a computer has to be safer than it is strict.

You choose how hard it is to stop early, in Settings:

| Exit mode | What you do | What it costs |
|---|---|---|
| **Not strict** | Press *Leave*, wait 1 minute | Nothing. Your streak is safe |
| **Strict** | Write a 50-word reason, wait 5 minutes | Your streak goes back to 0 |
| **Very strict** (default) | 100-word reason, retype a paragraph, 250-word essay, wait 15 minutes | Streak back to 0, and the next session must be longer |

- **Emergency shortcut, in every mode:** press `Ctrl+Alt+Shift+F12`, then type `EMERGENCY` or `DARURAT` within five seconds.
- **`PEMULIHAN_SISTEM.bat`** restores every Windows setting even if the app will not start. The original values are saved before anything changes.
- Tightening a rule applies at once. Loosening one waits six hours, checked against server time.
- It never asks for administrator rights, has no account and no telemetry, and only reads your materials folder. It is meant for locking yourself, not other people.

## How it is built

Electron, React, TypeScript, Tailwind CSS and SQLite, with a small C# helper for the keyboard hook.

- **History you cannot quietly edit.** Sessions and violations are stored in a SHA-256 hash chain that is verified at start-up.
- **The web demo runs the real app.** The main-process code (session state machine, storage, scoring) runs unmodified in the browser. Small replacements stand in for Node and Electron modules, and SQLite is compiled to WebAssembly. Only the lock is simulated. See [`src/web`](src/web).
- **Built for weak laptops.** Screens load on demand, long lists are drawn in portions, effects switch off automatically on slow machines, and nothing animates while idle. On a Ryzen 7 6800HS the dashboard is ready about 1 second after launch, idle CPU is about 0.1 %, and memory is 310 to 320 MB. With the processor throttled to two cores and 4 % of its total power, it opens in about 3 seconds. With a simulated year of heavy use (2,190 history entries, 1,000 mistakes, 3,000 cards), every screen still opens in under 0.1 second at full power and under 0.3 second when throttled. The installer is about 100 MB, nearly all of it Electron itself; the app's own code is 6 MB.
- **Checked automatically.** `npm run uji` runs 285 unit tests, 38 feature checks in each language, browser tests of the website and the demo, and a layout audit that looks for clipped text, overlaps and low contrast at several window sizes. It takes about two minutes and never locks the computer.

```
src/main       sessions, lock, storage, web filter, emergency exit
src/renderer   screens, widgets, study shell
src/shared     rules shared by both sides: game, SRS, i18n, profiles
src/web        website, and browser versions of Node and Electron modules for the demo
native/helper  C# keyboard hook
```

## Run it

**To use the app,** download the installer or the portable version from the [latest release](https://github.com/AnisF1/lockd/releases/latest). The [illustrated install guide](https://anisf1.github.io/lockd/install/?lang=en) covers every step, from the SmartScreen warning to your first session. Read the notes there before your first locked session: other apps with open windows are closed.

**To run it from source,** you need Windows 10 or 11 (64-bit) and Node.js 22.18 or newer.

```powershell
npm install
npm run build:dev
npm run start:dev
```

This is the safe trial build: one planned minute lasts one second, no other apps are closed, and there is an exit button. `npm run web` opens the website and its browser demo.

To build the real version yourself, run `npm run dist` and start the app from `dist\win-unpacked`. **Read [section 9 of the guide](docs/PANDUAN.md#9-mengaktifkan-production) first:** during a session, other apps with open windows are closed.

## Limits

- `Ctrl+Alt+Del`, the power button and other Windows accounts cannot be blocked. A restart during a session is recorded and the session resumes.
- The executable is not code-signed, so SmartScreen may warn on first launch.
- Performance was measured on one laptop with Windows 11; the slow-laptop figures come from throttling its processor. Windows 10 is supported (64-bit only), but the app has not yet been run on an actual Windows 10 machine.

## Credits

Made by [Muhammad Anis Arsyad](https://anisf1.github.io).

Code is under the [MIT License](LICENSE). Bundled parts keep their own licences: Electron, React, sql.js (MIT), PDF.js (Apache 2.0), Lucide icons (ISC), Inter and Archivo (OFL 1.1), Lenis (MIT). The ad-blocking list is generated at build time from EasyList, EasyPrivacy, uBlock Origin and Peter Lowe's list and is not part of this repository.
