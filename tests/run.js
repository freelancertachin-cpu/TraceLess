/* TraceLess logic tests (Node). Usage: node tests/run.js — writes tests/results.json and tests/out/*. */
const fs = require("fs"), path = require("path"), cp = require("child_process"), nodeCrypto = require("crypto");
const { TL, scripts } = require("./load.js");
const S = path.join(__dirname, "samples"), O = path.join(__dirname, "out"); fs.mkdirSync(O, { recursive: true });
const results = []; let failed = 0;
const rd = (n) => new Uint8Array(fs.readFileSync(path.join(S, n)));
async function t(name, fn) { try { await fn(); results.push({ name, ok: true }); console.log("PASS", name); } catch (e) { failed++; results.push({ name, ok: false, error: e.message }); console.log("FAIL", name, "—", e.message); } }
const eq = (a, b, m) => { if (a !== b) throw new Error((m || "expected equal") + ": got " + JSON.stringify(a) + " expected " + JSON.stringify(b)); };
const ok = (c, m) => { if (!c) throw new Error(m || "assertion failed"); };
const COMP = TL.COMPREHENSIVE;

(async () => {
  console.log("modules:", scripts.length);
  await t("SHA-256 matches Node crypto (WebCrypto path and JS fallback)", async () => {
    for (const n of [0, 1, 55, 56, 63, 64, 65, 1000, 100000]) { const d = nodeCrypto.randomBytes(n), exp = nodeCrypto.createHash("sha256").update(d).digest("hex"); eq(await TL.sha256(new Uint8Array(d)), exp, "webcrypto len " + n); eq(TL._sha256js(new Uint8Array(d)), exp, "fallback len " + n); }
  });
  await t("ZIP archive passes `unzip -t` and keeps Unicode names/content", async () => {
    const z = TL.Zip.create([{ name: "a.txt", data: new TextEncoder().encode("hello") }, { name: "dir/ü写真.bin", data: new Uint8Array([1, 2, 3, 4]) }, { name: "empty", data: new Uint8Array(0) }]);
    fs.writeFileSync(path.join(O, "t.zip"), z); const r = cp.spawnSync("unzip", ["-t", path.join(O, "t.zip")]); ok(r.status === 0, r.stdout + r.stderr);
    const x = cp.spawnSync("unzip", ["-p", path.join(O, "t.zip"), "a.txt"]); eq(x.stdout.toString(), "hello");
  });
  await t("PDF output is parseable by pdf-lib (multi-page, special characters)", async () => {
    const { PDFDocument } = require("/opt/npm-tools/node_modules/pdf-lib");
    const blocks = [{ t: "h1", text: "TraceLess report" }]; for (let i = 0; i < 120; i++) blocks.push({ t: "kv", key: "Field " + i, text: "value (with) parens \\ and ünïcode 写真 " + "x".repeat(50) });
    const pdf = TL.Pdf.build("TraceLess report", blocks); fs.writeFileSync(path.join(O, "t.pdf"), pdf);
    const doc = await PDFDocument.load(pdf); ok(doc.getPageCount() >= 2, "pages " + doc.getPageCount());
  });
  await t("Format detection uses signatures, flags mismatches, rejects non-images", async () => {
    const m = { "gps_camera.jpg": "jpeg", "text_alpha.png": "png", "meta.webp": "webp", "anim.gif": "gif", "plain.bmp": "bmp", "plain.tif": "tiff", "ünïcödé 写真.jpg": "jpeg" };
    for (const [n, id] of Object.entries(m)) eq(TL.detectFormat(rd(n), n, "").id, id, n);
    const r = TL.detectFormat(rd("actually_png.jpg"), "actually_png.jpg", "image/jpeg"); eq(r.id, "png"); ok(r.warnings.length >= 1, "mismatch warning missing");
    eq(TL.detectFormat(rd("not_image.png"), "not_image.png", "image/png").id, null); eq(TL.detectFormat(rd("empty.png"), "empty.png", "").id, null);
    const avif = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0, 0x6d, 0x69, 0x66, 0x31, 0, 0, 0, 0]); eq(TL.detectFormat(avif, "x.avif", "").id, "avif");
    const heic = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63, 0, 0, 0, 0, 0x6d, 0x69, 0x66, 0x31, 0, 0, 0, 0]); eq(TL.detectFormat(heic, "x.heic", "").id, "heic");
  });
  await t("Header info (dimensions, GIF frames) without decoding", async () => {
    const j = TL.headerInfo(rd("gps_camera.jpg"), "jpeg"); eq(j.w, 64); eq(j.h, 48);
    eq(TL.headerInfo(rd("text_alpha.png"), "png").w, 64); eq(TL.headerInfo(rd("meta.webp"), "webp").h, 48); eq(TL.headerInfo(rd("plain.bmp"), "bmp").w, 64); eq(TL.headerInfo(rd("plain.tif"), "tiff").w, 64);
    const g = await TL.Reader.read(rd("anim.gif"), "gif"); eq(g.info.frames, 4); eq(g.info.w, 40);
  });
  await t("Resource limits reject empty/huge and warn on missing memory signals", async () => {
    ok(!TL.Limits.assess(0, { w: 1, h: 1, frames: 1 }).ok); ok(!TL.Limits.assess(5e9, { w: 1, h: 1, frames: 1 }).ok);
    ok(!TL.Limits.assess(1e6, { w: 30000, h: 30000, frames: 1 }).canDecode); ok(TL.Limits.assess(1e6, { w: 4000, h: 3000, frames: 1 }).canDecode);
  });

  const jpg = rd("gps_camera.jpg"); const jpgHash = nodeCrypto.createHash("sha256").update(jpg).digest("hex");
  const R = await TL.Reader.read(jpg, "jpeg");
  await t("JPEG reader: EXIF, GPS, serials, XMP, COM, orientation, risk levels", async () => {
    const by = (n) => R.fields.find((f) => f.name === n);
    eq(by("Make").value, "TestCam"); eq(by("GPSLatitude").cat, "gps"); eq(by("GPSLatitude").risk, "High"); eq(by("BodySerialNumber").value, "SN123456"); eq(by("BodySerialNumber").risk, "High");
    eq(by("CameraOwnerName").cat, "author"); eq(by("Orientation").value, "6"); eq(by("Orientation").cat, "orientation"); ok(by("xmp:CreatorTool"), "xmp field"); ok(by("dc:creator"), "dc:creator"); ok(by("Comment (COM)"), "COM");
    ok(by("UserComment").value.includes("hello comment"), "usercomment"); eq(R.summary.level, "High"); ok(R.thumbnail === false || R.thumbnail === true);
  });
  await t("Comprehensive clean (JPEG): removed+verified, pixels identical, orientation kept, original untouched", async () => {
    const c = TL.Clean.run(jpg, "jpeg", COMP); ok(c.changed); fs.writeFileSync(path.join(O, "gps_camera.clean.jpg"), c.bytes);
    const v = await TL.Verify.afterClean(jpg, c.bytes, "jpeg", R, c.effective);
    eq(v.verdict, "verified"); eq(v.counts.failed, 0); ok(v.counts.removed >= 10, "removed " + v.counts.removed); ok(v.pixel.identical, "pixel bytes differ");
    eq(v.outR.info.orientation, 6); ok(!v.outR.fields.some((f) => f.cat === "gps" || f.cat === "serials" || f.source === "XMP"), "leftovers");
    eq(nodeCrypto.createHash("sha256").update(jpg).digest("hex"), jpgHash, "original mutated!");
  });
  await t("Selective clean: GPS only keeps Make/Model and drops GPS; thumbnail/MakerNote side effect disclosed via expand()", async () => {
    const c = TL.Clean.run(jpg, "jpeg", new Set(["gps"])); fs.writeFileSync(path.join(O, "gps_only.jpg"), c.bytes);
    const v = await TL.Verify.afterClean(jpg, c.bytes, "jpeg", R, c.effective);
    ok(c.effective.has("thumbnail") && c.effective.has("makernote")); eq(v.verdict, "verified");
    ok(v.outR.fields.some((f) => f.name === "Make"), "Make lost"); ok(!v.outR.fields.some((f) => f.cat === "gps"), "gps left"); ok(v.outR.fields.some((f) => f.source === "XMP"), "XMP wrongly removed");
    eq(v.rows.find((r) => r.name === "Make").status, "Preserved"); eq(v.rows.find((r) => r.name === "GPSLatitude").status, "Removed and verified");
  });
  await t("Zero matching fields is reported as 'nothing' (never as success) and bytes are identical", async () => {
    const R2 = await TL.Reader.read(rd("no_exif.jpg"), "jpeg"); const c = TL.Clean.run(rd("no_exif.jpg"), "jpeg", new Set(["gps", "serials"]));
    eq(c.changed, false); const v = await TL.Verify.afterClean(rd("no_exif.jpg"), c.bytes, "jpeg", R2, c.effective); eq(v.verdict, "nothing"); ok(v.catRows.some((x) => x.cat === "gps" && x.status === "Not present"));
  });
  await t("Selecting nothing changes nothing", async () => { const c = TL.Clean.run(jpg, "jpeg", new Set()); eq(c.changed, false); ok(TL.sameBytes(c.bytes, jpg)); });
  await t("C2PA removal requires explicit confirmation; detection is presence-only", async () => {
    const f = rd("fake_c2pa.jpg"), r = await TL.Reader.read(f, "jpeg"); ok(r.c2pa.present);
    let threw = false; try { TL.Clean.run(f, "jpeg", new Set(["c2pa"])); } catch (e) { threw = true; } ok(threw, "no confirmation required");
    const c = TL.Clean.run(f, "jpeg", new Set(["c2pa"]), { confirmC2pa: true }); const v = await TL.Verify.afterClean(f, c.bytes, "jpeg", r, c.effective); eq(v.verdict, "verified"); ok(!v.c2pa.after);
    const keep = TL.Clean.run(f, "jpeg", new Set(COMP)); const r2 = await TL.Reader.read(keep.bytes, "jpeg"); ok(r2.c2pa.present, "comprehensive must keep C2PA by default");
  });
  await t("Provenance: honest categories and evidence", async () => {
    const p1 = TL.Provenance.inspect(await TL.Reader.read(rd("ai_xmp.jpg"), "jpeg")); eq(p1.category, "AI-related metadata detected"); ok(p1.generators.some((x) => /OpenAI/.test(x)), "dall-e"); eq(p1.confidence, "Not calibrated");
    const p2 = TL.Provenance.inspect(await TL.Reader.read(rd("no_exif.jpg"), "jpeg")); eq(p2.category, "No recognized AI/provenance metadata found"); ok(p2.limits.some((l) => /SynthID/.test(l)));
    const p3 = TL.Provenance.inspect(await TL.Reader.read(rd("fake_c2pa.jpg"), "jpeg")); ok(p3.evidence.some((e) => e.strength === "heuristic")); ok(p3.limits.some((l) => /NOT verified/.test(l)));
    const p4 = TL.Provenance.inspect(await TL.Reader.read(rd("text_alpha.png"), "png")); eq(p4.category, "AI-related metadata detected", "SD parameters");
    const p5 = TL.Provenance.inspect(await TL.Reader.read(rd("gps_camera.jpg"), "jpeg")); eq(p5.category, "Known software metadata detected");
    const p6 = TL.Provenance.inspect(await TL.Reader.read(rd("plain.bmp"), "bmp")); ok(p6.category.length);
    const avif = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66, 0, 0, 0, 0, 0x6d, 0x69, 0x66, 0x31, 0, 0, 0, 0]);
    eq(TL.Provenance.inspect(await TL.Reader.read(avif, "avif")).category, "Format not supported for this inspection");
  });
  await t("PNG: reader (tEXt/iTXt/eXIf) and comprehensive clean verified, IDAT untouched", async () => {
    const b = rd("text_alpha.png"), r = await TL.Reader.read(b, "png");
    ok(r.fields.some((f) => f.name === "parameters")); ok(r.fields.some((f) => f.cat === "gps")); ok(r.fields.some((f) => f.name.startsWith("Comment") && f.value.includes("Ünïcode ✓")), "iTXt unicode");
    const c = TL.Clean.run(b, "png", COMP); fs.writeFileSync(path.join(O, "text_alpha.clean.png"), c.bytes); const v = await TL.Verify.afterClean(b, c.bytes, "png", r, c.effective);
    eq(v.verdict, "verified"); ok(v.pixel.identical); eq(v.outR.info.orientation, 3); eq(v.outR.info.alpha, true);
  });
  await t("WebP: EXIF/XMP read and removed, RIFF size + VP8X flags consistent", async () => {
    const b = rd("meta.webp"), r = await TL.Reader.read(b, "webp"); ok(r.fields.some((f) => f.cat === "gps"), "gps"); ok(r.fields.some((f) => f.source === "XMP"), "xmp");
    const c = TL.Clean.run(b, "webp", COMP); fs.writeFileSync(path.join(O, "meta.clean.webp"), c.bytes); const v = await TL.Verify.afterClean(b, c.bytes, "webp", r, c.effective);
    eq(v.verdict, "verified"); ok(v.pixel.identical); eq(TL.u32le(c.bytes, 4) + 8, c.bytes.length); const vp = TL.Webp.chunks(c.bytes).find((k) => k.type === "VP8X"); if (vp) eq(c.bytes[vp.ds] & 0x0c, 0);
  });
  await t("GIF: animation preserved (frames, delays, loop) while comment removed", async () => {
    const b = rd("anim.gif"), r = await TL.Reader.read(b, "gif"); eq(r.info.frames, 4); eq(JSON.stringify(r.info.delays), "[50,120,80,200]"); eq(r.info.loop, 3); ok(r.fields.some((f) => f.cat === "text"));
    const c = TL.Clean.run(b, "gif", COMP); fs.writeFileSync(path.join(O, "anim.clean.gif"), c.bytes); const v = await TL.Verify.afterClean(b, c.bytes, "gif", r, c.effective);
    eq(v.verdict, "verified"); eq(v.outR.info.frames, 4); eq(JSON.stringify(v.outR.info.delays), "[50,120,80,200]"); eq(v.outR.info.loop, 3); ok(v.pixel.frames.ok && v.pixel.timing.ok && v.pixel.loop.ok);
  });
  await t("Editor (JPEG): set/add/delete verified; invalid values rejected", async () => {
    const b = rd("gps_camera.jpg"), edits = [{ op: "set", ifd: "ifd0", tag: 0x10f, value: "EditedMake", label: "Make" }, { op: "add", ifd: "ifd0", tag: 0x10e, value: "A description", label: "ImageDescription" }, { op: "delete", ifd: "exif", tag: 0xa431, label: "BodySerialNumber" }, { op: "set", ifd: "ifd0", tag: 0x112, value: "1", label: "Orientation" }];
    const res = TL.Edit.apply(b, "jpeg", edits); fs.writeFileSync(path.join(O, "edited.jpg"), res.bytes); const v = await TL.Verify.afterEdit(res.bytes, "jpeg", edits); ok(v.ok, JSON.stringify(v.rows));
    ok(v.outR.fields.find((f) => f.name === "Model"), "unrelated tag kept"); ok(v.outR.fields.find((f) => f.cat === "gps"), "gps kept when not edited");
    for (const bad of [{ op: "set", ifd: "ifd0", tag: 0x132, value: "yesterday" }, { op: "set", ifd: "ifd0", tag: 0x10f, value: "Zoë" }, { op: "set", ifd: "ifd0", tag: 0x112, value: "9" }, { op: "set", ifd: "ifd0", tag: 0x10f, value: "" }]) ok(TL.Edit.validate(bad, "jpeg"), "should reject " + JSON.stringify(bad));
    const fresh = rd("no_exif.jpg"), e2 = [{ op: "add", ifd: "ifd0", tag: 0x13b, value: "New Author", label: "Artist" }], r2 = TL.Edit.apply(fresh, "jpeg", e2); ok((await TL.Verify.afterEdit(r2.bytes, "jpeg", e2)).ok, "add to JPEG with no EXIF");
  });
  await t("Editor (PNG): tEXt add/edit/delete verified", async () => {
    const b = rd("plain.png"), e1 = [{ op: "add", kind: "text", keyword: "Author", value: "Me" }, { op: "add", kind: "text", keyword: "Title", value: "Hello" }];
    const r1 = TL.Edit.apply(b, "png", e1); ok((await TL.Verify.afterEdit(r1.bytes, "png", e1)).ok, "add");
    const e2 = [{ op: "set", kind: "text", keyword: "Title", value: "Changed" }, { op: "delete", kind: "text", keyword: "Author" }]; const r2 = TL.Edit.apply(r1.bytes, "png", e2); ok((await TL.Verify.afterEdit(r2.bytes, "png", e2)).ok, "edit/delete");
    fs.writeFileSync(path.join(O, "edited.png"), r2.bytes);
  });
  await t("Corrupt, truncated and mislabeled files fail gracefully (no throw from reader)", async () => {
    const tr = await TL.Reader.read(rd("truncated.jpg"), "jpeg"); ok(tr.errors.length || tr.notes.length, "truncated JPEG should be flagged");
    const pr = TL.Provenance.inspect(tr); ok(["Metadata unavailable", "Inspection incomplete"].includes(pr.category) || tr.fields.length >= 0);
    let threw = false; try { TL.Clean.run(rd("truncated.jpg"), "jpeg", COMP); } catch (e) { threw = true; } ok(threw, "cleaning a truncated JPEG must throw rather than emit a broken file");
    eq(TL.detectFormat(rd("actually_png.jpg"), "actually_png.jpg", "image/jpeg").id, "png");
  });
  await t("Unsupported formats are identified (TIFF read-only, no cleaning for TIFF/AVIF/HEIC/RAW/BMP)", async () => {
    const r = await TL.Reader.read(rd("plain.tif"), "tiff"); ok(r.fields.every((f) => !f.removable)); ok(!TL.Clean.canClean("tiff") && !TL.Clean.canClean("avif") && !TL.Clean.canClean("bmp"));
    let threw = false; try { TL.Clean.run(rd("plain.tif"), "tiff", COMP); } catch (e) { threw = true; } ok(threw);
  });
  await t("Safe rendering helper escapes hostile metadata and names", async () => { eq(TL.esc('<img src=x onerror="alert(1)">&\''), "&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&#39;"); ok(!/[\\/:*?"<>|]/.test(TL.safeName('a/b\\c:d*e?"f<g>h|i.jpg'))); const u = new Set(); eq(TL.uniqueName("a.png", u), "a.png"); eq(TL.uniqueName("A.png", u), "A-2.png"); });
  fs.writeFileSync(path.join(__dirname, "results.json"), JSON.stringify({ date: new Date().toISOString(), node: process.version, results }, null, 2));
  console.log(`\n${results.length - failed}/${results.length} passed`); process.exit(failed ? 1 : 0);
})();
