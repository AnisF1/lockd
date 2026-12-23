import { ISI } from '../i18n/isi'
import type { AccentId, DeckCard, StrategyDef, SubjectDef } from '../profileCore'
import cpns from './cpns.json'
import utbk from './utbk.json'

// ---------- Paket belajar: subjek, kartu, strategi, dan timer siap pakai ----------
// Memasang paket = menyimpan bagian-bagian ini sebagai kustomisasi (sama seperti mengisi layar Kustomisasi sendiri),
// jadi aturan kunci, situs, dan app tidak ikut berubah, dan "Kembalikan bawaan" tetap berlaku.

/** Teks dua bahasa: dikembalikan dalam bahasa Indonesia, padanan Inggrisnya masuk kamus isi. */
const d = (id: string, en: string): string => {
  ISI[id] ??= en
  return id
}
const subj = (id: string, label: string, short: string, color: string, errors: string[], scored = true): SubjectDef => ({ id, label, short, color, scored, errorCategories: errors })
const card = (topic: string, front: string, back: string, ex?: string): DeckCard => ({ topic, front, back, ...(ex ? { ex } : {}) })
const strat = (id: string, skill: string, title: string, m: string, formula: string, hacks: string[], trap: string, drill: string): StrategyDef => ({ id, skill, title, m, formula, hacks, trap, drill })

export interface Pack {
  id: string
  label: string
  desc: string
  icon: string
  accent: AccentId
  /** null = profil bawaan app. */
  patch: Record<string, unknown> | null
}

const E = {
  konsep: d('Konsep belum paham', 'Concept unclear'),
  baca: d('Salah baca soal', 'Misread the question'),
  hitung: d('Salah hitung', 'Calculation slip'),
  waktu: d('Waktu habis', 'Ran out of time'),
  lupa: d('Lupa definisi', 'Forgot the definition'),
  rumus: d('Lupa rumus', 'Forgot the formula'),
  tertukar: d('Tertukar', 'Mixed up'),
  sumber: d('Sumber kurang', 'Not enough sources'),
  struktur: d('Struktur berantakan', 'Weak structure')
}
const S = {
  soal: strat('u-soal', 'U', d('Latihan soal', 'Practice problems'), 'latihan|soal|kuis|quiz|exercise|tryout|test', d('Kerjakan tanpa nyontek → tandai yang ragu → koreksi → catat kenapa salah', 'Solve without help → flag doubts → check → note why you missed it'), [d('Kasih batas waktu per soal. Kalau mentok, lewati dulu dan balik lagi di akhir.', 'Cap the time per problem; skip when stuck, return at the end.'), d('Tulis langkahnya, jangan cuma jawabannya.', 'Write the steps, not just the answer.'), d('Tiap salah, masukkan ke Error Log plus aturan barunya.', 'Every miss goes into the Error Log with a new rule.')], d('Baca pembahasan, terus merasa sudah bisa.', 'Reading the solution and feeling like you can do it.'), d('Ulangi 3 soal yang kemarin salah tanpa lihat pembahasan.', "Redo 3 problems you missed yesterday without the solution.")),
  video: strat('u-video', 'U', d('Belajar dari video', 'Learning from video'), 'kuliah|video|lecture|rekaman|pertemuan|kelas|class', d('Nonton 10 menit → jeda → tulis 3 poin tanpa diputar ulang', 'Watch 10 minutes → pause → write 3 points without rewinding'), [d('Tekan N buat bikin catatan di detik itu.', 'Press N for a timestamped note.'), d('Pakai kecepatan 1,25× buat bagian yang sudah kamu tahu.', 'Use 1.25× speed for parts you already know.'), d('Terakhir, bikin 3 kartu Review.', 'Finish by making 3 review cards.')], d('Nonton sampai habis tanpa nulis apa-apa.', 'Watching passively to the end without writing anything.'), d('Rangkum satu video jadi 5 kalimat tanpa diputar ulang.', 'Summarise one video in 5 sentences without rewatching.')),
  baca: strat('u-baca', 'U', d('Membaca buku & modul', 'Reading books & modules'), 'buku|modul|bab|chapter|book|jurnal|paper', d('Lihat judul & ringkasan → bikin pertanyaan → baca buat cari jawabannya → tutup buku & jawab', 'Skim titles & summary → write questions → read to answer → close the book & answer'), [d('Ubah tiap subjudul jadi pertanyaan.', 'Turn every subheading into a question.'), d('Tandai maksimal satu kalimat per paragraf.', 'Highlight at most one sentence per paragraph.'), d('Bikin contoh sendiri buat tiap konsep.', 'Write your own example for each concept.')], d('Hampir semua kalimat ditandai.', 'Highlighting almost every sentence.'), d('Tulis 5 pertanyaan dari satu bab, jawab besok pagi.', 'Write 5 questions from one chapter, answer them tomorrow morning.')),
  rumus: strat('u-rumus', 'U', d('Rumus & definisi', 'Formulas & definitions'), 'rumus|formula|definisi|glosarium|cheat', d('Tahu asalnya → tulis dari ingatan → pakai di satu soal', 'Know where it comes from → write it from memory → use it in one problem'), [d('Tulis arti dan satuan setiap simbol.', 'Write the meaning and unit of every symbol.'), d('Coba turunkan sendiri minimal sekali.', 'Derive it yourself at least once.'), d('Bikin kartu: depannya kapan dipakai, belakangnya rumusnya.', 'Make a card: front is when to use it, back is the formula.')], d('Hafal rumusnya tapi nggak tahu kapan dipakai.', 'Knowing the formula but not when to use it.'), d('Tulis semua rumus satu bab dalam 3 menit.', 'Write every formula of one chapter in 3 minutes.'))
}
const strategi = (...items: StrategyDef[]) => ({ label: d('Strategi', 'Strategy'), names: { U: d('Umum', 'General') }, items })
const teks = (topic: string, commitment: string) => ({ greeting: '', targetTitle: '', commitment, placeholders: {}, _topic: topic })
const paket = (topic: string, commitment: string, rest: Record<string, unknown>): Record<string, unknown> => {
  const { _topic, ...text } = teks(topic, commitment)
  return { app: { topic: _topic }, text, ...rest }
}
const janji = d('Aku janji belajar fokus selama {jam} jam', 'I commit to focused study for {jam} hours')

