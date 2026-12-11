/* TraceLess — MetadataReader. Reads (never modifies) metadata and returns a normalized result. Values are untrusted text. */
(function (g) {
  "use strict";
  const TL = g.TL;
  const MAXV = 2000;
  const cut = (s) => (s.length > MAXV ? s.slice(0, MAXV) + "… [truncated, " + s.length + " characters]" : s);
  TL.EDITABLE_EXIF = { "ifd0:272": 1, "ifd0:271": 1, "ifd0:305": 1, "ifd0:306": 1, "ifd0:315": 1, "ifd0:316": 1, "ifd0:33432": 1, "ifd0:270": 1, "exif:36867": 1, "exif:36868": 1, "exif:42032": 1, "exif:42033": 1, "exif:42034": 1 };
  TL.EXIF_ADDABLE = [
    { ifd: "ifd0", tag: 0x10e, name: "ImageDescription" }, { ifd: "ifd0", tag: 0x10f, name: "Make" }, { ifd: "ifd0", tag: 0x110, name: "Model" }, { ifd: "ifd0", tag: 0x131, name: "Software" },
    { ifd: "ifd0", tag: 0x132, name: "DateTime", date: true }, { ifd: "ifd0", tag: 0x13b, name: "Artist" }, { ifd: "ifd0", tag: 0x8298, name: "Copyright" },
    { ifd: "exif", tag: 0x9003, name: "DateTimeOriginal", date: true }, { ifd: "exif", tag: 0x9004, name: "DateTimeDigitized", date: true }, { ifd: "exif", tag: 0xa430, name: "CameraOwnerName" },
  ];

  function Ctx(fmt) {
    const c = { fmt, fields: [], texts: [], notes: [], errors: [], inspected: [], notInspected: [], info: {}, c2pa: { present: false, bytes: null, where: "" }, thumbnail: false, _k: {} };
    c.add = (f) => { const base = f.key; c._k[base] = (c._k[base] || 0) + 1; f.n = c._k[base] - 1; f.id = base + "#" + f.n; if (typeof f.value === "string") f.value = cut(f.value); f.removable = f.removable !== false; TL.classify(f); c.fields.push(f); return f; };
    return c;
  }

  function addExif(c, T, source, wrapperLabel) {
    for (const ifd of ["ifd0", "exif", "gps", "ifd1", "interop"]) {
      for (const e of T[ifd]) {
        if ([0x8769, 0x8825, 0xa005].includes(e.tag) && e.type === 4) continue;
        if (ifd === "ifd0" && (e.tag === 0x111 || e.tag === 0x117 || e.tag === 0x14a)) continue;
        if (ifd === "ifd1" && (e.tag === 0x201 || e.tag === 0x202)) continue;
        const cat = TL.exifCat(ifd, e.tag), val = TL.Tiff.text(T, e), editKey = ifd + ":" + e.tag;
        const canEdit = source === "EXIF" && wrapperLabel === "jpeg" && (TL.EDITABLE_EXIF[editKey] || (ifd === "ifd0" && e.tag === 0x112));
        const f = c.add({ key: "EXIF|" + ifd + "|" + e.tag, source: "EXIF", group: ifd === "gps" ? "GPS" : ifd === "ifd1" ? "EXIF thumbnail IFD" : ifd === "exif" ? "EXIF (Exif IFD)" : ifd === "interop" ? "EXIF (Interoperability)" : "EXIF (Main IFD)", name: e.name, tagId: e.tag, ifd, typeName: ["", "BYTE", "ASCII", "SHORT", "LONG", "RATIONAL", "SBYTE", "UNDEFINED", "SSHORT", "SLONG", "SRATIONAL", "FLOAT", "DOUBLE", "IFD"][e.type] || "type " + e.type, value: val, cat, editable: !!canEdit, removable: cat !== "orientation" });
        c.texts.push({ source: "EXIF " + e.name, value: f.value, field: f });
      }
    }
    if (T.thumbnail) c.thumbnail = true;
    const o = T.ifd0.find((e) => e.tag === 0x112); if (o) c.info.orientation = TL.Tiff.num(T, o);
    T.errors.forEach((m) => c.notes.push("EXIF: " + m));
  }

  function parseXmp(c, text, container) {
    if (/trainedAlgorithmicMedia|compositeSynthetic|algorithmicMedia|compositeWithTrainedAlgorithmicMedia/.test(text)) c.info.xmpAiSourceType = (/(trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|compositeSynthetic|algorithmicMedia)/.exec(text) || [])[1];
    let n = 0; const seen = new Set();
    const push = (name, value) => { if (n >= 300 || /^(xmlns|rdf:about|x:xmptk)/i.test(name)) return; const v = value.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(); if (!v) return; n++; const f = c.add({ key: "XMP|" + name, source: "XMP", group: "XMP", name, value: v, cat: "xmp", container }); c.texts.push({ source: "XMP " + name, value: f.value, field: f }); };
    for (const m of text.matchAll(/\s([A-Za-z][\w.-]*:[\w.-]+)\s*=\s*"([^"]*)"/g)) { if (!seen.has(m[1] + m[2])) { seen.add(m[1] + m[2]); push(m[1], m[2]); } }
    for (const m of text.matchAll(/<([A-Za-z][\w.-]*:[\w.-]+)(?:\s[^>]*)?>((?:[^<]*|\s*<rdf:(?:Seq|Bag|Alt)>[\s\S]*?<\/rdf:(?:Seq|Bag|Alt)>\s*))<\/\1>/g)) { if (/^(rdf:|x:)/.test(m[1])) continue; push(m[1], m[2]); }
  }

  const IPTC_NAMES = { 5: "ObjectName", 12: "SubjectReference", 15: "Category", 20: "SupplementalCategories", 25: "Keywords", 40: "SpecialInstructions", 55: "DateCreated", 60: "TimeCreated", 80: "By-line (Creator)", 85: "By-line Title", 90: "City", 92: "Sub-location", 95: "Province/State", 100: "Country Code", 101: "Country", 103: "Original Transmission Reference", 105: "Headline", 110: "Credit", 115: "Source", 116: "Copyright Notice", 120: "Caption/Abstract", 122: "Writer/Editor" };
  function parseIptc(c, b, s, e) {
    let p = s + 14; // "Photoshop 3.0\0"
    while (p + 12 <= e && TL.ascii(b, p, p + 4) === "8BIM") {
      const id = TL.u16be(b, p + 4); let q = p + 6 + ((1 + b[p + 6] + 1) & ~1);
      const size = TL.u32be(b, q); q += 4;
      if (id === 0x0404) {
        let d = q; const de = Math.min(q + size, e);
        while (d + 5 <= de && b[d] === 0x1c) { const rec = b[d + 1], ds = b[d + 2], len = TL.u16be(b, d + 3); if (len & 0x8000) break; const raw = b.subarray(d + 5, d + 5 + len); let val; try { val = new TextDecoder("utf-8", { fatal: true }).decode(raw); } catch (x) { val = TL.ascii(raw, 0, raw.length); }
          if (rec === 2) { const name = IPTC_NAMES[ds] || "Dataset 2:" + ds; const f = c.add({ key: "IPTC|2:" + ds, source: "IPTC", group: "IPTC", name, value: val, cat: "iptc" }); c.texts.push({ source: "IPTC " + name, value: f.value, field: f }); if (ds === 0x0 || /digital source/i.test(name)) c.info.iptcSource = val; }
          d += 5 + len; }
      }
      p = q + size + (size & 1);
    }
  }

  async function inflate(data) {
    if (typeof DecompressionStream === "undefined") return null;
    try { const ds = new DecompressionStream("deflate"), w = ds.writable.getWriter(); w.write(data).catch(() => {}); w.close().catch(() => {}); const r = new Response(ds.readable); const buf = new Uint8Array(await r.arrayBuffer()); return buf.length > 4 * 1048576 ? buf.subarray(0, 4 * 1048576) : buf; } catch (e) { return null; }
  }
  const utf8 = (u) => { try { return new TextDecoder("utf-8", { fatal: false }).decode(u); } catch (e) { return TL.ascii(u, 0, u.length); } };

  function iccInfo(b, s, e, c, label) {
    const size = e - s; let name = "";
    try {
      const n = TL.u32be(b, s + 128);
      for (let i = 0; i < n && i < 100; i++) { const t = TL.ascii(b, s + 132 + i * 12, s + 136 + i * 12), off = TL.u32be(b, s + 136 + i * 12); if (t === "desc") { const ty = TL.ascii(b, s + off, s + off + 4); if (ty === "desc") name = TL.ascii(b, s + off + 12, s + off + 12 + TL.u32be(b, s + off + 8) - 1); else if (ty === "mluc") name = new TextDecoder("utf-16be").decode(b.subarray(s + off + 28, s + off + 28 + TL.u32be(b, s + off + 20))); break; } }
    } catch (x) { /* profile description is optional */ }
    c.info.icc = name || "ICC profile";
    c.add({ key: "ICC|profile", source: "ICC", group: "ICC color profile", name: "ICC Profile", value: (name ? name + " — " : "") + TL.fmtBytes(size) + (label ? " (" + label + ")" : ""), cat: "icc" });
  }

  async function readJpeg(b, c) {
    c.inspected.push("JFIF/APP segments", "EXIF", "XMP", "IPTC", "ICC", "COM", "C2PA (presence only)");
    const { segs, complete } = TL.Jpeg.segments(b);
    if (!complete) c.notes.push("The JPEG does not end with an EOI marker; it may be truncated.");
    const icc = [], c2 = []; let xmpMain = null;
    for (const sg of segs) {
      const s = sg.ds, e = sg.de, m = sg.m;
      if (m === 0xe0 && TL.ascii(b, s, s + 4) === "JFIF") c.add({ key: "JFIF|header", source: "JFIF", group: "JFIF", name: "JFIF header", value: "version " + b[s + 5] + "." + String(b[s + 6]).padStart(2, "0") + ", density " + TL.u16be(b, s + 8) + "×" + TL.u16be(b, s + 10), cat: "technical", removable: false });
      else if (m === 0xe1 && TL.ascii(b, s, s + 6) === "Exif\0\0") { const T = TL.Tiff.parse(b, s + 6, e); if (T) addExif(c, T, "EXIF", "jpeg"); else c.notes.push("An EXIF segment could not be parsed."); }
      else if (m === 0xe1 && TL.ascii(b, s, s + 29) === "http://ns.adobe.com/xap/1.0/\0") { xmpMain = utf8(b.subarray(s + 29, e)); parseXmp(c, xmpMain, "APP1"); }
      else if (m === 0xe1 && TL.ascii(b, s, s + 34) === "http://ns.adobe.com/xmp/extension/\0") c.add({ key: "XMP|extended", source: "XMP", group: "XMP", name: "Extended XMP segment", value: TL.fmtBytes(e - s) + " (not parsed)", cat: "xmp" });
      else if (m === 0xe2 && TL.ascii(b, s, s + 12) === "ICC_PROFILE\0") icc.push(b.subarray(s + 14, e));
      else if (m === 0xed && TL.ascii(b, s, s + 13) === "Photoshop 3.0") parseIptc(c, b, s, e);
      else if (m === 0xeb && (TL.ascii(b, s, s + 2) === "JP")) { c2.push(b.subarray(s, e)); }
      else if (m === 0xfe) { const t = utf8(b.subarray(s, e)); const f = c.add({ key: "JPEG|COM", source: "COM", group: "JPEG comment", name: "Comment (COM)", value: t, cat: "text" }); c.texts.push({ source: "JPEG comment", value: f.value, field: f }); }
      else if (m >= 0xe0 && m <= 0xef) c.add({ key: "JPEG|APP" + (m - 0xe0) + "|" + TL.ascii(b, s, Math.min(s + 12, e)).replace(/[^\x20-\x7e]/g, ""), source: "JPEG", group: "Other application segments", name: "APP" + (m - 0xe0) + " segment", value: TL.fmtBytes(e - s) + " — \"" + TL.ascii(b, s, Math.min(s + 16, e)).replace(/[^\x20-\x7e]/g, "·") + "\"", cat: m === 0xee && TL.ascii(b, s, s + 5) === "Adobe" ? "technical" : "unknown", removable: !(m === 0xee && TL.ascii(b, s, s + 5) === "Adobe") });
    }
    if (icc.length) { const all = TL.concat(icc); iccInfo(all, 0, all.length, c, icc.length > 1 ? "multi-segment" : ""); }
    if (c2.length) { c.c2pa = { present: true, bytes: TL.concat(c2), where: "JPEG APP11 (JUMBF)", segments: c2.length }; c.add({ key: "C2PA|manifest", source: "C2PA", group: "Provenance", name: "C2PA / JUMBF manifest store", value: "present — " + TL.fmtBytes(TL.concat(c2).length) + " (parsed as bytes only; signature not validated)", cat: "c2pa" }); }
    c.info.segmentsFound = segs.length;
  }

  async function readPng(b, c) {
    c.inspected.push("PNG chunks", "EXIF (eXIf)", "XMP (iTXt)", "ICC (iCCP)", "text chunks", "C2PA (presence only)");
    const chunks = TL.Png.chunks(b), KNOWN = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "sBIT", "bKGD", "hIST", "pHYs", "sPLT", "acTL", "fcTL", "fdAT", "cICP", "mDCV", "cLLI", "oFFs", "pCAL", "sCAL", "sTER"]);
    for (const k of chunks) {
      const t = k.type, d = b.subarray(k.ds, k.de);
      if (t === "IHDR") { c.info.bitDepth = d[8]; c.info.colorType = d[9]; c.info.alpha = d[9] === 4 || d[9] === 6; }
      else if (t === "acTL") { c.info.animated = true; c.info.frames = TL.u32be(d, 0); c.notes.push("This is an animated PNG (APNG). Frames are kept untouched; they are not individually inspected."); }
      else if (t === "tRNS") c.info.alpha = true;
      else if (t === "eXIf") { const T = TL.Tiff.parse(b, k.ds, k.de); if (T) addExif(c, T, "EXIF", "png"); else c.notes.push("An eXIf chunk could not be parsed."); }
      else if (t === "tEXt") { const z = d.indexOf(0); if (z > 0) { const kw = TL.latin1(d, 0, z), v = TL.latin1(d, z + 1, d.length); const f = c.add({ key: "PNG|tEXt|" + kw, source: "PNG", group: "PNG text chunks", name: kw, kw, value: v, cat: "text", editable: true, chunk: "tEXt" }); c.texts.push({ source: "PNG tEXt " + kw, value: f.value, field: f }); } }
      else if (t === "zTXt") { const z = d.indexOf(0); if (z > 0) { const kw = TL.latin1(d, 0, z); const u = await inflate(d.subarray(z + 2)); const f = c.add({ key: "PNG|zTXt|" + kw, source: "PNG", group: "PNG text chunks", name: kw + " (zTXt)", kw, value: u ? utf8(u) : "[compressed text; could not be decoded in this browser]", cat: "text", chunk: "zTXt" }); c.texts.push({ source: "PNG zTXt " + kw, value: f.value, field: f }); } }
      else if (t === "iTXt") {
        const z = d.indexOf(0); if (z > 0) {
          const kw = utf8(d.subarray(0, z)), comp = d[z + 1]; let q = z + 3; while (q < d.length && d[q]) q++; q++; while (q < d.length && d[q]) q++; q++;
          let body = d.subarray(q); if (comp) body = (await inflate(body)) || null;
          const v = body ? utf8(body) : "[compressed text; could not be decoded in this browser]";
          if (kw === "XML:com.adobe.xmp") { if (body) parseXmp(c, v, "iTXt"); else c.add({ key: "XMP|packet", source: "XMP", group: "XMP", name: "XMP packet", value: "compressed", cat: "xmp" }); c.fields.filter((f) => f.container === "iTXt").forEach((f) => (f.chunk = "iTXt")); }
          else { const f = c.add({ key: "PNG|iTXt|" + kw, source: "PNG", group: "PNG text chunks", name: kw + " (iTXt)", kw, value: v, cat: "text", chunk: "iTXt" }); c.texts.push({ source: "PNG iTXt " + kw, value: f.value, field: f }); }
        }
      } else if (t === "iCCP") { const z = d.indexOf(0); c.info.icc = TL.latin1(d, 0, z); c.add({ key: "ICC|profile", source: "ICC", group: "ICC color profile", name: "ICC Profile (iCCP)", value: TL.latin1(d, 0, z) + " — compressed, " + TL.fmtBytes(d.length), cat: "icc" }); }
      else if (t === "tIME" && d.length === 7) c.add({ key: "PNG|tIME", source: "PNG", group: "PNG chunks", name: "tIME (last modification)", value: TL.u16be(d, 0) + "-" + String(d[2]).padStart(2, "0") + "-" + String(d[3]).padStart(2, "0") + " " + String(d[4]).padStart(2, "0") + ":" + String(d[5]).padStart(2, "0") + ":" + String(d[6]).padStart(2, "0") + " UTC", cat: "datetime" });
      else if (t === "caBX") { c.c2pa = { present: true, bytes: d, where: "PNG caBX chunk" }; c.add({ key: "C2PA|manifest", source: "C2PA", group: "Provenance", name: "C2PA manifest (caBX)", value: "present — " + TL.fmtBytes(d.length) + " (parsed as bytes only; signature not validated)", cat: "c2pa" }); }
      else if (t === "pHYs" && d.length === 9) c.add({ key: "PNG|pHYs", source: "PNG", group: "PNG chunks", name: "pHYs (pixel density)", value: TL.u32be(d, 0) + " × " + TL.u32be(d, 4) + (d[8] === 1 ? " px/m" : ""), cat: "technical", removable: false });
      else if (!KNOWN.has(t) && (t.charCodeAt(0) & 32)) c.add({ key: "PNG|unknown|" + t, source: "PNG", group: "Unrecognized chunks", name: "Chunk " + t, value: TL.fmtBytes(d.length), cat: "unknown" });
    }
  }

  async function readWebp(b, c) {
    c.inspected.push("RIFF chunks", "EXIF", "XMP", "ICC", "C2PA (presence only)");
    c.notInspected.push("Animation frame contents");
    const chunks = TL.Webp.chunks(b);
    for (const k of chunks) {
      const t = k.type, d = b.subarray(k.ds, k.de);
      if (t === "VP8X") { c.info.animated = !!(d[0] & 2); c.info.alpha = !!(d[0] & 0x10); }
      else if (t === "EXIF") { const off = TL.ascii(d, 0, 6) === "Exif\0\0" ? 6 : 0; const T = TL.Tiff.parse(b, k.ds + off, k.de); if (T) addExif(c, T, "EXIF", "webp"); else c.notes.push("A WebP EXIF chunk could not be parsed."); }
      else if (t === "XMP ") parseXmp(c, utf8(d), "RIFF");
      else if (t === "ICCP") iccInfo(b, k.ds, k.de, c, "");
      else if (t === "C2PA") { c.c2pa = { present: true, bytes: d, where: "WebP C2PA chunk" }; c.add({ key: "C2PA|manifest", source: "C2PA", group: "Provenance", name: "C2PA manifest", value: "present — " + TL.fmtBytes(d.length) + " (parsed as bytes only; signature not validated)", cat: "c2pa" }); }
      else if (!["VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF"].includes(t)) c.add({ key: "RIFF|" + t, source: "RIFF", group: "Unrecognized chunks", name: "Chunk \"" + t + "\"", value: TL.fmtBytes(d.length), cat: "unknown" });
    }
  }

  async function readGif(b, c) {
    c.inspected.push("GIF comments", "GIF application extensions", "frame timing");
    const G = TL.Gif.parse(b);
    c.info.frames = G.frames; c.info.delays = G.delays; c.info.loop = G.loop; c.info.animated = G.frames > 1; c.info.disposals = G.disposals; c.info.alpha = G.transparentFrames > 0;
    G.comments.forEach((t) => { const f = c.add({ key: "GIF|comment", source: "GIF", group: "GIF comments", name: "Comment extension", value: t, cat: "text" }); c.texts.push({ source: "GIF comment", value: f.value, field: f }); });
    for (const id of G.apps) if (!/^NETSCAPE|^ANIMEXTS/.test(id)) { c.add({ key: "GIF|app|" + id, source: "GIF", group: "GIF application extensions", name: "Application extension", value: id, cat: /XMP/.test(id) ? "xmp" : /ICCRGBG1/.test(id) ? "icc" : "unknown" }); }
    if (!G.complete) c.notes.push("The GIF has no trailer.");
  }

  async function readTiff(b, c) {
    c.inspected.push("TIFF IFD0/EXIF/GPS tags (read-only)"); c.notInspected.push("Page image data", "XMP/IPTC inside tags");
    const T = TL.Tiff.parse(b, 0, b.length); if (!T) throw new Error("The TIFF structure could not be parsed.");
    addExif(c, T, "TIFF", "tiff"); c.info.pages = T.pages; c.info.frames = T.pages; c.fields.forEach((f) => { f.removable = false; f.editable = false; });
  }
  async function readBmp(b, c) { c.inspected.push("BMP header"); c.notes.push("BMP files carry no EXIF/XMP/IPTC metadata structures."); }

  TL.Reader = {
    async read(bytes, fmt) {
      const c = Ctx(fmt);
      c.info = Object.assign(c.info, TL.headerInfo(bytes, fmt));
      try {
        if (fmt === "jpeg") await readJpeg(bytes, c);
        else if (fmt === "png") await readPng(bytes, c);
        else if (fmt === "webp") await readWebp(bytes, c);
        else if (fmt === "gif") await readGif(bytes, c);
        else if (fmt === "tiff") await readTiff(bytes, c);
        else if (fmt === "bmp") await readBmp(bytes, c);
        else { c.unsupported = true; c.notInspected.push("All metadata (reading is not implemented for " + TL.FORMATS[fmt].label + ")"); }
      } catch (e) { c.errors.push(e.message || String(e)); c.incomplete = true; }
      // XMP written by a generator may include a DigitalSourceType even when no other field is recognised
      if (!c.unsupported && fmt !== "bmp") { c.notInspected.push("MakerNote contents", "Pixel data and steganographic or invisible watermarks"); }
      c.summary = TL.privacySummary(c.fields);
      delete c._k;
      return c;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
