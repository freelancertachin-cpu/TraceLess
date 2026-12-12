/* TraceLess — CleaningEngine + MetadataEditor. Always returns NEW bytes; the input array is never modified. */
(function (g) {
  "use strict";
  const TL = g.TL;
  const EXIF_CATS = ["gps", "serials", "author", "imageid", "device", "datetime", "software", "comments", "makernote", "thumbnail", "exiftech"];

  /* Rewriting an EXIF block always drops thumbnail, MakerNote and Interoperability data (they hold absolute offsets that cannot be rewritten safely). */
  function expand(sel) {
    const s = new Set(sel);
    if (EXIF_CATS.some((c) => s.has(c))) { s.add("thumbnail"); s.add("makernote"); }
    return s;
  }
  function modelFrom(T) { return { little: T.little, ifd0: T.ifd0.slice(), exif: T.exif.slice(), gps: T.gps.slice() }; }
  /* Filter an EXIF model by removed categories. Orientation is always kept. Returns bytes or null when nothing is left. */
  function exifBytes(model, sel) {
    const keep = (ifd) => (e) => { const cat = TL.exifCat(ifd, e.tag); return cat === "orientation" || !sel.has(cat); };
    const m = { little: model.little, ifd0: model.ifd0.filter(keep("ifd0")), exif: model.exif.filter(keep("exif")), gps: sel.has("gps") ? [] : model.gps };
    const real = m.ifd0.length + m.exif.length + m.gps.length;
    if (!real) return null;
    return TL.Tiff.build(m);
  }
  function needsExifRewrite(T, sel) {
    if (!T) return false;
    if (EXIF_CATS.some((c) => sel.has(c))) return true;
    return false;
  }

  function cleanJpeg(b, sel, notes) {
    const { segs, scanStart } = TL.Jpeg.segments(b), out = [b.subarray(0, 2)];
    let changed = false;
    for (const sg of segs) {
      const s = sg.ds, e = sg.de, m = sg.m; let drop = false, repl = null;
      if (m === 0xe1 && TL.ascii(b, s, s + 6) === "Exif\0\0") {
        const T = TL.Tiff.parse(b, s + 6, e);
        if (T && needsExifRewrite(T, sel)) { const nb = exifBytes(modelFrom(T), sel); if (!nb) drop = true; else { const body = TL.concat([TL.bytesOf("Exif\0\0"), nb]); repl = TL.concat([new Uint8Array([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]); } }
        else if (!T && (sel.has("unknown"))) drop = true;
      } else if (m === 0xe1 && TL.ascii(b, s, s + 4) === "http" && sel.has("xmp")) drop = true;
      else if (m === 0xe2 && TL.ascii(b, s, s + 11) === "ICC_PROFILE" && sel.has("icc")) drop = true;
      else if (m === 0xed && TL.ascii(b, s, s + 13) === "Photoshop 3.0" && sel.has("iptc")) drop = true;
      else if (m === 0xeb && TL.ascii(b, s, s + 2) === "JP" && sel.has("c2pa")) drop = true;
      else if (m === 0xfe && sel.has("text")) drop = true;
      else if (m >= 0xe0 && m <= 0xef && sel.has("unknown")) {
        const known = (m === 0xe0 && TL.ascii(b, s, s + 4) === "JFIF") || (m === 0xe1 && (TL.ascii(b, s, s + 6) === "Exif\0\0" || TL.ascii(b, s, s + 4) === "http")) || (m === 0xe2 && TL.ascii(b, s, s + 11) === "ICC_PROFILE") || (m === 0xed && TL.ascii(b, s, s + 13) === "Photoshop 3.0") || (m === 0xeb && TL.ascii(b, s, s + 2) === "JP") || (m === 0xee && TL.ascii(b, s, s + 5) === "Adobe");
        if (!known) drop = true;
      }
      if (drop) changed = true; else if (repl) { out.push(repl); changed = true; } else out.push(b.subarray(sg.s, sg.e));
    }
    out.push(b.subarray(scanStart));
    return { bytes: changed ? TL.concat(out) : b.slice(), changed };
  }

  function cleanPng(b, sel) {
    const chunks = TL.Png.chunks(b), out = [b.subarray(0, 8)]; let changed = false;
    const KNOWN = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "sBIT", "bKGD", "hIST", "pHYs", "sPLT", "acTL", "fcTL", "fdAT", "cICP", "mDCV", "cLLI", "oFFs", "pCAL", "sCAL", "sTER"]);
    for (const k of chunks) {
      const t = k.type; let drop = false, repl = null;
      if (t === "eXIf") { const T = TL.Tiff.parse(b, k.ds, k.de); if (T && needsExifRewrite(T, sel)) { const nb = exifBytes(modelFrom(T), sel); if (!nb) drop = true; else repl = TL.Png.chunkBytes("eXIf", nb); } }
      else if (t === "tEXt" || t === "zTXt") drop = sel.has("text");
      else if (t === "iTXt") { const d = b.subarray(k.ds, k.de), z = d.indexOf(0); const isXmp = z > 0 && TL.latin1(d, 0, z) === "XML:com.adobe.xmp"; drop = isXmp ? sel.has("xmp") : sel.has("text"); }
      else if (t === "tIME") drop = sel.has("datetime");
      else if (t === "iCCP") drop = sel.has("icc");
      else if (t === "caBX") drop = sel.has("c2pa");
      else if (!KNOWN.has(t) && (t.charCodeAt(0) & 32)) drop = sel.has("unknown");
      if (drop) changed = true; else if (repl) { out.push(repl); changed = true; } else out.push(b.subarray(k.s, k.e));
    }
    return { bytes: changed ? TL.concat(out) : b.slice(), changed };
  }

  function cleanWebp(b, sel) {
    const chunks = TL.Webp.chunks(b), body = []; let changed = false, hasExif = false, hasXmp = false, hasIcc = false, vp8x = -1;
    for (const k of chunks) {
      const t = k.type; let drop = false, repl = null;
      if (t === "EXIF") { const pre = TL.ascii(b, k.ds, k.ds + 6) === "Exif\0\0" ? 6 : 0; const T = TL.Tiff.parse(b, k.ds + pre, k.de); if (T && needsExifRewrite(T, sel)) { const nb = exifBytes(modelFrom(T), sel); if (!nb) drop = true; else repl = pre ? TL.concat([TL.bytesOf("Exif\0\0"), nb]) : nb; } }
      else if (t === "XMP ") drop = sel.has("xmp");
      else if (t === "ICCP") drop = sel.has("icc");
      else if (t === "C2PA") drop = sel.has("c2pa");
      else if (!["VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF", "EXIF"].includes(t)) drop = sel.has("unknown");
      if (drop) { changed = true; continue; }
      if (t === "EXIF") hasExif = true; if (t === "XMP ") hasXmp = true; if (t === "ICCP") hasIcc = true;
      if (repl) { changed = true; const pad = repl.length & 1 ? 1 : 0; body.push(TL.concat([TL.bytesOf(t), TL.w32le(repl.length), repl, new Uint8Array(pad)])); }
      else { if (t === "VP8X") vp8x = body.length; body.push(b.slice(k.s, k.e)); }
    }
    if (!changed) return { bytes: b.slice(), changed: false };
    if (vp8x >= 0) { const v = body[vp8x]; v[8] = (v[8] & ~0x08 & ~0x04 & ~0x20) | (hasExif ? 0x08 : 0) | (hasXmp ? 0x04 : 0) | (hasIcc ? 0x20 : 0); }
    const payload = TL.concat(body);
    return { bytes: TL.concat([TL.bytesOf("RIFF"), TL.w32le(payload.length + 4), TL.bytesOf("WEBP"), payload]), changed };
  }

  function cleanGif(b, sel) {
    const G = TL.Gif.parse(b), first = G.blocks[0].s, out = [b.subarray(0, first)]; let changed = false;
    for (const k of G.blocks) {
      let drop = false;
      if (k.kind === "comment") drop = sel.has("text");
      else if (k.kind === "app") drop = /XMP/.test(k.id) ? sel.has("xmp") : /ICCRGBG1/.test(k.id) ? sel.has("icc") : sel.has("unknown");
      else if (k.kind === "unknownext") drop = sel.has("unknown");
      if (drop) changed = true; else out.push(b.subarray(k.s, k.e));
    }
    return { bytes: changed ? TL.concat(out) : b.slice(), changed };
  }

  /* Hash input = every byte that affects decoded pixels/animation; metadata blocks are excluded. */
  function coreBytes(b, fmt) {
    if (fmt === "jpeg") { const { segs, scanStart } = TL.Jpeg.segments(b), o = []; for (const s of segs) if (!(s.m >= 0xe0 && s.m <= 0xef && !(s.m === 0xee && TL.ascii(b, s.ds, s.ds + 5) === "Adobe")) && s.m !== 0xfe) o.push(b.subarray(s.s, s.e)); o.push(b.subarray(scanStart)); return TL.concat(o); }
    if (fmt === "png") { const keep = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "gAMA", "cHRM", "sRGB", "sBIT", "bKGD", "hIST", "pHYs", "sPLT", "acTL", "fcTL", "fdAT", "cICP", "mDCV", "cLLI"]); return TL.concat(TL.Png.chunks(b).filter((k) => keep.has(k.type)).map((k) => b.subarray(k.s, k.e))); }
    if (fmt === "webp") { const o = []; for (const k of TL.Webp.chunks(b)) { if (k.type === "VP8X") o.push(b.subarray(k.ds + 4, k.de)); else if (["VP8 ", "VP8L", "ALPH", "ANIM", "ANMF"].includes(k.type)) o.push(b.subarray(k.s, k.e)); } return TL.concat(o); }
    if (fmt === "gif") { const G = TL.Gif.parse(b), o = [b.subarray(0, G.blocks[0].s)]; for (const k of G.blocks) if (["gce", "image", "loop", "plain", "trailer"].includes(k.kind)) o.push(b.subarray(k.s, k.e)); return TL.concat(o); }
    return b;
  }

  const CLEANABLE = new Set(["jpeg", "png", "webp", "gif"]);
  TL.Clean = {
    EXIF_CATS, expand, coreBytes, canClean: (fmt) => CLEANABLE.has(fmt),
    run(bytes, fmt, selection, opts = {}) {
      if (!CLEANABLE.has(fmt)) throw new Error("Metadata removal is not implemented for " + (TL.FORMATS[fmt] ? TL.FORMATS[fmt].label : fmt) + ".");
      const sel = expand(selection);
      if (sel.has("c2pa") && !opts.confirmC2pa) throw new Error("Removing C2PA / Content Credentials needs explicit confirmation.");
      const r = fmt === "jpeg" ? cleanJpeg(bytes, sel) : fmt === "png" ? cleanPng(bytes, sel) : fmt === "webp" ? cleanWebp(bytes, sel) : cleanGif(bytes, sel);
      r.effective = sel; return r;
    },
  };

  /* ---------- Editor ---------- */
  const DATE_RX = /^\d{4}:(0[1-9]|1[0-2]):(0[1-9]|[12]\d|3[01]) ([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;
  TL.Edit = {
    /* edit: {op:'set'|'add'|'delete', ifd, tag, value} (JPEG EXIF) or {op, kind:'text', keyword, value} (PNG tEXt). Returns an error string or null. */
    validate(edit, fmt) {
      if (edit.op === "delete") return null;
      if (fmt === "png") {
        if (!/^[\x20-\x7e\xa1-\xff]{1,79}$/.test(edit.keyword || "") || /^\s|\s$/.test(edit.keyword)) return "PNG text keywords must be 1–79 printable Latin-1 characters without leading/trailing spaces.";
        if (/[^\x20-\x7e\xa0-\xff\n]/.test(edit.value || "")) return "PNG tEXt values support Latin-1 characters only (no emoji or other scripts).";
        return null;
      }
      if (edit.tag === 0x112) return /^[1-8]$/.test(String(edit.value)) ? null : "Orientation must be a whole number from 1 to 8.";
      const v = String(edit.value ?? "");
      if (/[^\x20-\x7e]/.test(v)) return "EXIF ASCII fields support printable ASCII only (no accents, emoji or line breaks).";
      if (!v.length) return "Value cannot be empty — use Delete to remove a tag.";
      if (v.length > 1000) return "Value is too long (max 1000 characters).";
      if ([0x132, 0x9003, 0x9004].includes(edit.tag) && !DATE_RX.test(v)) return "Dates must use the EXIF format YYYY:MM:DD HH:MM:SS.";
      return null;
    },
    apply(bytes, fmt, edits) {
      if (fmt !== "jpeg" && fmt !== "png") throw new Error("Editing is not implemented for this format.");
      for (const e of edits) { const err = TL.Edit.validate(e, fmt); if (err) throw new Error(err); }
      return fmt === "jpeg" ? editJpeg(bytes, edits) : editPng(bytes, edits);
    },
  };
  function applyExifEdits(model, edits) {
    for (const e of edits) {
      const list = model[e.ifd]; if (!list) continue;
      const i = list.findIndex((x) => x.tag === e.tag);
      if (e.op === "delete") { if (i >= 0) list.splice(i, 1); continue; }
      const ent = e.tag === 0x112 ? TL.Tiff.makeShort(0x112, +e.value, model.little) : TL.Tiff.makeAscii(e.tag, e.value);
      if (i >= 0) list[i] = ent; else list.push(ent);
    }
  }
  function editJpeg(b, edits) {
    const { segs, scanStart } = TL.Jpeg.segments(b), exifEdits = edits.filter((e) => e.ifd);
    let T = null, idx = -1;
    segs.forEach((sg, i) => { if (idx < 0 && sg.m === 0xe1 && TL.ascii(b, sg.ds, sg.ds + 6) === "Exif\0\0") { const t = TL.Tiff.parse(b, sg.ds + 6, sg.de); if (t) { T = t; idx = i; } } });
    const model = T ? modelFrom(T) : { little: false, ifd0: [], exif: [], gps: [] };
    applyExifEdits(model, exifEdits);
    const nb = exifBytes(model, new Set());
    const seg = nb ? (() => { const body = TL.concat([TL.bytesOf("Exif\0\0"), nb]); if (body.length + 2 > 65535) throw new Error("The edited EXIF block would be too large for a JPEG segment."); return TL.concat([new Uint8Array([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]); })() : null;
    const out = [b.subarray(0, 2)]; let placed = false;
    segs.forEach((sg, i) => {
      if (i === idx) { if (seg) out.push(seg); placed = true; return; }
      if (idx < 0 && !placed && seg && sg.m !== 0xe0) { out.push(seg); placed = true; }
      out.push(b.subarray(sg.s, sg.e));
    });
    if (!placed && seg) out.push(seg);
    out.push(b.subarray(scanStart));
    const lost = T && (T.thumbnail || T.hasMakerNote || T.interop.length);
    return { bytes: TL.concat(out), sideEffects: lost ? ["EXIF thumbnail, MakerNote and Interoperability data cannot be rewritten safely and were removed with the EXIF rewrite."] : [] };
  }
  function editPng(b, edits) {
    const chunks = TL.Png.chunks(b), out = [b.subarray(0, 8)], handled = new Set();
    for (const k of chunks) {
      if (k.type === "tEXt") {
        const d = b.subarray(k.ds, k.de), z = d.indexOf(0), kw = TL.latin1(d, 0, z);
        const ed = edits.find((e) => e.keyword === kw && !handled.has(e));
        if (ed) { handled.add(ed); if (ed.op === "delete") continue; out.push(TL.Png.chunkBytes("tEXt", TL.concat([TL.bytesOf(kw), new Uint8Array([0]), TL.bytesOf(ed.value)]))); continue; }
      } else if (k.type === "zTXt" || k.type === "iTXt") {
        const d = b.subarray(k.ds, k.de), z = d.indexOf(0), kw = TL.latin1(d, 0, z);
        const ed = edits.find((e) => e.op === "delete" && e.keyword === kw && e.chunk === k.type && !handled.has(e));
        if (ed) { handled.add(ed); continue; }
      }
      if (k.type === "IEND") for (const e of edits) if ((e.op === "add" || e.op === "set") && !handled.has(e)) { handled.add(e); out.push(TL.Png.chunkBytes("tEXt", TL.concat([TL.bytesOf(e.keyword), new Uint8Array([0]), TL.bytesOf(e.value)]))); }
      out.push(b.subarray(k.s, k.e));
    }
    return { bytes: TL.concat(out), sideEffects: [] };
  }
})(typeof window !== "undefined" ? window : globalThis);