// ---------- sekolah ----------
const MTK = d('Matematika', 'Mathematics')
const IPA = d('IPA', 'Science')
const sekolah = paket(d('pelajaran sekolah', 'school'), janji, {
  subjects: [
    subj('Matematika', MTK, 'M', '#2f86eb', [E.hitung, E.rumus, E.baca, E.waktu]),
    subj('IPA', IPA, 'A', '#0a9d74', [E.konsep, E.rumus, d('Satuan keliru', 'Wrong unit'), E.baca]),
    subj('IPS', d('IPS', 'Social studies'), 'S', '#cc7a00', [E.lupa, E.tertukar, d('Urutan peristiwa', 'Order of events')]),
    subj('BIndo', d('Bahasa Indonesia', 'Indonesian'), 'BI', '#dd4f8b', [d('Ide pokok', 'Main idea'), d('Ejaan', 'Spelling'), E.baca]),
    subj('BIng', d('Bahasa Inggris', 'English'), 'E', '#8b6cf0', [d('Kosakata', 'Vocabulary'), d('Tata bahasa', 'Grammar'), E.baca])
  ],
  defaults: { planSubjects: ['Matematika', 'IPA', 'BIng'], mistakeSubject: 'Matematika', scoreSubject: 'Matematika' },
  decks: [
    {
      id: 'mtk', label: MTK, hint: d('Tulis rumusnya dulu', 'Write the formula first'), tone: 'accent',
      cards: [
        card(d('Geometri', 'Geometry'), d('Luas segitiga', 'Area of a triangle'), '½ × a × t'),
        card('Geometri', d('Luas lingkaran', 'Area of a circle'), 'π r²'),
        card('Geometri', d('Keliling lingkaran', 'Circumference of a circle'), '2 π r'),
        card('Geometri', d('Teorema Pythagoras', 'Pythagorean theorem'), 'a² + b² = c²', d('c = sisi miring', 'c = hypotenuse')),
        card('Geometri', d('Volume tabung', 'Volume of a cylinder'), 'π r² t'),
        card('Geometri', d('Volume bola', 'Volume of a sphere'), '4/3 π r³'),
        card('Geometri', d('Jumlah sudut segitiga', 'Sum of angles in a triangle'), '180°'),
        card(d('Aljabar', 'Algebra'), d('Rumus kuadrat (abc)', 'Quadratic formula'), 'x = (−b ± √(b² − 4ac)) / 2a'),
        card('Aljabar', '(a + b)²', 'a² + 2ab + b²'),
        card('Aljabar', 'a² − b²', '(a + b)(a − b)'),
        card('Aljabar', d('Gradien garis lewat dua titik', 'Slope through two points'), '(y₂ − y₁) / (x₂ − x₁)'),
        card('Aljabar', 'aᵐ × aⁿ', 'aᵐ⁺ⁿ'),
        card(d('Trigonometri', 'Trigonometry'), 'sin² x + cos² x', '1'),
        card('Trigonometri', 'sin 30°', '½'),
        card('Trigonometri', 'tan 45°', '1')
      ]
    },
    {
      id: 'ipa', label: IPA, hint: d('Jelaskan dengan kata sendiri', 'Explain it in your own words'), tone: 'ok',
      cards: [
        card(d('Fisika', 'Physics'), d('Hukum II Newton', "Newton's second law"), 'F = m × a'),
        card('Fisika', d('Kecepatan rata-rata', 'Average velocity'), d('perpindahan ÷ waktu', 'displacement ÷ time')),
        card('Fisika', d('Hukum Ohm', "Ohm's law"), 'V = I × R'),
        card('Fisika', d('Energi kinetik', 'Kinetic energy'), '½ m v²'),
        card('Fisika', d('Satuan gaya', 'Unit of force'), 'newton (N)'),
        card('Fisika', d('Satuan daya', 'Unit of power'), 'watt (W)'),
        card(d('Kimia', 'Chemistry'), d('Rumus kimia air', 'Chemical formula of water'), 'H₂O'),
        card('Kimia', d('Rumus kimia garam dapur', 'Chemical formula of table salt'), 'NaCl'),
        card('Kimia', d('pH larutan netral pada 25 °C', 'pH of a neutral solution at 25 °C'), '7'),
        card('Kimia', d('Partikel bermuatan negatif dalam atom', 'Negatively charged particle in an atom'), d('elektron', 'electron')),
        card(d('Biologi', 'Biology'), d('Tempat respirasi aerob utama di dalam sel', 'Main site of aerobic respiration in a cell'), d('mitokondria', 'mitochondria')),
        card('Biologi', d('Proses tumbuhan membuat glukosa dari CO₂ dan air dengan cahaya', 'How plants make glucose from CO₂ and water using light'), d('fotosintesis', 'photosynthesis')),
        card('Biologi', d('Pembuluh yang membawa darah keluar dari jantung', 'Vessels carrying blood away from the heart'), d('arteri', 'arteries')),
        card('Biologi', d('Jumlah kromosom sel tubuh manusia', 'Number of chromosomes in a human body cell'), '46')
      ]
    }
  ],
  strategies: strategi(S.soal, S.rumus, S.baca, S.video)
})

