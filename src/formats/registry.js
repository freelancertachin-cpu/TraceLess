/* TraceLess — format detection (magic bytes), header dimensions and the capability matrix. */
(function (g) {
  "use strict";
  const TL = g.TL;
  const F = (label, mime, exts, caps) => ({ label, mime, exts, caps });
  /* Statuses: Full, Partial, Read-only, Preview-only, Unsupported, Not tested. "Preview" depends on the browser and is probed at runtime. */
  TL.FORMATS = {
    jpeg: F("JPEG", "image/jpeg", ["jpg", "jpeg", "jpe", "jfif"], { recognize: "Full", preview: "Full", read: "Full", edit: "Partial", remove: "Full", convert: "Full", animation: "n/a", verify: "Full" }),
    png:  F("PNG", "image/png", ["png"], { recognize: "Full", preview: "Full", read: "Full", edit: "Partial", remove: "Full", convert: "Full", animation: "Not supported (APNG frames are kept untouched, not inspected)", verify: "Full" }),
    webp: F("WebP", "image/webp", ["webp"], { recognize: "Full", preview: "Browser-dependent", read: "Partial", edit: "Unsupported", remove: "Partial", convert: "Full", animation: "Kept untouched when cleaning; static conversion only", verify: "Partial" }),
    gif:  F("GIF", "image/gif", ["gif"], { recognize: "Full", preview: "Full", read: "Partial", edit: "Unsupported", remove: "Partial", convert: "Static frame only", animation: "Preserved when cleaning", verify: "Full" }),
    bmp:  F("BMP", "image/bmp", ["bmp", "dib"], { recognize: "Full", preview: "Full", read: "Partial", edit: "Unsupported", remove: "Unsupported", convert: "Full", animation: "n/a", verify: "Unsupported" }),
    tiff: F("TIFF", "image/tiff", ["tif", "tiff"], { recognize: "Full", preview: "Browser-dependent", read: "Read-only", edit: "Unsupported", remove: "Unsupported", convert: "Browser-dependent", animation: "Pages not inspected", verify: "Unsupported" }),
    avif: F("AVIF", "image/avif", ["avif"], { recognize: "Full", preview: "Browser-dependent", read: "Unsupported", edit: "Unsupported", remove: "Unsupported", convert: "Browser-dependent", animation: "Unsupported", verify: "Unsupported" }),
    heic: F("HEIC / HEIF", "image/heic", ["heic", "heif", "hif"], { recognize: "Full", preview: "Browser-dependent (mostly Safari)", read: "Unsupported", edit: "Unsupported", remove: "Unsupported", convert: "Browser-dependent", animation: "Unsupported", verify: "Unsupported" }),
    raw:  F("RAW camera file", "application/octet-stream", ["cr2", "cr3", "nef", "arw", "dng", "orf", "rw2", "raf", "pef", "srw"], { recognize: "Partial (signature or extension)", preview: "Unsupported", read: "Unsupported", edit: "Unsupported", remove: "Unsupported", convert: "Unsupported", animation: "n/a", verify: "Unsupported" }),
  };
  TL.CAP_LABELS = { recognize: "Recognition", preview: "Preview / decode", read: "Metadata reading", edit: "Metadata editing", remove: "Metadata removal", convert: "Conversion", animation: "Animation / pages", verify: "Output verification" };

  const RAW_EXT = new Set(TL.FORMATS.raw.exts);
  const extOf = (name) => { const m = /\.([^.]+)$/.exec(name || ""); return m ? m[1].toLowerCase() : ""; };
  TL.extOf = extOf;

  /* Returns {id|null, note}. id is decided by file signature; extension/MIME are only compared. */
  TL.detectFormat = function (b, name, mime) {
    let id = null, note = "";
    const A = (s, o = 0) => TL.ascii(b, o, o + s.length) === s;
    if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) id = "jpeg";
    else if (b.length >= 8 && b[0] === 0x89 && A("PNG\r\n\x1a\n", 1)) id = "png";
    else if (A("GIF87a") || A("GIF89a")) id = "gif";
    else if (A("RIFF") && A("WEBP", 8)) id = "webp";
    else if (b.length >= 26 && A("BM") && TL.u32le(b, 10) < b.length) id = "bmp";
    else if (A("FUJIFILMCCD-RAW")) id = "raw";
    else if (b.length > 12 && A("ftyp", 4)) {
      const brand = TL.ascii(b, 8, 12);
      if (brand === "avif" || brand === "avis") id = "avif";
      else if (brand === "crx ") id = "raw";
      else if (["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1", "heif"].includes(brand)) id = "heic";
      else note = "Unrecognized ISO-BMFF brand \"" + brand + "\".";
    } else if (b.length >= 8 && ((b[0] === 0x49 && b[1] === 0x49 && b[2] === 0x2a && b[3] === 0) || (b[0] === 0x4d && b[1] === 0x4d && b[2] === 0 && b[3] === 0x2a))) {
      const e = extOf(name);
      id = RAW_EXT.has(e) ? "raw" : "tiff";
      if (b[0] === 0x49 && b[8] === 0x43 && b[9] === 0x52) id = "raw"; // CR2
    } else if (b.length >= 4 && b[0] === 0x49 && b[1] === 0x49 && (b[2] === 0x52 || b[2] === 0x55) && RAW_EXT.has(extOf(name))) id = "raw"; // ORF / RW2
    const ext = extOf(name), res = { id, note, warnings: [] };
    if (!id) return res;
    const f = TL.FORMATS[id];
    if (ext && !f.exts.includes(ext) && !(id === "raw" && RAW_EXT.has(ext))) res.warnings.push("The file extension \"." + ext + "\" does not match the detected format (" + f.label + "). The detected signature is used.");
    if (mime && id !== "raw" && mime !== f.mime && !(id === "jpeg" && mime === "image/jpg") && !(id === "heic" && /heif/.test(mime))) res.warnings.push("The browser reported MIME type " + mime + ", which differs from the detected " + f.mime + ".");
    return res;
  };

  /* Header-only dimension/frame parsing (never decodes pixels). Returns {w,h,frames,animated}. */
  TL.headerInfo = function (b, id) {
    const o = { w: 0, h: 0, frames: 1, animated: false };
    try {
      if (id === "png") { o.w = TL.u32be(b, 16); o.h = TL.u32be(b, 20); }
      else if (id === "gif") { o.w = TL.u16le(b, 6); o.h = TL.u16le(b, 8); }
      else if (id === "bmp") { o.w = TL.u32le(b, 18) | 0; o.h = Math.abs(TL.u32le(b, 22) | 0); }
      else if (id === "jpeg") {
        let p = 2;
        while (p + 4 < b.length) {
          if (b[p] !== 0xff) { p++; continue; }
          const m = b[p + 1];
          if (m === 0xff) { p++; continue; }
          if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { p += 2; continue; }
          const len = TL.u16be(b, p + 2);
          if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { o.h = TL.u16be(b, p + 5); o.w = TL.u16be(b, p + 7); break; }
          if (m === 0xda) break;
          p += 2 + len;
        }
      } else if (id === "webp") {
        let p = 12;
        while (p + 8 <= b.length) {
          const t = TL.ascii(b, p, p + 4), len = TL.u32le(b, p + 4), d = p + 8;
          if (t === "VP8X") { o.w = 1 + (b[d + 4] | (b[d + 5] << 8) | (b[d + 6] << 16)); o.h = 1 + (b[d + 7] | (b[d + 8] << 8) | (b[d + 9] << 16)); if (b[d] & 2) o.animated = true; }
          else if (t === "VP8 " && !o.w) { o.w = TL.u16le(b, d + 6) & 0x3fff; o.h = TL.u16le(b, d + 8) & 0x3fff; }
          else if (t === "VP8L" && !o.w) { const v = TL.u32le(b, d + 1); o.w = (v & 0x3fff) + 1; o.h = ((v >>> 14) & 0x3fff) + 1; }
          else if (t === "ANMF") o.frames++;
          p = d + len + (len & 1);
        }
        if (o.animated) o.frames = Math.max(o.frames - 1, 1);
      } else if (id === "tiff" || id === "raw") {
        const t = TL.Tiff && TL.Tiff.parse(b, 0, b.length);
        if (t) for (const e of t.ifd0) { const v = TL.Tiff.num(t, e); if (e.tag === 256) o.w = v; if (e.tag === 257) o.h = v; }
      } else if (id === "avif" || id === "heic") {
        const s = TL.ascii(b, 0, Math.min(b.length, 1 << 20)), i = s.indexOf("ispe");
        if (i > 0) { o.w = TL.u32be(b, i + 8); o.h = TL.u32be(b, i + 12); }
      }
    } catch (e) { /* header unreadable: leave zeros, the caller treats this as "unknown" */ }
    return o;
  };

  /* Smart resource manager: byte-level work vs. decode-level work, scaled by whatever the browser exposes. */
  TL.Limits = {
    budget() {
      const nav = g.navigator || {};
      const mem = nav.deviceMemory ? nav.deviceMemory * 1024 * 1024 * 1024 : 0; // GB, capped at 8 by browsers
      return { decodeBytes: mem ? Math.min(mem * 0.2, 1536 * 1048576) : 384 * 1048576, fileBytes: mem ? Math.min(mem * 0.1, 200 * 1048576) : 100 * 1048576, known: !!mem };
    },
    assess(size, info) {
      const B = TL.Limits.budget(), out = { ok: true, canDecode: true, messages: [] };
      if (size === 0) return { ok: false, canDecode: false, messages: ["This file is empty (0 bytes)."] };
      if (size > B.fileBytes) return { ok: false, canDecode: false, messages: ["This file (" + TL.fmtBytes(size) + ") is larger than the " + TL.fmtBytes(B.fileBytes) + " this browser session can safely handle. Try a smaller file or process fewer files at once."] };
      const px = info.w * info.h;
      if (px > 0) {
        const est = px * 4 * (info.animated || info.frames > 1 ? 2 : 1) * 2;
        if (info.w > 32767 || info.h > 32767 || px > 268e6) { out.canDecode = false; out.messages.push("Dimensions " + info.w + "×" + info.h + " exceed what browsers can decode or draw. Metadata work is still possible; conversion is disabled."); }
        else if (est > B.decodeBytes) { out.canDecode = false; out.messages.push("This image may exceed the available browser memory for conversion or previews (estimated " + TL.fmtBytes(est) + "). Try a smaller or lower-resolution image."); }
        else if (px / Math.max(size, 1) > 3000) out.messages.push("Very high pixel-to-byte ratio (possible decompression bomb); decoding is allowed but may be slow.");
      }
      if (info.frames > 5000) { out.ok = false; out.canDecode = false; out.messages.push("Too many frames/pages (" + info.frames + ")."); }
      if (!B.known) out.messages.push("Memory signals are not exposed by this browser, so conservative fallback limits are used.");
      return out;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
