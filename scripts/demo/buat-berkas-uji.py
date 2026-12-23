# Membuat tests/fixtures/materi/*: berkas kecil tiap jenis untuk menguji "ambil materi dari berkas".
# Hanya perlu dijalankan lagi bila isinya diubah: python -X utf8 scripts/demo/buat-berkas-uji.py
# (butuh python-docx, openpyxl, python-pptx, pymupdf)
import zipfile
from datetime import date
from pathlib import Path

import docx
import openpyxl
import pymupdf
import pptx
from openpyxl.styles import Font

out = Path('tests/fixtures/materi')
out.mkdir(parents=True, exist_ok=True)

# ---- Word: judul, definisi, butir, tabel, soal dengan kunci, kata tebal, daftar pustaka
d = docx.Document()
d.add_heading('Fotosintesis', 1)
d.add_paragraph('Fotosintesis adalah proses pembuatan makanan pada tumbuhan hijau dengan bantuan cahaya matahari.')
p = d.add_paragraph('Zat hijau daun bernama ')
p.add_run('kloro').bold = True
p.add_run('fil').bold = True
p.add_run(' menyerap cahaya merah dan biru di dalam kloroplas.')
d.add_paragraph('Bahan yang dibutuhkan:')
for x in ['air dari akar', 'karbon dioksida dari udara', 'cahaya matahari']:
    d.add_paragraph(x, style='List Bullet')
d.add_heading('Istilah', 2)
t = d.add_table(rows=1, cols=3)
for c, x in zip(t.rows[0].cells, ['No', 'Istilah', 'Arti']):
    c.text = x
for i, (a, b) in enumerate([('Stomata', 'celah kecil di permukaan daun'), ('Xilem', 'pembuluh pengangkut air'), ('Floem', 'pembuluh pengangkut hasil fotosintesis')], 1):
    r = t.add_row().cells
    r[0].text, r[1].text, r[2].text = str(i), a, b
d.add_heading('Latihan', 2)
for x in ['1. Gas apa yang dihasilkan fotosintesis?', 'A. Nitrogen', 'B. Oksigen', 'C. Hidrogen', 'D. Metana', 'Jawaban: B']:
    d.add_paragraph(x)
d.add_heading('Daftar Pustaka', 1)
d.add_paragraph('Campbell: Biologi Edisi 11, 2017')
d.save(out / 'biologi.docx')

# ---- Excel: kosakata, lalu lembar data dengan tanggal, persen, dan lembar tersembunyi
w = openpyxl.Workbook()
s = w.active
s.title = 'Kosakata'
s.append(['Kata', 'Arti', 'Contoh', 'Topik'])
s.append(['abundant', 'melimpah', 'Water is abundant here.', 'Sifat'])
s.append(['scarce', 'langka', 'Food was scarce.', 'Sifat'])
s.append(['reduce', 'mengurangi', None, 'Kerja'])
q = w.create_sheet('Planet')
q.append(['Planet', 'Radius (km)', 'Dikunjungi', 'Bagian'])
q.append(['Uranus', 25362, date(1986, 1, 24), 0.255])
q.append(['Neptunus', 24622, date(1989, 8, 25), 0.1])
for r in (2, 3):
    q.cell(r, 3).number_format = 'dd/mm/yyyy'
    q.cell(r, 4).number_format = '0.0%'
h = w.create_sheet('Rahasia')
h.append(['tidak', 'terlihat'])
h.sheet_state = 'hidden'
n = w.create_sheet('Kerajaan')
for r in [('Kerajaan', 'Pendiri'), ('Majapahit', 'Raden Wijaya'), ('Mataram Islam', 'Panembahan Senapati')]:
    n.append(r)
n['A1'].font = n['B1'].font = Font(bold=True)
w.save(out / 'kosakata.xlsx')

# ---- PowerPoint: judul dan butir, tabel, urutan salindia dibalik
k = pptx.Presentation()
a = k.slides.add_slide(k.slide_layouts[1])
a.shapes.title.text = 'Lapisan Atmosfer'
a.placeholders[1].text = 'Troposfer\nStratosfer\nMesosfer\nTermosfer'
b = k.slides.add_slide(k.slide_layouts[1])
b.shapes.title.text = 'Hukum Newton'
b.placeholders[1].text = 'Inersia: benda mempertahankan keadaannya\nF = m × a\nAksi = reaksi'
c = k.slides.add_slide(k.slide_layouts[5])
c.shapes.title.text = 'Satuan'
g = c.shapes.add_table(3, 2, 914400, 1828800, 6096000, 1200000).table
for i, row in enumerate([('Ukuran', 'Lambang SI'), ('Gaya', 'newton'), ('Energi', 'joule')]):
    for j, x in enumerate(row):
        g.cell(i, j).text = x