// ---------- kuliah ----------
const kuliah = paket(d('kuliah', 'university'), janji, {
  subjects: [
    subj('Kuliah', d('Materi kuliah', 'Lectures'), 'K', '#2f86eb', [E.konsep, E.lupa, E.tertukar]),
    subj('Bacaan', d('Bacaan & jurnal', 'Readings & papers'), 'B', '#0a9d74', [d('Ide pokok', 'Main idea'), d('Metode tidak dipahami', 'Method unclear'), E.lupa]),
    subj('Tugas', d('Tugas & laporan', 'Assignments'), 'T', '#cc7a00', [E.struktur, E.sumber, E.waktu]),
    subj('Riset', d('Riset & skripsi', 'Research & thesis'), 'R', '#8b6cf0', [d('Rumusan masalah kabur', 'Vague research question'), E.sumber, d('Analisis keliru', 'Wrong analysis')], false),
    subj('Ujian', d('Persiapan ujian', 'Exam prep'), 'U', '#dd4f8b', [E.baca, E.waktu, E.rumus])
  ],
  defaults: { planSubjects: ['Kuliah', 'Bacaan', 'Tugas'], mistakeSubject: 'Ujian', scoreSubject: 'Ujian' },
  decks: [
    {
      id: 'riset', label: d('Riset & statistik', 'Research & statistics'), hint: d('Sebutkan istilahnya', 'Name the term'), tone: 'accent',
      cards: [
        card(d('Metode', 'Methods'), d('Dugaan sementara yang bisa diuji', 'A testable tentative claim'), d('hipotesis', 'hypothesis')),
        card('Metode', d('Alat ukur mengukur apa yang seharusnya diukur', 'The instrument measures what it is meant to measure'), d('validitas', 'validity')),
        card('Metode', d('Hasil konsisten bila pengukuran diulang', 'Results stay consistent when repeated'), d('reliabilitas', 'reliability')),
        card('Metode', d('Setiap anggota populasi punya peluang sama untuk terpilih', 'Every member of the population has an equal chance of selection'), d('sampel acak sederhana', 'simple random sample')),
        card('Metode', d('Rangkuman singkat isi artikel di bagian awal', 'Short summary at the start of a paper'), d('abstrak', 'abstract')),
        card('Metode', d('Mengambil kata orang lain tanpa menyebut sumber', "Using someone's words without credit"), d('plagiarisme', 'plagiarism')),
        card(d('Statistika', 'Statistics'), d('Nilai tengah data yang sudah diurutkan', 'Middle value of ordered data'), 'median'),
        card('Statistika', d('Nilai yang paling sering muncul', 'Most frequent value'), d('modus', 'mode')),
        card('Statistika', d('Akar dari varians', 'Square root of the variance'), d('simpangan baku', 'standard deviation')),
        card('Statistika', d('Menolak H₀ padahal H₀ benar', 'Rejecting a true H₀'), d('galat tipe I', 'type I error')),
        card('Statistika', d('Gagal menolak H₀ padahal H₀ salah', 'Failing to reject a false H₀'), d('galat tipe II', 'type II error')),
        card('Statistika', d('Rentang nilai koefisien korelasi Pearson', 'Range of the Pearson correlation'), d('−1 sampai 1', '−1 to 1'), d('Korelasi belum tentu sebab-akibat.', 'Correlation is not causation.'))
      ]
    },
    {
      id: 'teknik', label: d('Teknik belajar', 'Study techniques'), hint: d('Sebut namanya dulu, baru balik', 'Name it before flipping'), tone: 'ok',
      cards: [
        card('Teknik belajar', d('Mengingat kembali tanpa melihat catatan', 'Recalling without looking at notes'), 'active recall'),
        card('Teknik belajar', d('Mengulang materi dengan jarak yang makin panjang', 'Reviewing at growing intervals'), 'spaced repetition'),
        card('Teknik belajar', d('Mencampur beberapa topik dalam satu sesi latihan', 'Mixing several topics in one practice session'), 'interleaving'),
        card('Teknik belajar', d('Menjelaskan materi dengan bahasa sederhana seolah mengajar', 'Explaining the material simply, as if teaching'), d('teknik Feynman', 'Feynman technique'))
      ]
    }
  ],
  strategies: strategi(S.baca, S.video, S.soal, S.rumus)
})

