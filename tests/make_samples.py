"""Generates synthetic, non-sensitive test images (PIL only). Run: python3 tests/make_samples.py"""
import io, struct, zlib, os
from PIL import Image, ImageDraw, PngImagePlugin
out = os.path.join(os.path.dirname(__file__), "samples"); os.makedirs(out, exist_ok=True)
def img(w=64, h=48, mode="RGB"):
    im = Image.new(mode, (w, h)); d = ImageDraw.Draw(im)
    for x in range(w): d.line([(x, 0), (x, h)], fill=(x*4 % 256, 80, 255 - x*3 % 256) + ((200,) if mode == "RGBA" else ()))
    d.ellipse([10, 8, 40, 36], outline=(255, 255, 255)); return im
# JPEG with GPS + camera EXIF + serials + XMP + COM
ex = Image.Exif()
ex[0x010f] = "TestCam"; ex[0x0110] = "TC-1000"; ex[0x0131] = "TestSoft 1.0"; ex[0x0132] = "2024:05:06 07:08:09"; ex[0x013b] = "Jane Tester"; ex[0x8298] = "(c) Jane"; ex[0x0112] = 6
exif_ifd = ex.get_ifd(0x8769); exif_ifd[0x9003] = "2024:05:06 07:08:09"; exif_ifd[0xa431] = "SN123456"; exif_ifd[0xa435] = "LSN-998"; exif_ifd[0xa420] = "UNIQUEID0001"; exif_ifd[0xa430] = "Jane Tester"; exif_ifd[0x829a] = (1, 250); exif_ifd[0x9286] = b"ASCII\0\0\0hello comment"
gps = ex.get_ifd(0x8825); gps[1] = "N"; gps[2] = (48.0, 51.0, 30.0); gps[3] = "E"; gps[4] = (2.0, 21.0, 7.0)
b = io.BytesIO(); img().save(b, "JPEG", exif=ex, quality=90); j = b.getvalue()
xmp = b'<?xpacket begin="\xef\xbb\xbf"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="Adobe Photoshop 25"><dc:creator xmlns:dc="http://purl.org/dc/elements/1.1/"><rdf:Seq><rdf:li>Jane Tester</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>'
seg = b"http://ns.adobe.com/xap/1.0/\0" + xmp
com = b"made with test"
def segment(m, body): return b"\xff" + bytes([m]) + struct.pack(">H", len(body) + 2) + body
j2 = j[:2] + segment(0xe1, seg) + segment(0xfe, com) + j[2:]
open(f"{out}/gps_camera.jpg", "wb").write(j2)
b = io.BytesIO(); img().save(b, "JPEG"); open(f"{out}/no_exif.jpg", "wb").write(b.getvalue())
# AI-looking JPEG: XMP DigitalSourceType + OpenAI string
ai = b'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmp:CreatorTool="DALL-E 3"/></rdf:RDF></x:xmpmeta>'
b = io.BytesIO(); img().save(b, "JPEG"); jj = b.getvalue(); jj = jj[:2] + segment(0xe1, b"http://ns.adobe.com/xap/1.0/\0" + ai) + jj[2:]
open(f"{out}/ai_xmp.jpg", "wb").write(jj)
# fake C2PA APP11 (JUMBF-like) containing a generator string -- NOT a valid manifest
jum = b"JP\x00\x00\x00\x01" + b"jumb....c2pa....OpenAI...c2pa.actions"
b = io.BytesIO(); img().save(b, "JPEG"); jc = b.getvalue(); jc = jc[:2] + segment(0xeb, jum) + jc[2:]
open(f"{out}/fake_c2pa.jpg", "wb").write(jc)
# PNG with text chunks + alpha + eXIf
pi = PngImagePlugin.PngInfo(); pi.add_text("parameters", "a cat\nNegative prompt: dog\nSteps: 20, Sampler: Euler"); pi.add_text("Author", "Jane Tester"); pi.add_itxt("Comment", "Ünïcode ✓", lang="en")
pi.add_text("Software", "TestSoft")
ex2 = Image.Exif(); ex2[0x010f] = "PNGCam"; ex2[0x0112] = 3; g2 = ex2.get_ifd(0x8825); g2[1] = "S"; g2[2] = (33.0, 52.0, 0.0); g2[3] = "W"; g2[4] = (151.0, 12.0, 0.0)
b = io.BytesIO(); img(mode="RGBA").save(b, "PNG", pnginfo=pi, exif=ex2); open(f"{out}/text_alpha.png", "wb").write(b.getvalue())
b = io.BytesIO(); img().save(b, "PNG"); open(f"{out}/plain.png", "wb").write(b.getvalue())
# WebP with exif + xmp
ex3 = Image.Exif(); ex3[0x010f] = "WebCam"; ex3[0x0131] = "WebSoft"; g3 = ex3.get_ifd(0x8825); g3[1] = "N"; g3[2] = (10.0, 0.0, 0.0); g3[3] = "E"; g3[4] = (20.0, 0.0, 0.0)
b = io.BytesIO(); img().save(b, "WEBP", exif=ex3, xmp=xmp, lossless=True); open(f"{out}/meta.webp", "wb").write(b.getvalue())
# Animated GIF with varied delays + comment
frames = [img(40, 30).copy() for _ in range(4)]
for i, f in enumerate(frames): ImageDraw.Draw(f).rectangle([i*8, 5, i*8+6, 20], fill=(255, 0, 0))
frames = [f.convert("P", palette=Image.ADAPTIVE) for f in frames]
b = io.BytesIO(); frames[0].save(b, "GIF", save_all=True, append_images=frames[1:], duration=[50, 120, 80, 200], loop=3, comment=b"secret comment"); open(f"{out}/anim.gif", "wb").write(b.getvalue())
b = io.BytesIO(); frames[0].save(b, "GIF"); open(f"{out}/static.gif", "wb").write(b.getvalue())
b = io.BytesIO(); img().save(b, "BMP"); open(f"{out}/plain.bmp", "wb").write(b.getvalue())
b = io.BytesIO(); img().save(b, "TIFF"); open(f"{out}/plain.tif", "wb").write(b.getvalue())
# corrupt / mislabeled / empty / unicode
open(f"{out}/truncated.jpg", "wb").write(j2[:len(j2)//2])
open(f"{out}/actually_png.jpg", "wb").write(open(f"{out}/plain.png", "rb").read())
open(f"{out}/empty.png", "wb").write(b"")
open(f"{out}/ünïcödé 写真.jpg", "wb").write(j2)
open(f"{out}/not_image.png", "wb").write(b"hello world, definitely not a png")
print(sorted(os.listdir(out)))