ids = k.slides._sldIdLst
ids.insert(0, ids[1])
k.save(out / 'fisika.pptx')

# ---- PDF: judul besar, paragraf terpotong antarbaris, tabel dua kolom, kaki halaman, istilah
f = pymupdf.open()
hal = [
    ('Perang Dunia II', ['Perang Dunia II dimulai pada tahun 1939 ketika Jerman menyerang Polandia, lalu', 'menyebar ke hampir seluruh Eropa dan Asia. Perang ini berakhir pada tahun 1945', 'setelah Jepang menyerah kepada Sekutu.', '', 'Blitzkrieg: serangan kilat dengan tank dan pesawat', 'Holocaust: pembunuhan massal terhadap kaum Yahudi']),
    ('Tokoh', []),
    ('Organisasi', ['Perserikatan Bangsa-Bangsa didirikan pada tahun 1945 untuk menjaga perdamaian', 'dunia. Markas besarnya berada di New York.'])]
for no, (judul, isi) in enumerate(hal, 1):
    g = f.new_page(width=595, height=842)
    g.insert_text((60, 80), judul, fontsize=20, fontname='hebo')
    y = 120
    for x in isi:
        if x:
            g.insert_text((60, y), x, fontsize=11)
        y += 15
    if judul == 'Tokoh':
        for i, (l, r) in enumerate([('Winston Churchill', 'perdana menteri Inggris'), ('Franklin Roosevelt', 'presiden Amerika Serikat pada'), (None, 'masa perang'), ('Hideki Tojo', 'perdana menteri Jepang')]):
            if l:
                g.insert_text((60, 120 + i * 15), l, fontsize=11)
            g.insert_text((260, 120 + i * 15), r, fontsize=11)
    g.insert_text((60, 800), f'Sejarah Dunia - Bab {no}', fontsize=9)
    g.insert_text((520, 800), str(no), fontsize=9)
f.save(out / 'sejarah.pdf', garbage=4, deflate=True)
# hasil scan: hanya gambar, tanpa teks
f = pymupdf.open()
g = f.new_page(width=200, height=200)
px = pymupdf.Pixmap(pymupdf.csGRAY, pymupdf.IRect(0, 0, 40, 40))
px.clear_with(200)
g.insert_image(g.rect, pixmap=px)
f.save(out / 'scan.pdf', garbage=4, deflate=True)

# ---- OpenDocument dan EPUB: cukup isi pokoknya
NS = 'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0"'
def zipkan(nama, isi):
    with zipfile.ZipFile(out / nama, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, x in isi.items():
            z.writestr(n, x)
zipkan('ekonomi.odt', {'mimetype': 'application/vnd.oasis.opendocument.text', 'content.xml': f'<?xml version="1.0"?><office:document-content {NS}><office:body><office:text><text:h text:outline-level="1">Ekonomi</text:h><text:p>Inflasi adalah kenaikan harga barang &amp; jasa secara umum dan terus-menerus.</text:p><text:list><text:list-item><text:p>Deflasi: penurunan harga<text:s text:c="2"/>secara umum</text:p></text:list-item></text:list></office:text></office:body></office:document-content>'})
zipkan('nilai.ods', {'mimetype': 'application/vnd.oasis.opendocument.spreadsheet', 'content.xml': f'<?xml version="1.0"?><office:document-content {NS}><office:body><office:spreadsheet><table:table table:name="Ibu kota"><table:table-row><table:table-cell><text:p>Jepang</text:p></table:table-cell><table:table-cell><text:p>Tokyo</text:p></table:table-cell><table:table-cell table:number-columns-repeated="16382"/></table:table-row><table:table-row><table:table-cell><text:p>Mesir</text:p></table:table-cell><table:table-cell><text:p>Kairo</text:p></table:table-cell></table:table-row><table:table-row table:number-rows-repeated="1048574"><table:table-cell table:number-columns-repeated="16384"/></table:table-row></table:table></office:spreadsheet></office:body></office:document-content>'})
zipkan('buku.epub', {'mimetype': 'application/epub+zip', 'META-INF/container.xml': '<container><rootfiles><rootfile full-path="OEBPS/isi.opf"/></rootfiles></container>', 'OEBPS/isi.opf': '<package><manifest><item id="b" href="bab%202.xhtml"/><item id="a" href="bab1.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/></spine></package>', 'OEBPS/bab1.xhtml': '<html><head><title>x</title><style>p{color:red}</style></head><body><h1>Sel</h1><p>Mitokondria adalah tempat respirasi sel &ndash; penghasil energi.</p></body></html>', 'OEBPS/bab 2.xhtml': '<html><body><h1>Jaringan</h1><dl><dt>Epitel</dt><dd>jaringan pelapis tubuh</dd></dl></body></html>'})
print(*[f'{p.name} {p.stat().st_size}' for p in sorted(out.iterdir())], sep='\n')