// ---------- ekonomi ----------
const MIKRO = d('Mikroekonomi', 'Microeconomics')
const MAKRO = d('Makroekonomi', 'Macroeconomics')
const ekonomi = paket(d('ekonomi', 'economics'), janji, {
  subjects: [
    subj('Mikro', MIKRO, 'I', '#2f86eb', [E.konsep, d('Salah geser kurva', 'Shifted the wrong curve'), E.hitung]),
    subj('Makro', MAKRO, 'A', '#0a9d74', [E.konsep, d('Salah arah dampak', 'Wrong direction of effect'), E.lupa]),
    subj('Metrika', d('Statistika & ekonometrika', 'Statistics & econometrics'), 'E', '#cc7a00', [d('Salah pilih uji', 'Wrong test'), d('Salah tafsir koefisien', 'Misread a coefficient'), E.hitung]),
    subj('Keuangan', d('Keuangan & akuntansi', 'Finance & accounting'), 'K', '#dd4f8b', [d('Salah pos', 'Wrong account'), E.rumus, E.hitung]),
    subj('Riset', d('Riset & skripsi', 'Research & thesis'), 'R', '#8b6cf0', [E.sumber, E.struktur], false)
  ],
  defaults: { planSubjects: ['Mikro', 'Makro', 'Metrika'], mistakeSubject: 'Mikro', scoreSubject: 'Mikro' },
  decks: [
    {
      id: 'mikro', label: MIKRO, hint: d('Sebutkan istilah atau rumusnya', 'Name the term or formula'), tone: 'accent',
      cards: [
        card(MIKRO, d('Nilai alternatif terbaik yang dikorbankan', 'Value of the best alternative given up'), d('biaya peluang', 'opportunity cost')),
        card('Mikroekonomi', d('% perubahan jumlah diminta ÷ % perubahan harga', '% change in quantity demanded ÷ % change in price'), d('elastisitas harga permintaan', 'price elasticity of demand')),
        card('Mikroekonomi', d('Barang yang permintaannya turun saat pendapatan naik', 'Good whose demand falls as income rises'), d('barang inferior', 'inferior good')),
        card('Mikroekonomi', d('Selisih antara kesediaan membayar dan harga', 'Willingness to pay minus price'), d('surplus konsumen', 'consumer surplus')),
        card('Mikroekonomi', d('Dampak kegiatan ekonomi pada pihak ketiga', 'Effect of an activity on third parties'), d('eksternalitas', 'externality')),
        card('Mikroekonomi', d('Syarat laba maksimum perusahaan', 'Profit-maximising condition'), 'MR = MC'),
        card('Mikroekonomi', d('Pasar dengan satu penjual', 'Market with a single seller'), d('monopoli', 'monopoly')),
        card('Mikroekonomi', d('Keadaan saat tak ada pemain yang untung bila mengubah strateginya sendirian', 'No player gains by changing strategy alone'), d('ekuilibrium Nash', 'Nash equilibrium'))
      ]
    },
    {
      id: 'makro', label: MAKRO, hint: d('Sebutkan istilah atau rumusnya', 'Name the term or formula'), tone: 'ok',
      cards: [
        card(MAKRO, d('PDB menurut pengeluaran', 'GDP by expenditure'), 'C + I + G + (X − M)'),
        card('Makroekonomi', d('Nilai PDB dengan harga tahun dasar', 'GDP valued at base-year prices'), d('PDB riil', 'real GDP')),
        card('Makroekonomi', d('Kenaikan harga umum yang terus-menerus', 'Sustained rise in the general price level'), d('inflasi', 'inflation')),
        card('Makroekonomi', d('Pengganda pengeluaran sederhana', 'Simple spending multiplier'), '1 / (1 − MPC)'),
        card('Makroekonomi', d('Suku bunga riil (perkiraan)', 'Real interest rate (approx.)'), d('suku bunga nominal − inflasi', 'nominal rate − inflation')),
        card('Makroekonomi', d('Hubungan inflasi dan pengangguran jangka pendek', 'Short-run inflation–unemployment relationship'), d('kurva Phillips', 'Phillips curve')),
        card('Makroekonomi', d('Persamaan kuantitas uang', 'Quantity equation of money'), 'M × V = P × Y')
      ]
    },
    {
      id: 'metrika', label: d('Ekonometrika', 'Econometrics'), hint: d('Sebutkan istilahnya', 'Name the term'), tone: 'warn',
      cards: [
        card(d('Ekonometrika', 'Econometrics'), d('Varians galat tidak konstan', 'Error variance is not constant'), d('heteroskedastisitas', 'heteroskedasticity')),
        card('Ekonometrika', d('Variabel bebas saling berkorelasi tinggi', 'Regressors highly correlated with each other'), d('multikolinearitas', 'multicollinearity')),
        card('Ekonometrika', d('Galat berkorelasi antarwaktu', 'Errors correlated over time'), d('autokorelasi', 'autocorrelation')),
        card('Ekonometrika', d('Bagian variasi Y yang dijelaskan model', 'Share of the variation in Y explained by the model'), 'R²'),
        card('Ekonometrika', d('Variabel bebas berkorelasi dengan galat', 'Regressor correlated with the error term'), d('endogenitas', 'endogeneity')),
        card('Ekonometrika', d('Membandingkan perubahan kelompok perlakuan dan kontrol', 'Comparing changes in treated and control groups'), 'difference-in-differences')
      ]
    }
  ],
  strategies: strategi(S.baca, S.soal, S.rumus, S.video)
})

