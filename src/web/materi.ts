import { BAHASA } from './bahasa'

/** Isi folder materi di demo web: catatan pendek tulisan sendiri. Di app Windows, foldernya dipilih pengguna. */
export const MATERI_ROOT = 'C:\\Demo\\Materi'

const ID = [
  {
    rel: 'Mulai di sini.txt',
    isi: `SELAMAT DATANG DI DEMO WEB

Ini Lockd yang jalan di browser. Kodenya sama kayak versi Windows, dan isinya cuma data contoh, jadi klik aja semuanya.

Yang seru buat dicoba
1. Dashboard: tekan "Atur widget", terus seret kartunya.
2. Blitz: satu ronde kartu, sekitar dua menit.
3. Mulai sesi: bikin rencana, ketik kalimat janjinya, terus lihat sesinya jalan. Di demo ini, satu menit cuma satu detik.
4. Progres: buka "Rekap minggu ini".
5. Pengaturan > Kustomisasi: ganti paket belajar, misalnya ke Ekonomi atau Bahasa Jepang.

Yang cuma ada di versi Windows
- Laptopnya benar-benar dikunci selama sesi.
- Browser yang cuma bisa buka situs yang diizinkan.
- PDF, video, dan audio dari foldermu sendiri.

Semua yang kamu ubah cuma tersimpan di browser ini.`
  },
  {
    rel: 'Teknik belajar/Pengulangan berjarak.txt',
    isi: `PENGULANGAN BERJARAK

Ingatan baru gampang hilang. Tapi tiap kali kamu berhasil mengingatnya lagi, hilangnya jadi lebih lambat. Makanya, lima kali ngulang dalam lima minggu lebih awet daripada lima kali ngulang dalam semalam.

Cara pakainya
1. Ubah materinya jadi pertanyaan, bukan rangkuman.
2. Jawab dulu dari ingatan, baru lihat jawabannya.
3. Yang benar diulang lebih jarang, yang salah diulang besok.

Di app ini, langkah ketiga diurus layar Review pakai kotak Leitner: 1, 2, 4, 7, 14, terus 30 hari.`
  },
  {
    rel: 'Ekonomi/Elastisitas permintaan.txt',
    isi: `ELASTISITAS HARGA PERMINTAAN

Rumus
E = (% perubahan jumlah yang diminta) / (% perubahan harga)

Cara membaca (pakai nilai mutlak)
|E| > 1   elastis: jumlah berubah lebih besar daripada harganya
|E| = 1   elastis uniter
|E| < 1   inelastis: jumlah berubah lebih kecil daripada harganya

Contoh
Harga kopi naik 10%, jumlah yang diminta turun 4%.
E = -4% / 10% = -0,4, jadi permintaannya inelastis.

Hubungannya dengan penerimaan
Permintaan inelastis: harga naik, penerimaan total naik.
Permintaan elastis: harga naik, penerimaan total turun.`
  },
  {
    rel: 'Statistika/Membaca p-value.txt',
    isi: `MEMBACA P-VALUE

Definisi
p-value adalah peluang dapat data seekstrem ini, atau lebih, kalau hipotesis nol benar.

Yang sering salah
- p-value BUKAN peluang bahwa hipotesis nol benar.
- p kecil belum tentu pengaruhnya besar. Lihat juga ukuran efeknya.
- p besar nggak membuktikan hipotesis nol. Bisa jadi datanya kurang.

Kebiasaan yang baik
Laporkan ukuran efek dan selang kepercayaannya, jangan cuma "signifikan" atau "tidak signifikan".`
  }
]

const EN = [
  {
    rel: 'Start here.txt',
    isi: `WELCOME TO THE WEB DEMO

This is Lockd running in a browser. It is the same code as the Windows version, filled with sample data, so click anything you like.

Worth trying
1. Dashboard: press "Arrange widgets", then drag the cards.
2. Blitz: one round of cards, about two minutes.
3. Start session: make a plan, type the commitment sentence and watch the session run. In the demo, one minute lasts one second.
4. Progress: open "This week's recap".
5. Settings > Customisation: switch to another study pack, such as Economics or Japanese.

Only in the Windows version
- The laptop is really locked during a session.
- A browser with a list of allowed sites.
- PDFs, videos and audio from your own folder.

Everything you change is stored in this browser only.`
  },
  {
    rel: 'Study techniques/Spaced repetition.txt',
    isi: `SPACED REPETITION

New memories fade quickly. Each time we manage to recall them, they fade more slowly. That is why five reviews over five weeks last longer than five reviews in one night.

How to use it
1. Turn the material into questions, not summaries.
2. Answer from memory first, then look at the answer.
3. Review what you got right less often, and what you got wrong tomorrow.

In this app the Review screen handles step three with Leitner boxes: 1, 2, 4, 7, 14, then 30 days.`
  },
  {
    rel: 'Economics/Price elasticity of demand.txt',
    isi: `PRICE ELASTICITY OF DEMAND

Formula
E = (% change in quantity demanded) / (% change in price)

How to read it (use the absolute value)
|E| > 1   elastic: quantity changes by more than price
|E| = 1   unit elastic
|E| < 1   inelastic: quantity changes by less than price

Example
The price of coffee rises 10% and the quantity demanded falls 4%.
E = -4% / 10% = -0.4, so demand is inelastic.

The link to revenue
Inelastic demand: price goes up, total revenue goes up.
Elastic demand: price goes up, total revenue goes down.`
  },
  {
    rel: 'Statistics/Reading a p-value.txt',
    isi: `READING A P-VALUE

Definition
The p-value is the probability of data at least this extreme if the null hypothesis is true.

Common mistakes
- The p-value is NOT the probability that the null hypothesis is true.
- A small p does not mean a large effect. Check the effect size too.
- A large p does not prove the null hypothesis. There may not be enough data.

A good habit
Report the effect size and a confidence interval, not just "significant" or "not significant".`
  }
]

export const MATERI = BAHASA === 'en' ? EN : ID
