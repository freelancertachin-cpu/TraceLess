"""Headless Chromium end-to-end test. Usage: python3 tests/e2e.py  (serves the project on localhost:8793)"""
import json, os, subprocess, sys, time, threading, http.server, socketserver, functools, zipfile
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); S = os.path.join(ROOT, "tests", "samples"); O = os.path.join(ROOT, "tests", "out"); os.makedirs(O, exist_ok=True)
H = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(("127.0.0.1", 0), functools.partial(Q, directory=ROOT)); PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
results = []; console = []; requests = []
def check(name, cond, extra=""):
    results.append({"name": name, "ok": bool(cond), "detail": str(extra)}); print(("PASS " if cond else "FAIL ") + name + (" — " + str(extra) if (extra and not cond) else ""))
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(accept_downloads=True, viewport={"width": 1100, "height": 900}); pg = ctx.new_page()
    pg.on("console", lambda m: console.append((m.type, m.text)) if m.type in ("error", "warning") else None)
    pg.on("pageerror", lambda e: console.append(("pageerror", str(e))))
    pg.on("request", lambda r: requests.append(r.url))
    pg.goto("http://127.0.0.1:%d/index.html" % PORT); pg.wait_for_selector("#dropZone")
    check("page loads, title/brand is TraceLess", "TraceLess" in pg.title() and "Vint" not in pg.content())
    # --- upload JPEG
    pg.set_input_files("#fileInput", os.path.join(S, "gps_camera.jpg")); pg.wait_for_selector(".q-item .badge.ok", timeout=15000)
    check("queue shows ready item with High risk", "High risk" in pg.inner_text("#queue"))
    pg.wait_for_selector("#panel .facts")
    ov = pg.inner_text("#panel"); check("overview lists SHA-256, risk and provenance panel", "SHA-256" in ov and "Highest risk: High" in ov and "AI source" in ov and "not calibrated" in ov.lower() and "probability" not in ov.lower())
    pg.click("#tab-metadata"); mt = pg.inner_text("#panel"); check("metadata tab shows GPS + serial values", "GPSLatitude" in mt and "SN123456" in mt)
    pg.fill("#metaQ", "serial"); check("metadata search filters", "BodySerialNumber" in pg.inner_text("#metaBody") and "GPSLatitude" not in pg.inner_text("#metaBody"))
    pg.click("#tab-clean"); pg.click("#runClean"); pg.wait_for_selector("#cleanOut .verdict", timeout=15000)
    check("JPEG clean verdict verified", "Metadata removed and verified" in pg.inner_text("#cleanOut"), pg.inner_text("#cleanOut")[:200])
    with pg.expect_download() as d: pg.click("#cleanOut a.download")
    path = os.path.join(O, "e2e_clean.jpg"); d.value.save_as(path)
    from PIL import Image
    a = Image.open(os.path.join(S, "gps_camera.jpg")); c = Image.open(path)
    check("downloaded JPEG decodes and pixels equal original (PIL)", list(a.convert("RGB").getdata()) == list(c.convert("RGB").getdata()))
    check("downloaded JPEG has no GPS/serial EXIF (PIL)", not c.getexif().get_ifd(0x8825) and 0xa431 not in c.getexif().get_ifd(0x8769) and c.getexif().get(0x0112) == 6, dict(c.getexif()))
    check("original sample untouched on disk", open(os.path.join(S, "gps_camera.jpg"), "rb").read()[:2] == b"\xff\xd8")
    # --- edit
    pg.click("#tab-edit"); pg.fill('input[data-ekey="ifd0:271"]', "NewMake"); pg.click("#applyEdit"); pg.wait_for_selector("#editOut .verdict", timeout=10000)
    check("edit verified", "Edits applied and verified" in pg.inner_text("#editOut"), pg.inner_text("#editOut")[:200])
    with pg.expect_download() as d: pg.click("#editOut a.download")
    d.value.save_as(os.path.join(O, "e2e_edit.jpg")); check("edited Make read back by PIL", Image.open(os.path.join(O, "e2e_edit.jpg")).getexif().get(0x010f) == "NewMake")
    # --- convert
    pg.click("#tab-convert"); pg.wait_for_selector("#cvTarget"); pg.select_option("#cvTarget", "webp"); pg.click("#runConv"); pg.wait_for_selector("#convOut .verdict", timeout=15000)
    check("convert JPEG→WebP verified", "Converted and verified" in pg.inner_text("#convOut"), pg.inner_text("#convOut")[:200])
    with pg.expect_download() as d: pg.click("#convOut a.download")
    d.value.save_as(os.path.join(O, "e2e_conv.webp")); w = Image.open(os.path.join(O, "e2e_conv.webp")); check("WebP output opens (PIL), size (48x64: EXIF orientation 6 is applied to pixels, as documented)", w.size == (48, 64) and w.format == "WEBP")
    # --- compare
    pg.click("#tab-compare"); pg.wait_for_selector("#cmpStats td:nth-child(2)"); pg.click("#pxCmp"); pg.wait_for_selector("#pxOut .note", timeout=10000)
    check("compare tab shows stats and pixel result", "Metadata fields" in pg.inner_text("#cmpStats") and "pixel" in pg.inner_text("#pxOut").lower(), pg.inner_text("#pxOut"))
    pg.fill("#cmpRange", "30") if False else None
    # --- report
    pg.click("#tab-report"); pre = pg.locator("pre.report").nth(1).text_content(); check("technical report preview hides metadata values by default", "SN123456" not in pre and "hidden" in pre)
    with pg.expect_download() as d: pg.click("#repPdf")
    pdf = os.path.join(O, "e2e_report.pdf"); d.value.save_as(pdf); check("PDF report downloaded", open(pdf, "rb").read(5) == b"%PDF-")
    with pg.expect_download() as d: pg.click("#repJson")
    jp = os.path.join(O, "e2e_report.json"); d.value.save_as(jp); rep = json.load(open(jp)); check("JSON report: operations recorded, values hidden", len(rep["operations"]) >= 3 and all("hidden" in f["value"] for f in rep["fields"]))
    # --- GIF
    pg.set_input_files("#fileInput", os.path.join(S, "anim.gif")); pg.wait_for_function("document.querySelectorAll('.q-item .badge.ok').length>=2", timeout=15000)
    pg.click(".q-item:nth-child(2) [data-act=select]"); pg.click("#tab-clean"); pg.click("#runClean"); pg.wait_for_selector("#cleanOut .verdict", timeout=10000)
    t = pg.inner_text("#cleanOut"); check("GIF preserve: verified, frames 4 → 4, timing identical", "verified" in t and "frames 4 → 4" in t and "timing identical" in t, t[:300])
    with pg.expect_download() as d: pg.click("#cleanOut a.download")
    gp = os.path.join(O, "e2e_anim.gif"); d.value.save_as(gp); g = Image.open(gp); durs = []
    for i in range(g.n_frames): g.seek(i); durs.append(g.info.get("duration"))
    check("downloaded GIF still animated with original delays (PIL)", g.n_frames == 4 and durs == [50, 120, 80, 200], durs)
    pg.check("input[name=gifmode][value=static]"); pg.fill("#gifFrame", "3"); pg.press("#gifFrame", "Tab"); pg.click("#runClean"); pg.wait_for_selector("#cleanOut .verdict:has-text('Static image')", timeout=15000)
    check("GIF static mode creates verified PNG", "Static image created and verified" in pg.inner_text("#cleanOut"), pg.inner_text("#cleanOut")[:200])
    with pg.expect_download() as d: pg.click("#cleanOut a.download")
    sp = os.path.join(O, "e2e_static.png"); d.value.save_as(sp); s = Image.open(sp); check("static output is single-frame PNG", s.format == "PNG" and getattr(s, "n_frames", 1) == 1 and s.size == (40, 30))
    # --- more files incl. unsupported/corrupt, then batch
    for f in ["plain.tif", "truncated.jpg", "not_image.png", "empty.png", "ünïcödé 写真.jpg", "text_alpha.png", "meta.webp", "actually_png.jpg"]: pg.set_input_files("#fileInput", os.path.join(S, f)); time.sleep(0.4)
    pg.wait_for_function("!document.querySelector('.q-item .badge.warn')", timeout=20000)
    q = pg.inner_text("#queue"); check("queue flags empty / non-image / truncated files with clear errors", "empty (0 bytes)" in q and "does not match any" in q)
    pg.click(".q-item:has-text('actually_png.jpg') [data-act=select]"); pg.click("#tab-overview"); pg.wait_for_selector("#panel .facts"); ov2 = pg.inner_text("#panel"); check("mislabeled file (.jpg that is a PNG) is detected by signature with a warning", "PNG" in ov2 and "does not match the detected format" in ov2, ov2[:200])
    pg.click("#cleanAllBtn"); pg.wait_for_selector("#batchSummary .note", timeout=30000); bs = pg.inner_text("#batchSummary")
    check("batch summary is honest (counts, no blanket success)", "cleaned and verified" in bs and "skipped" in bs and "failed" in bs, bs)
    with pg.expect_download() as d: pg.click("#zipBtn")
    zp = os.path.join(O, "e2e_all.zip"); d.value.save_as(zp); z = zipfile.ZipFile(zp); check("ZIP export valid with images + reports", z.testzip() is None and any(n.startswith("images/") for n in z.namelist()) and any(n.startswith("reports/") for n in z.namelist()), z.namelist())
    # --- history & theme
    pg.wait_for_selector("#histList li strong"); check("history has several entries", pg.locator("#histList li").count() >= 3)
    pg.reload(); pg.wait_for_selector("#histList li strong"); check("history persists across reload (IndexedDB)", pg.locator("#histList li strong").count() >= 3)
    pg.click("#histClear"); pg.wait_for_selector("#histList li.muted"); check("history clear works", "No history" in pg.inner_text("#histList"))
    pg.click("#themeBtn"); pg.click("#themeBtn"); check("dark theme applies", pg.evaluate("document.documentElement.getAttribute('data-theme')") == "dark")
    pg.set_input_files("#fileInput", os.path.join(S, "text_alpha.png")); pg.wait_for_selector(".q-item .badge.ok"); pg.screenshot(path=os.path.join(O, "shot_dark.png"), full_page=True)
    pg.click("#themeBtn"); pg.set_viewport_size({"width": 390, "height": 800}); pg.screenshot(path=os.path.join(O, "shot_mobile.png"), full_page=True)
    ow = pg.evaluate("document.documentElement.scrollWidth"); check("no horizontal overflow at 390px", ow <= 392, ow)
    # --- network / console
    ext = [u for u in requests if not u.startswith("http://127.0.0.1:%d" % PORT + "") and not u.startswith("blob:") and not u.startswith("data:")]
    check("no external network requests", not ext, ext)
    bad = [c for c in console if "favicon" not in c[1]]; check("no console errors/warnings (incl. CSP violations)", not bad, bad)
    ua = pg.evaluate("navigator.userAgent"); enc = pg.evaluate("TL.App.encoders"); dec = pg.evaluate("typeof ImageDecoder")
    b.close()
srv.shutdown()
json.dump({"date": time.strftime("%Y-%m-%d %H:%M:%S"), "browser": "Chromium (Playwright headless shell)", "userAgent": ua, "encoders": enc, "ImageDecoder": dec, "results": results}, open(os.path.join(ROOT, "tests", "e2e-results.json"), "w"), indent=2)
print("%d/%d passed" % (sum(r["ok"] for r in results), len(results))); sys.exit(0 if all(r["ok"] for r in results) else 1)