// ---------- bahasa Inggris (kartunya memang berbahasa Inggris) ----------
const pv = (front: string, back: string, ex: string) => card('Phrasal verbs', front, back, ex)
const col = (front: string, back: string, ex: string) => card('Collocations', front, back, ex)
const irr = (v: string, forms: string) => card('Irregular verbs', `${v} → past, past participle`, forms)
const inggris = paket(d('Bahasa Inggris', 'English'), janji, {
  subjects: [
    subj('Vocabulary', d('Kosakata', 'Vocabulary'), 'V', '#2f86eb', [d('Arti keliru', 'Wrong meaning'), 'Collocation', d('Ejaan', 'Spelling')]),
    subj('Grammar', d('Tata bahasa', 'Grammar'), 'G', '#0a9d74', ['Tenses', 'Articles', 'Prepositions', 'Subject–verb agreement']),
    subj('Reading', d('Membaca', 'Reading'), 'R', '#cc7a00', [d('Ide pokok', 'Main idea'), d('Parafrase tidak dikenali', 'Missed the paraphrase'), E.waktu]),
    subj('Listening', d('Menyimak', 'Listening'), 'L', '#dd4f8b', [d('Terlewat', 'Missed it'), d('Terkecoh', 'Distractor'), d('Ejaan', 'Spelling')]),
    subj('Speaking', d('Berbicara', 'Speaking'), 'S', '#8b6cf0', [d('Terlalu banyak jeda', 'Too many pauses'), d('Pelafalan', 'Pronunciation')], false),
    subj('Writing', d('Menulis', 'Writing'), 'W', '#0891b2', [E.struktur, 'Cohesion', d('Tata bahasa', 'Grammar')], false)
  ],
  defaults: { planSubjects: ['Vocabulary', 'Reading', 'Listening', 'Grammar'], mistakeSubject: 'Grammar', scoreSubject: 'Reading' },
  timers: {
    exams: [
      { id: 'baca', label: d('Baca cepat', 'Reading sprint'), icon: 'book', note: d('20 menit membaca, 5 menit merangkum.', '20 minutes reading, 5 minutes summarising.'), phases: [{ label: d('Baca', 'Read'), minutes: 20 }, { label: d('Rangkum', 'Summarise'), minutes: 5 }] },
      { id: 'tulis', label: d('Esai', 'Essay'), icon: 'pen', note: d('5 menit rencana, 30 menit menulis, 5 menit cek ulang.', '5 minutes planning, 30 writing, 5 checking.'), phases: [{ label: d('Rencana', 'Plan'), minutes: 5 }, { label: d('Tulis', 'Write'), minutes: 30 }, { label: d('Periksa', 'Check'), minutes: 5 }] },
      { id: 'bicara', label: d('Berbicara', 'Speaking'), icon: 'mic', note: d('1 menit persiapan, 2 menit bicara, 2 menit evaluasi rekaman.', '1 minute to prepare, 2 to speak, 2 to review the recording.'), phases: [{ label: d('Siap-siap', 'Prepare'), minutes: 1 }, { label: d('Mulai bicara', 'Speak'), minutes: 2 }, { label: d('Evaluasi rekaman', 'Review the recording'), minutes: 2 }] }
    ],
    defaultExam: 'baca',
    pomodoro: { focus: 25, rest: 5 }
  },
  decks: [
    {
      id: 'vocab', label: 'Phrasal verbs & collocations', hint: d('Ucapkan jawabannya dengan suara', 'Say the answer out loud'), tone: 'accent',
      cards: [
        pv('to stop trying', 'give up', 'Don’t give up after one bad day.'),
        pv('to postpone', 'put off', 'She put off the meeting until Friday.'),
        pv('to discover by chance', 'come across', 'I came across an old photo.'),
        pv('to tolerate', 'put up with', 'I can’t put up with the noise.'),
        pv('to continue', 'carry on', 'Carry on with your work.'),
        pv('to investigate', 'look into', 'The team is looking into the problem.'),
        pv('to have none left', 'run out of', 'We ran out of time.'),
        pv('to take care of', 'look after', 'He looks after his sister.'),
        pv('to cancel', 'call off', 'The match was called off.'),
        pv('to think of an idea', 'come up with', 'She came up with a plan.'),
        pv('to have a good relationship', 'get along with', 'I get along with my classmates.'),
        pv('to look forward with pleasure', 'look forward to', 'I look forward to meeting you.'),
        col('___ a decision', 'make', 'You need to make a decision.'),
        col('___ research', 'do', 'They do research on climate.'),
        col('___ attention', 'pay', 'Please pay attention.'),
        col('___ a risk', 'take', 'Sometimes you have to take a risk.'),
        col('___ rain (very strong)', 'heavy', 'Heavy rain is expected.'),
        col('___ progress', 'make', 'You are making progress.')
      ]
    },
    {
      id: 'irregular', label: 'Irregular verbs', hint: d('Sebutkan bentuk kedua dan ketiga', 'Say both forms'), tone: 'ok',
      cards: [irr('begin', 'began, begun'), irr('break', 'broke, broken'), irr('choose', 'chose, chosen'), irr('drink', 'drank, drunk'), irr('fall', 'fell, fallen'), irr('forget', 'forgot, forgotten'), irr('know', 'knew, known'), irr('lie (down)', 'lay, lain'), irr('rise', 'rose, risen'), irr('speak', 'spoke, spoken'), irr('teach', 'taught, taught'), irr('write', 'wrote, written')]
    }
  ],
  strategies: strategi(S.video, S.baca, S.soal)
})

