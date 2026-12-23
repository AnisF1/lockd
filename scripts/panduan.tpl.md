# Panduan {{name}}

[English](GUIDE.md)

Aplikasi Windows yang ngunci laptop selama sesi belajar {{topic}}. Yang bisa dipakai cuma:
- materi di folder `Documents\{{name}}` (atau folder yang kamu pilih di Kustomisasi);
- situs belajar yang diizinkan, termasuk Google yang dibatasi (Gmail, Docs, Drive, Translate, Gemini, Meet, Search);
- video YouTube dari channel yang diizinkan;
- app yang diizinkan (Office, Notepad, File Explorer, Kalkulator, dan lain-lain; daftar lengkap di Pengaturan).

Semuanya dipakai **di dalam** {{short}}: layar latar dan dock menggantikan desktop dan taskbar, jendela bisa ditata berdampingan, dan Alt+Tab cuma pindah di antara jendela yang diizinkan. Pas istirahat laptop bebas dipakai. Begitu istirahatnya habis, {{short}} ngunci lagi.

Semua data disimpan di laptop, di `%APPDATA%\{{dataFolder}}`. Nggak ada akun online, sinkronisasi cloud, atau telemetri. Folder materi cuma dibaca, dan hasil konversi video ditaruh di `%APPDATA%\{{dataFolder}}\fortress\cache\` (kalau dijalankan dari kodenya, di folder `cache\` proyek).

> Panduan ini dibuat dari `scripts/panduan.tpl.md` setiap `npm run profil`. Ubah templatnya, bukan file ini.

## 1. Cara pakai

| Mode | Perintah | Buat apa |
|---|---|---|
| Demo web | `npm run web` | App yang sama di browser, tanpa ngunci laptop. Isinya data contoh. |
| Dev (aman untuk mencoba) | `npm run build:dev` lalu `npm run start:dev` | 1 menit rencana = 1 detik, waktu tunggu keluar ikut dipercepat, app lain **nggak** ditutup (cuma dicatat), ada tombol **DEV: Akhiri**. Data terpisah di `%APPDATA%\{{dataFolder}}\dev`. |
| Production | `npm run dist`, lalu jalankan `dist\win-unpacked\{{name}}.exe`, versi portable, atau installer | Benar-benar ngunci. Baca bagian 9 dulu. |

Alur sesi:
1. **Rencanakan sesi**: {{presets}}. Panjang blok dan istirahat diisi sendiri, bebas berapa menit aja. Kalau lebih dari 12 jam muncul peringatan, siapa tahu salah ketik. Tentukan target {{subject}} per blok dan target konkret.
2. **Konfirmasi 1**: garis waktu, jam mulai–selesai, total.
3. **Konfirmasi 2**: ketik `{{commitment}}` (huruf besar kecilnya bebas, nggak bisa di-paste; di bawah 1 jam ditulis dalam menit), hitung mundur 10 detik, terus laptop dikunci.
4. **Istirahat = laptop bebas.** Ada penanda kecil di atas layar yang nunjukin sisa waktunya. Penanda itu bisa dikecilkan atau disembunyikan. Kalau lagi sembunyi, klik garis kecil di tepi atas layar buat memunculkannya lagi. Notifikasinya bisa dimatikan lewat ikon lonceng. Layar istirahat di jendela {{short}} juga bisa disembunyikan, terus dimunculkan lagi lewat tombol **Istirahat** di bar atas. Semenit sebelum dikunci lagi, peringatan *simpan pekerjaanmu* tetap muncul sekali. Istirahat bisa ditunda berapa menit aja. Kalau sudah istirahat terus balik belajar: kepakai kurang dari 3 menit, istirahatmu nanti tetap utuh; 3 menit atau lebih, nanti tinggal lanjut sisanya.
5. **Waktu habis**: *Keluar sekarang* atau *Lanjut belajar* ({{extensions}} menit atau isi sendiri), bisa diulang.

### Shortcut
- `Ctrl+K`: cari layar, materi, atau perintah.
- `Ctrl+1`…`Ctrl+0`: Dashboard, Tugas, Materi, Blitz, Review, Evaluasi, Catatan, Timer, Browser, Progres. `Ctrl+H`: Riwayat. `Ctrl+,`: Pengaturan.
- Pas terkunci: {{short}} bisa dikecilkan kayak jendela biasa (yang kelihatan layar latar dan dock; klik ikonnya di dock buat buka lagi), `Alt+Tab` pindah jendela, `Win+panah` atur posisi jendela, `Alt+F4` tutup app yang lagi dibuka. Yang tetap jalan: `Win+Shift+S`, `PrintScreen`, `Win+G`, `Win+I`, `Win+A`, `Win+V`, `Win+.`, `Win+H`, `F11`, tombol Fn. Diblokir: `Win` sendiri, `Win+R/S/E/X/D/Tab/N`, `Ctrl+Esc`, `Ctrl+Shift+Esc`, `Alt+Esc`.
- Browser: `Ctrl+T/W/L/R/N`, `Ctrl+Tab`, `Alt+←/→`, zoom `Ctrl +/−/0`.
- Media: `Spasi`, `←/→` ±5 dtk, `J/L` ±10 dtk, `A`/`B` loop, `N` catatan di detik itu. Kartu: `Spasi` balik, `1/2/3` Lupa/Ragu/Ingat.

## 2. Keluar sebelum waktu habis

Begitu waktu sesi habis, kamu selalu bebas keluar. Yang diatur di sini cuma kalau mau berhenti **sebelum** waktunya habis. Pilih modenya di **Pengaturan → Mode keluar saat belajar**; bawaannya *Sangat ketat*.

| | Santai | Ketat | Sangat ketat |
|---|---|---|---|
| Cocok buat | Baru mau bangun kebiasaan, atau jadwalnya susah ditebak | Belajar rutin | Menjelang ujian, atau sering nyerah di tengah jalan |
| Cara bukanya | Tombol **Keluar** di kanan atas, atau shortcut darurat | Cuma shortcut darurat | Cuma shortcut darurat |
| Yang harus dilakukan | Tunggu {{easyWait}} menit | Alasan {{strictWords}} kata, tunggu {{strictWait}} menit | Alasan {{reasonWords}} kata, ketik ulang satu paragraf, {{essayTitle}} {{essayWords}} kata ({{essayParagraphs}} paragraf, {{essayMinutes}} menit), tunggu {{waitMinutes}} menit |
| Streak | Tetap aman | Balik ke 0 | Balik ke 0 |
| Minimum sesi berikutnya | Nggak berubah | Nggak berubah | Naik (`max(×1,25; +30 menit)`) sampai satu sesi penuh selesai |
| Catatan di Riwayat | Keluar lebih awal | Pelanggaran | Pelanggaran |
| Laptop dimatikan pas sesi | Cuma dicatat | Pelanggaran | Pelanggaran |

**Shortcut darurat** berlaku di semua mode: tekan **`Ctrl+Alt+Shift+F12`**, terus dalam 5 detik ketik **`DARURAT`** atau **`EMERGENCY`** (dua-duanya bisa dipakai di bahasa apa pun).

**Ganti mode**: bebas sampai sesi terkunci pertama. Setelah itu, ke yang lebih ketat langsung berlaku, ke yang lebih longgar harus nunggu {{cooldownHours}} jam. Selama sesi jalan, modenya nggak bisa diganti. Situs dan app yang diblokir sama di semua mode.

Kalau Windows-nya perlu dikembalikan (misalnya taskbar hilang): tekan `Ctrl+Alt+Del`, buka Task Manager, pilih *Run new task*, terus jalankan **`%APPDATA%\{{dataFolder}}\PEMULIHAN_SISTEM.bat`**. File yang sama juga ada di folder app.

## 3. Belajar dan progres

- **Dashboard** berisi widget yang bisa ditambah, dihapus, diseret, dan diubah ukurannya lewat *Atur widget*, plus lima susunan siap pakai.
- **Blitz**: satu ronde 12 kartu, sekitar dua menit, terus berhenti sendiri. Nggak ada scroll tanpa ujung.
- **Materi sendiri** (tombol di Blitz dan Review): ambil dari PDF, Word, Excel, PowerPoint, OpenDocument, EPUB, CSV, HTML, Markdown, teks, atau subtitle video, tempel catatan, atau tulis kartunya sendiri. Filenya juga bisa diseret ke layarnya. Kartunya dibuat otomatis, terus rondenya langsung mulai.
  - Yang jadi kartu: tabel, "istilah: arti", "X adalah Y", tanya jawab, soal pilihan ganda beserta kuncinya, dan kalimat penting (isian ____). Makin rapi filenya, makin bagus kartunya.
  - Cuma dibaca di laptop ini pakai aturan tetap, tanpa internet dan tanpa AI, jadi ada kartu yang bisa kurang pas. Ubah atau buang aja di tab *Tersimpan*, atau langsung dari rondenya.
  - PDF hasil scan (gambar) dan format Office lama (`.doc`, `.xls`, `.ppt`) belum bisa dibaca.
- **Review**: pakai kotak Leitner, jadi kartu yang makin kamu ingat makin jarang muncul. Tiap kesalahan yang dicatat di Evaluasi otomatis jadi kartu.
- **XP, level, misi harian, badge, dan benteng** cuma naik dari belajar beneran: menit fokus, kartu, tugas, dan catatan. Kalau cuma buka app-nya, nggak dapat apa-apa.
- **Streak** punya pelindung, jadi bolong sehari nggak bikin semuanya hilang.
- **Rekap mingguan** bisa disimpan jadi gambar.

## 4. Kustomisasi

**Bahasa**: Indonesia atau Inggris, lewat tombol ID/EN di kanan atas. App dimuat ulang sebentar.

**Paket belajar**: Pengaturan → Buka kustomisasi → Umum. Ada sembilan paket, dari sekolah dan ekonomi sampai Bahasa Jepang, UTBK, dan CPNS.

**Dari dalam app** (Pengaturan → Buka kustomisasi): nama, warna, istilah, {{subject}}, fitur yang dipakai, preset, simulasi ujian, skala {{score}}, kartu, strategi, link cepat, akun, dan folder materi. Bisa diekspor dan diimpor jadi JSON. Disimpan di `%APPDATA%\{{dataFolder}}\kustom.json`, dan riwayatmu nggak ikut berubah.

**Aturan kunci** (mode keluar, domain, channel, app, durasi minimum, browser) ada di Pengaturan. Kalau makin ketat, langsung berlaku. Kalau makin longgar, harus nunggu {{cooldownHours}} jam (pakai jam server).

**Bawaan app** ada di `profil.json` (pengaturan) dan `konten.json` (kartu, strategi, bank darurat). Setelah mengubahnya: `npm run build:dev` (coba) atau `npm run dist` (pakai).

**Transkrip video**: taruh `.srt`/`.vtt`/`.txt` bernama sama di sebelah videonya. Untuk koleksi besar: `npm run transkrip -- <folder subtitle>`.

## 5. Yang terjadi pas terkunci

| Lapisan | Cara kerja |
|---|---|
| Shell | Layar latar di tiap monitor dan dock menggantikan desktop dan taskbar. |
| Hook keyboard | `{{helper}}` (C#, dibuat dengan `csc.exe` bawaan Windows). |
| Registry | Cuma HKCU: `Policies\System` (bila diizinkan) dan `Run\{{dataFolder}}`. |
| Task Scheduler | Task `{{dataFolder}}` saat logon, tanpa admin. |
| Monitor proses | Tiap 1,5 dtk. App di luar daftar yang punya jendela ditutup (production). Proses sistem nggak pernah disentuh. |
| Filter web | Cuma domain di allowlist. YouTube cuma channel yang diizinkan; Shorts, rekomendasi, dan komentar disembunyikan. Iklan diblokir. |
| Watchdog | Menyalakan app lagi kalau mati pas sesi, dan sesinya lanjut. |

Nilai asli sistem disimpan ke `snapshot.json` sebelum ada perubahan, terus dikembalikan dan dicocokkan lagi pas sesi selesai.

## 6. Data

`%APPDATA%\{{dataFolder}}\`: `fortress.db` (riwayat berantai SHA-256 yang nggak bisa diubah, catatan, Error Log, {{score}}, kartu), `kustom.json`, `snapshot.json`, `session-state.json`, `chromium\` (login browser), `Unduhan\`, `logs\`.

## 7. Batasannya

- `Ctrl+Alt+Del`, tombol power, Safe Mode, dan akun Windows lain nggak bisa diblokir. Restart di tengah sesi dicatat sebagai pelanggaran (di mode *Santai* cuma dicatat), dan sesinya lanjut setelah login.
- `DisableTaskMgr` biasanya butuh hak admin. App ini nggak memintanya, jadi lapisan itu dilewati dan dicatat di log.
- Riwayat masih bisa *dihapus* semuanya pas app nggak jalan. Yang ketahuan itu kalau isinya *diubah*.
- App yang diizinkan bisa membuka app lain (link di Word, File Explorer, terminal di dalam editor kode). App yang kebuka dari situ ditutup ≤1,5 dtk di production, tapi terminal di dalam app yang diizinkan nggak bisa dibatasi.
- Google bisa menolak login atau minta captcha. Adblock cuma mengenali domain, jadi ada iklan yang bisa lolos.
- Video `.ts` butuh ffmpeg yang terpasang di Windows. docx/pptx nggak bisa dibuka langsung di dalam app. Buka lewat Word/PowerPoint, atau jadikan kartu lewat *Materi sendiri*.
- Exe-nya belum punya tanda tangan digital, jadi SmartScreen bisa kasih peringatan pas pertama dibuka.
- Butuh Windows 10 atau 11 versi 64-bit; Windows 32-bit nggak didukung Electron.
- Pasang di SSD internal. Dari harddisk eksternal atau USB, app bisa patah-patah atau berhenti kalau sambungannya putus.

## 8. Mengembangkan dan menguji

| Perintah | Isi |
|---|---|
| `npm run uji` | Semua pengecekan tanpa ngunci laptop (±2 menit): tipe, unit test, uji semua fitur dan demo web dalam dua bahasa, audit tampilan di beberapa ukuran layar |
| `npm run build:web` | Halaman web dan demonya ke `out-web/`; diuji dengan `node scripts/demo/cek-halaman.mjs` dan `node scripts/demo/cek-web.mjs` |
| `npm run cek` | Uji fungsi build dev yang sudah ada |
| `node scripts/demo/potret.mjs [folder]` | Foto semua layar |
| `npm test`, `npm run typecheck` | Unit test, pemeriksaan tipe |
| `npm run icon` | Buat ulang ikon setelah mengganti warna aksen |
| `node scripts/demo/m5-lock.mjs` | **Mengunci laptop ±1 menit** (dev). Simpan pekerjaan dulu. |

## 9. Mengaktifkan production

1. Simpan kerjaanmu dan tutup app lain. Selama sesi, app lain yang punya jendela **ditutup**.
2. Pastikan kamu tahu cara menjalankan `PEMULIHAN_SISTEM.bat`: Ctrl+Alt+Del → Task Manager → *Run new task* → pilih file itu. Tempatnya di folder app, dan setelah app dibuka sekali juga ada di `%APPDATA%\{{dataFolder}}`.
3. `npm run dist`, lalu jalankan `dist\win-unpacked\{{name}}.exe`.
4. Coba dulu pakai sesi **Atur sendiri** yang pendek, misalnya 5 menit.

Kalau app-nya sudah terpasang dan mau pasang build baru: `scripts\pasang-build-baru.ps1` (menolak jalan selama sesi aktif).
