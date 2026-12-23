# Membuat tests/fixtures/uji.pdf: satu halaman berisi empat hal yang sering gagal tampil di penampil PDF.
#   1 huruf standar yang tidak ikut disimpan   2 teks Jepang dengan CMap bawaan Adobe
#   3 gambar JPEG 2000                         4 gambar JBIG2 (hasil scan)
# Hanya perlu dijalankan lagi bila isinya diubah: python scripts/demo/buat-pdf-uji.py  (butuh Pillow)
import io, struct
from pathlib import Path
from PIL import Image, ImageDraw

jpx = io.BytesIO()
Image.new('RGB', (64, 64), (20, 80, 230)).save(jpx, 'JPEG2000')

# JBIG2 = halaman hitam-putih; datanya memakai kompresi faks grup 4 (MMR), yang bisa dibuat Pillow
bw = Image.new('1', (64, 64), 1)
ImageDraw.Draw(bw).rectangle((8, 8, 55, 55), fill=0)
tif = io.BytesIO()
bw.save(tif, 'TIFF', compression='group4', tiffinfo={262: 0})
t = Image.open(io.BytesIO(tif.getvalue()))
g4 = b''.join(tif.getvalue()[o:o + n] for o, n in zip(t.tag_v2[273], t.tag_v2[279]))
seg = lambda no, typ, data: struct.pack('>IBBBI', no, typ, 0, 1, len(data)) + data
jbig2 = seg(0, 48, struct.pack('>IIIIBH', 64, 64, 0, 0, 0, 0)) + seg(1, 38, struct.pack('>IIIIBB', 64, 64, 0, 0, 0, 1) + g4)

isi = ('BT /F1 40 Tf 30 330 Td (Halaman uji) Tj ET\n'
       'BT /F2 40 Tf 30 250 Td <' + '日本語の本'.encode('utf-16-be').hex() + '> Tj ET\n'
       'q 120 0 0 120 30 80 cm /G1 Do Q\nq 120 0 0 120 200 80 cm /G2 Do Q\n').encode()
st = lambda d, b: b'<< ' + d.encode() + b' /Length %d >>\nstream\n' % len(b) + b + b'\nendstream'
gbr = '/Type /XObject /Subtype /Image /Width 64 /Height 64 '
obj = [
    b'<< /Type /Catalog /Pages 2 0 R >>',
    b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 360 400] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> /XObject << /G1 9 0 R /G2 10 0 R >> >> >>',
    st('', isi),
    b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    b'<< /Type /Font /Subtype /Type0 /BaseFont /HeiseiKakuGo-W5 /Encoding /UniJIS-UCS2-H /DescendantFonts [7 0 R] >>',
    b'<< /Type /Font /Subtype /CIDFontType0 /BaseFont /HeiseiKakuGo-W5 /CIDSystemInfo << /Registry (Adobe) /Ordering (Japan1) /Supplement 2 >> /DW 1000 /FontDescriptor 8 0 R >>',
    b'<< /Type /FontDescriptor /FontName /HeiseiKakuGo-W5 /Flags 4 /FontBBox [-92 -250 1010 922] /ItalicAngle 0 /Ascent 752 /Descent -221 /CapHeight 737 /StemV 114 >>',
    st(gbr + '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /JPXDecode', jpx.getvalue()),
    st(gbr + '/ColorSpace /DeviceGray /BitsPerComponent 1 /Filter /JBIG2Decode', jbig2),
]
out, pos = b'%PDF-1.7\n', []
for i, o in enumerate(obj, 1):
    pos.append(len(out))
    out += b'%d 0 obj\n' % i + o + b'\nendobj\n'
x = len(out)
out += b'xref\n0 %d\n0000000000 65535 f \n' % (len(obj) + 1) + b''.join(b'%010d 00000 n \n' % p for p in pos)
out += b'trailer << /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n' % (len(obj) + 1, x)
tujuan = Path(__file__).resolve().parents[2] / 'tests' / 'fixtures' / 'uji.pdf'
tujuan.write_bytes(out)
print(tujuan.name, len(out), 'byte')