// ---------- bahasa Jepang ----------
const kana = 'あa いi うu えe おo かka きki くku けke こko さsa しshi すsu せse そso たta ちchi つtsu てte とto なna にni ぬnu ねne のno はha ひhi ふfu へhe ほho まma みmi むmu めme もmo やya ゆyu よyo らra りri るru れre ろro わwa をo んn'
const kata = 'アa イi ウu エe オo カka キki クku ケke コko サsa シshi スsu セse ソso タta チchi ツtsu テte トto ナna ニni ヌnu ネne ノno ハha ヒhi フfu ヘhe ホho マma ミmi ムmu メme モmo ヤya ユyu ヨyo ラra リri ルru レre ロro ワwa ヲo ンn'
const huruf = (list: string, topic: string) => list.split(' ').map((x) => card(topic, x[0], x.slice(1)))
const KANJI = 'Kanji N5'
const jepang = paket(d('Bahasa Jepang', 'Japanese'), janji, {
  subjects: [
    subj('Kana', 'Kana', 'K', '#dd4f8b', [d('Huruf mirip', 'Look-alike characters'), d('Vokal panjang', 'Long vowels')]),
    subj('Kanji', 'Kanji', 'J', '#2f86eb', [d('Cara baca keliru', 'Wrong reading'), d('Arti keliru', 'Wrong meaning')]),
    subj('Kosakata', d('Kosakata', 'Vocabulary'), 'V', '#0a9d74', [d('Arti keliru', 'Wrong meaning'), E.tertukar]),
    subj('Bunpou', d('Tata bahasa', 'Grammar'), 'B', '#cc7a00', [d('Partikel は/が', 'Particles は/が'), d('Partikel に/で', 'Particles に/で'), d('Konjugasi', 'Conjugation')]),
    subj('Choukai', d('Menyimak', 'Listening'), 'C', '#8b6cf0', [d('Terlewat', 'Missed it'), d('Terkecoh', 'Distractor')])
  ],
  defaults: { planSubjects: ['Kana', 'Kosakata', 'Bunpou'], mistakeSubject: 'Bunpou', scoreSubject: 'Kosakata' },
  decks: [
    { id: 'hiragana', label: 'Hiragana', hint: d('Ucapkan bunyinya', 'Say the sound'), tone: 'danger', cards: huruf(kana, 'Hiragana') },
    { id: 'katakana', label: 'Katakana', hint: d('Ucapkan bunyinya', 'Say the sound'), tone: 'accent', cards: huruf(kata, 'Katakana') },
    {
      id: 'kanji', label: KANJI, hint: d('Sebutkan artinya', 'Say the meaning'), tone: 'ok',
      cards: [card(KANJI, '一', d('satu', 'one')), card(KANJI, '二', d('dua', 'two')), card(KANJI, '三', d('tiga', 'three')), card(KANJI, '四', d('empat', 'four')), card(KANJI, '五', d('lima', 'five')), card(KANJI, '六', d('enam', 'six')), card(KANJI, '七', d('tujuh', 'seven')), card(KANJI, '八', d('delapan', 'eight')), card(KANJI, '九', d('sembilan', 'nine')), card(KANJI, '十', d('sepuluh', 'ten')), card(KANJI, '日', d('hari, matahari', 'day, sun')), card(KANJI, '月', d('bulan', 'month, moon')), card(KANJI, '火', d('api', 'fire')), card(KANJI, '水', d('air', 'water')), card(KANJI, '木', d('pohon', 'tree')), card(KANJI, '金', d('emas, uang', 'gold, money')), card(KANJI, '土', d('tanah', 'earth')), card(KANJI, '人', d('orang', 'person')), card(KANJI, '山', d('gunung', 'mountain')), card(KANJI, '川', d('sungai', 'river'))]
    }
  ],
  strategies: strategi(S.video, S.soal, S.baca)
})

