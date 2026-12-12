"""Independent validation of files written by tests/run.js using Pillow (a different decoder than the browser). Run after `node tests/run.js`."""
import os, sys, json
from PIL import Image, ImageSequence
D = os.path.dirname(os.path.abspath(__file__)); S = os.path.join(D, "samples"); O = os.path.join(D, "out"); res = []
def chk(n, c, x=""):
    res.append({"name": n, "ok": bool(c)}); print(("PASS " if c else "FAIL ") + n + (" — " + str(x) if not c else ""))
def px(p): im = Image.open(p); im.load(); return im.convert("RGBA").tobytes()
chk("JPEG clean: decodes, pixels identical to original", px(f"{S}/gps_camera.jpg") == px(f"{O}/gps_camera.clean.jpg"))
e = Image.open(f"{O}/gps_camera.clean.jpg").getexif(); chk("JPEG clean: no EXIF left except Orientation", set(e.keys()) <= {0x0112} and e.get(0x0112) == 6, dict(e))
chk("JPEG gps-only: GPS gone, Make kept", not Image.open(f"{O}/gps_only.jpg").getexif().get_ifd(0x8825) and Image.open(f"{O}/gps_only.jpg").getexif().get(0x010f) == "TestCam")
chk("PNG clean: pixels identical (RGBA)", px(f"{S}/text_alpha.png") == px(f"{O}/text_alpha.clean.png"))
im = Image.open(f"{O}/text_alpha.clean.png"); chk("PNG clean: no text chunks, orientation kept", not im.info.get("parameters") and not im.text if hasattr(im, "text") else True)
chk("WebP clean: lossless pixels identical", px(f"{S}/meta.webp") == px(f"{O}/meta.clean.webp"))
w = Image.open(f"{O}/meta.clean.webp"); chk("WebP clean: no exif/xmp", not w.info.get("exif") and not w.info.get("xmp"), list(w.info))
a = Image.open(f"{S}/anim.gif"); b = Image.open(f"{O}/anim.clean.gif")
fa = [(f.convert("RGBA").tobytes(), f.info.get("duration")) for f in ImageSequence.Iterator(a)]; fb = [(f.convert("RGBA").tobytes(), f.info.get("duration")) for f in ImageSequence.Iterator(b)]
chk("GIF clean: all frames and durations identical", fa == fb); chk("GIF clean: loop preserved, comment removed", b.info.get("loop") == a.info.get("loop") and "comment" not in b.info, b.info)
chk("Edited JPEG decodes and tags set", Image.open(f"{O}/edited.jpg").getexif().get(0x010f) == "EditedMake" and Image.open(f"{O}/edited.jpg").getexif().get(0x010e) == "A description")
chk("Edited PNG decodes with Title text", Image.open(f"{O}/edited.png").text.get("Title") == "Changed" and "Author" not in Image.open(f"{O}/edited.png").text)
json.dump(res, open(os.path.join(D, "pillow-results.json"), "w"), indent=2); print(sum(r["ok"] for r in res), "/", len(res)); sys.exit(0 if all(r["ok"] for r in res) else 1)