// ---------- koding ----------
const KOMP = d('Kompleksitas', 'Complexity')
const SD = d('Struktur data', 'Data structures')
const koding = paket(d('pemrograman', 'programming'), janji, {
  subjects: [
    subj('Dasar', d('Dasar', 'Basics'), 'D', '#2f86eb', [d('Sintaks', 'Syntax'), d('Tipe data', 'Data types'), d('Perulangan & batas', 'Loops & bounds'), d('Salah baca pesan error', 'Misread the error message')]),
    subj('Algoritma', d('Struktur Data & Algoritma', 'Data Structures & Algorithms'), 'A', '#0a9d74', [d('Kasus tepi', 'Edge case'), KOMP, d('Rekursi', 'Recursion'), d('Indeks meleset satu', 'Off by one')]),
    subj('Web', 'Web & API', 'W', '#cc7a00', ['HTML/CSS', 'State & render', d('Asinkron', 'Async'), 'HTTP & API', d('Keamanan', 'Security')]),
    subj('BasisData', d('Basis Data', 'Databases'), 'B', '#dd4f8b', ['JOIN', d('Indeks', 'Indexes'), d('Normalisasi', 'Normalisation'), d('Transaksi', 'Transactions')]),
    subj('Proyek', d('Proyek', 'Projects'), 'P', '#8b6cf0', [d('Tidak diuji', 'Not tested'), 'Git', d('Struktur kode', 'Code structure')], false)
  ],
  defaults: { planSubjects: ['Dasar', 'Algoritma', 'Proyek'], mistakeSubject: 'Algoritma', scoreSubject: 'Algoritma' },
  timers: {
    exams: [
      { id: 'soal', label: d('Satu soal', 'One problem'), icon: 'code', note: d('45 menit: pahami, rancang, tulis, tes.', '45 minutes: understand, design, write, test.'), phases: [{ label: d('Pahami & contoh', 'Understand & examples'), minutes: 5 }, { label: d('Rancang', 'Design'), minutes: 10 }, { label: d('Tulis kode', 'Write code'), minutes: 20 }, { label: d('Uji & rapikan', 'Test & tidy'), minutes: 10 }] },
      { id: 'debug', label: 'Debug', icon: 'wrench', note: d('25 menit dulu sebelum minta bantuan.', '25 minutes before asking for help.'), phases: [{ label: d('Ulangi bug-nya', 'Reproduce the bug'), minutes: 5 }, { label: d('Persempit penyebab', 'Narrow the cause'), minutes: 15 }, { label: d('Perbaiki & uji', 'Fix & test'), minutes: 5 }] }
    ],
    defaultExam: 'soal',
    pomodoro: { focus: 25, rest: 5 }
  },
  decks: [
    {
      id: 'konsep', label: d('Konsep', 'Concepts'), hint: d('Jelaskan pakai kata-katamu sendiri dulu', 'Explain it in your own words first'), tone: 'accent',
      cards: [
        card(KOMP, d('Pencarian biner', 'Binary search'), 'O(log n)', d('Data harus terurut', 'Data must be sorted')),
        card(KOMP, 'Merge sort', 'O(n log n)', d('Butuh memori tambahan O(n)', 'Needs O(n) extra memory')),
        card(KOMP, d('Akses elemen array lewat indeks', 'Array access by index'), 'O(1)'),
        card(KOMP, d('Dua perulangan bersarang sepanjang n', 'Two nested loops over n'), 'O(n²)'),
        card(KOMP, d('Menyisipkan di awal array', 'Inserting at the start of an array'), 'O(n)', d('Semua elemen digeser', 'Every element shifts')),
        card(SD, d('Terakhir masuk, pertama keluar', 'Last in, first out'), 'stack (LIFO)'),
        card(SD, d('Pertama masuk, pertama keluar', 'First in, first out'), 'queue (FIFO)'),
        card(SD, d('Struktur untuk selalu mengambil nilai terkecil dengan cepat', 'Structure for quickly taking the smallest value'), 'heap / priority queue'),
        card(SD, d('Penelusuran graf per lapis', 'Graph traversal level by level'), d('BFS, memakai queue', 'BFS, using a queue')),
        card(SD, d('Penelusuran graf sedalam mungkin', 'Graph traversal as deep as possible'), d('DFS, memakai stack atau rekursi', 'DFS, using a stack or recursion')),
        card('HTTP', '200', 'OK'),
        card('HTTP', '201', 'Created'),
        card('HTTP', '301', 'Moved Permanently'),
        card('HTTP', '400', 'Bad Request'),
        card('HTTP', '401', d('Unauthorized: belum masuk', 'Unauthorized: not signed in')),
        card('HTTP', '403', d('Forbidden: tidak punya izin', 'Forbidden: no permission')),
        card('HTTP', '404', 'Not Found'),
        card('HTTP', '500', 'Internal Server Error')
      ]
    },
    {
      id: 'git', label: 'Git', hint: d('Tulis perintahnya', 'Write the command'), tone: 'ok',
      cards: [
        card('Git', d('Membuat cabang baru dan pindah ke sana', 'Create a new branch and switch to it'), 'git switch -c <branch>'),
        card('Git', d('Melihat perubahan yang belum di-stage', 'Show unstaged changes'), 'git diff'),
        card('Git', d('Melihat perubahan yang sudah di-stage', 'Show staged changes'), 'git diff --staged'),
        card('Git', d('Batalkan perubahan satu berkas yang belum di-stage', 'Discard unstaged changes in one file'), 'git restore <file>'),
        card('Git', d('Keluarkan berkas dari stage', 'Unstage a file'), 'git restore --staged <file>'),
        card('Git', d('Simpan sementara perubahan', 'Set changes aside temporarily'), 'git stash'),
        card('Git', d('Membuat commit yang membatalkan commit lama', 'Create a commit that undoes an old one'), 'git revert <hash>'),
        card('Git', d('Riwayat ringkas satu baris per commit', 'Compact history, one line per commit'), 'git log --oneline')
      ]
    }
  ],
  strategies: strategi(
    strat('algo', 'A', d('Memecahkan soal algoritma', 'Solving algorithm problems'), 'algoritma|leetcode|struktur data|data structure|algorithm', d('Contoh kecil → solusi paling gampang → cari yang boros → perbaiki → tes edge case', 'Small example → simplest solution → find the waste → improve → test edge cases'), [d('Tulis dulu input dan output-nya sebelum ngoding.', 'Write input and output before code.'), d('Tes: kosong, satu elemen, duplikat, super besar.', 'Test: empty, one element, duplicates, very large.'), d('Cari pasangan? Coba hash map. Terurut? Coba dua pointer atau pencarian biner.', 'Looking for pairs? Try a hash map. Sorted? Try two pointers or binary search.')], d('Langsung ngoding sebelum nyoba contohnya di kertas.', 'Writing code before working an example by hand.'), d('1 soal gampang: 5 menit rancang di kertas, 10 menit ngoding.', '1 easy problem: 5 minutes on paper, 10 minutes coding.')),
    strat('proyek', 'P', d('Mengerjakan proyek', 'Building a project'), 'proyek|project|portfolio', d('Fitur terkecil yang bisa dicoba → jalankan → commit → fitur berikutnya', 'Smallest testable feature → run it → commit → next feature'), [d('Satu commit buat satu perubahan yang sudah jalan.', 'One commit per working change.'), d('Tulis langkah berikutnya sebelum berhenti.', 'Write down the next step before you stop.'), d('Tulis README singkat dari hari pertama.', 'A short README from day one.')], d('Sibuk ngatur folder dan tools berhari-hari, tapi belum ada fitur yang jalan.', 'Arranging folders and tools for days with nothing running.'), d('Selesaikan satu fitur kecil dalam 50 menit.', 'Finish one small feature in 50 minutes.')),
    S.video,
    S.baca
  )
})

export const PACKS: Pack[] = [
  { id: 'umum', label: d('Apa saja', 'Anything'), desc: d('Teori, latihan, hafalan, dan proyek. Cocok buat belajar apa aja', 'Theory, practice, memorising and projects: works for any field'), icon: 'lightbulb', accent: 'violet', patch: null },
  { id: 'sekolah', label: d('Sekolah', 'School'), desc: d('Matematika, IPA, IPS, dan bahasa', 'Maths, science, social studies and languages'), icon: 'book', accent: 'blue', patch: sekolah },
  { id: 'kuliah', label: d('Kuliah & skripsi', 'University & thesis'), desc: d('Materi kuliah, jurnal, tugas, dan riset', 'Lectures, papers, assignments and research'), icon: 'graduation', accent: 'indigo', patch: kuliah },
  { id: 'ekonomi', label: d('Ekonomi', 'Economics'), desc: d('Mikro, makro, ekonometrika, dan keuangan', 'Micro, macro, econometrics and finance'), icon: 'chart', accent: 'emerald', patch: ekonomi },
  { id: 'inggris', label: d('Kosakata Inggris', 'English vocabulary'), desc: d('Phrasal verbs, collocations, dan irregular verbs', 'Phrasal verbs, collocations and irregular verbs'), icon: 'languages', accent: 'sky', patch: inggris },
  { id: 'jepang', label: d('Bahasa Jepang dasar', 'Japanese basics'), desc: d('Hiragana, katakana, dan kanji N5 pertama', 'Hiragana, katakana and your first N5 kanji'), icon: 'globe', accent: 'rose', patch: jepang },
  { id: 'koding', label: d('Pemrograman', 'Programming'), desc: d('Algoritma, web, database, dan Git', 'Algorithms, web, databases and Git'), icon: 'code', accent: 'cyan', patch: koding },
  { id: 'utbk', label: 'UTBK-SNBT', desc: d('Tujuh subtes, timer TPS dan literasi, skor 0–1000', "Indonesia's university entrance test (content in Indonesian)"), icon: 'target', accent: 'orange', patch: utbk },
  { id: 'cpns', label: 'CPNS (SKD)', desc: d('TWK, TIU, dan TKP dengan skala poin aslinya', "Indonesia's civil service exam (content in Indonesian)"), icon: 'landmark', accent: 'red', patch: cpns }
]
