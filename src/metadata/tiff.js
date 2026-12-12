/* TraceLess — EXIF/TIFF parser and rebuilder. Pure functions on Uint8Array. */
(function (g) {
  "use strict";
  const TL = g.TL;
  const TS = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4, 16: 8 };
  const NAMES = {
    ifd0: { 0x100: "ImageWidth", 0x101: "ImageLength", 0x102: "BitsPerSample", 0x103: "Compression", 0x106: "PhotometricInterpretation", 0x10e: "ImageDescription", 0x10f: "Make", 0x110: "Model", 0x111: "StripOffsets", 0x112: "Orientation", 0x115: "SamplesPerPixel", 0x116: "RowsPerStrip", 0x117: "StripByteCounts", 0x11a: "XResolution", 0x11b: "YResolution", 0x11c: "PlanarConfiguration", 0x128: "ResolutionUnit", 0x131: "Software", 0x132: "DateTime", 0x13b: "Artist", 0x13c: "HostComputer", 0x13e: "WhitePoint", 0x13f: "PrimaryChromaticities", 0x211: "YCbCrCoefficients", 0x213: "YCbCrPositioning", 0x214: "ReferenceBlackWhite", 0x8298: "Copyright", 0x9c9b: "XPTitle", 0x9c9c: "XPComment", 0x9c9d: "XPAuthor", 0x9c9e: "XPKeywords", 0x9c9f: "XPSubject", 0xc4a5: "PrintIM", 0xa401: "CustomRendered" },
    exif: { 0x829a: "ExposureTime", 0x829d: "FNumber", 0x8822: "ExposureProgram", 0x8827: "ISO", 0x8830: "SensitivityType", 0x9000: "ExifVersion", 0x9003: "DateTimeOriginal", 0x9004: "DateTimeDigitized", 0x9010: "OffsetTime", 0x9011: "OffsetTimeOriginal", 0x9012: "OffsetTimeDigitized", 0x9101: "ComponentsConfiguration", 0x9102: "CompressedBitsPerPixel", 0x9201: "ShutterSpeedValue", 0x9202: "ApertureValue", 0x9203: "BrightnessValue", 0x9204: "ExposureBiasValue", 0x9205: "MaxApertureValue", 0x9206: "SubjectDistance", 0x9207: "MeteringMode", 0x9208: "LightSource", 0x9209: "Flash", 0x920a: "FocalLength", 0x9214: "SubjectArea", 0x927c: "MakerNote", 0x9286: "UserComment", 0x9290: "SubSecTime", 0x9291: "SubSecTimeOriginal", 0x9292: "SubSecTimeDigitized", 0xa000: "FlashpixVersion", 0xa001: "ColorSpace", 0xa002: "PixelXDimension", 0xa003: "PixelYDimension", 0xa20e: "FocalPlaneXResolution", 0xa20f: "FocalPlaneYResolution", 0xa210: "FocalPlaneResolutionUnit", 0xa217: "SensingMethod", 0xa300: "FileSource", 0xa301: "SceneType", 0xa401: "CustomRendered", 0xa402: "ExposureMode", 0xa403: "WhiteBalance", 0xa404: "DigitalZoomRatio", 0xa405: "FocalLengthIn35mmFilm", 0xa406: "SceneCaptureType", 0xa407: "GainControl", 0xa408: "Contrast", 0xa409: "Saturation", 0xa40a: "Sharpness", 0xa40c: "SubjectDistanceRange", 0xa420: "ImageUniqueID", 0xa430: "CameraOwnerName", 0xa431: "BodySerialNumber", 0xa432: "LensSpecification", 0xa433: "LensMake", 0xa434: "LensModel", 0xa435: "LensSerialNumber" },
    gps: { 0: "GPSVersionID", 1: "GPSLatitudeRef", 2: "GPSLatitude", 3: "GPSLongitudeRef", 4: "GPSLongitude", 5: "GPSAltitudeRef", 6: "GPSAltitude", 7: "GPSTimeStamp", 8: "GPSSatellites", 9: "GPSStatus", 10: "GPSMeasureMode", 11: "GPSDOP", 12: "GPSSpeedRef", 13: "GPSSpeed", 14: "GPSTrackRef", 15: "GPSTrack", 16: "GPSImgDirectionRef", 17: "GPSImgDirection", 18: "GPSMapDatum", 19: "GPSDestLatitudeRef", 20: "GPSDestLatitude", 21: "GPSDestLongitudeRef", 22: "GPSDestLongitude", 23: "GPSDestBearingRef", 24: "GPSDestBearing", 25: "GPSDestDistanceRef", 26: "GPSDestDistance", 27: "GPSProcessingMethod", 28: "GPSAreaInformation", 29: "GPSDateStamp", 30: "GPSDifferential", 31: "GPSHPositioningError" },
    ifd1: { 0x103: "Compression", 0x201: "ThumbnailOffset", 0x202: "ThumbnailLength", 0x11a: "XResolution", 0x11b: "YResolution", 0x128: "ResolutionUnit" },
    interop: { 1: "InteropIndex", 2: "InteropVersion" },
  };
  const hex = (n) => "0x" + n.toString(16).padStart(4, "0");
  const tagName = (ifd, tag) => (NAMES[ifd] && NAMES[ifd][tag]) || (ifd === "exif" && NAMES.ifd0[tag]) || "Tag " + hex(tag);

  /* Parse a TIFF block located at b[start..end). Returns null when the header is not valid. */
  function parse(b, start, end) {
    if (end - start < 8) return null;
    const little = b[start] === 0x49 && b[start + 1] === 0x49, big = b[start] === 0x4d && b[start + 1] === 0x4d;
    if (!little && !big) return null;
    const dv = new DataView(b.buffer, b.byteOffset + start, end - start);
    if (dv.getUint16(2, little) !== 42) return null;
    const T = { little, start, end, ifd0: [], exif: [], gps: [], ifd1: [], interop: [], hasMakerNote: false, pages: 0, thumbnail: false, errors: [] };
    const len = end - start;
    const seen = new Set();
    function readIfd(off, name) {
      if (off < 8 || off + 2 > len || seen.has(off)) { if (off) T.errors.push("Invalid IFD offset in " + name); return { entries: [], next: 0 }; }
      seen.add(off);
      const n = dv.getUint16(off, little);
      if (n > 2048 || off + 2 + n * 12 > len) { T.errors.push(name + " entry table is out of bounds"); return { entries: [], next: 0 }; }
      const entries = [];
      for (let i = 0; i < n; i++) {
        const p = off + 2 + i * 12, tag = dv.getUint16(p, little), type = dv.getUint16(p + 2, little), count = dv.getUint32(p + 4, little);
        const sz = (TS[type] || 0) * count;
        if (!TS[type] || count > 0x1000000) { T.errors.push(name + " " + hex(tag) + ": unsupported type " + type); continue; }
        let vo = p + 8;
        if (sz > 4) { vo = dv.getUint32(p + 8, little); if (vo + sz > len) { T.errors.push(name + " " + hex(tag) + ": value out of bounds"); continue; } }
        entries.push({ tag, type, count, ifd: name, name: tagName(name, tag), data: b.slice(start + vo, start + vo + sz) });
      }
      const next = off + 2 + n * 12 + 4 <= len ? dv.getUint32(off + 2 + n * 12, little) : 0;
      return { entries, next };
    }
    const ptr = (e) => (e.type === 4 && e.data.length >= 4 ? new DataView(e.data.buffer, e.data.byteOffset, 4).getUint32(0, little) : 0);
    const first = dv.getUint32(4, little);
    const r0 = readIfd(first, "ifd0"); T.ifd0 = r0.entries; T.pages = 1;
    for (const e of r0.entries) {
      if (e.tag === 0x8769) T.exif = readIfd(ptr(e), "exif").entries;
      if (e.tag === 0x8825) T.gps = readIfd(ptr(e), "gps").entries;
    }
    for (const e of T.exif) { if (e.tag === 0xa005) T.interop = readIfd(ptr(e), "interop").entries; if (e.tag === 0x927c) T.hasMakerNote = true; }
    let nxt = r0.next, guard = 0;
    while (nxt && guard++ < 64) { const r = readIfd(nxt, guard === 1 ? "ifd1" : "page"); if (guard === 1) { T.ifd1 = r.entries; T.thumbnail = r.entries.some((e) => e.tag === 0x201 || e.tag === 0x111); } T.pages++; nxt = r.next; }
    return T;
  }

  const view = (T, e) => new DataView(e.data.buffer, e.data.byteOffset, e.data.byteLength);
  function num(T, e) { return e.data.length >= (TS[e.type] || 1) && (e.type === 3 ? view(T, e).getUint16(0, T.little) : e.type === 4 ? view(T, e).getUint32(0, T.little) : e.type === 1 || e.type === 7 ? e.data[0] : 0); }
  function values(T, e, max = 24) {
    const out = [], n = Math.min(e.count, max), dv = view(T, e), L = T.little;
    for (let i = 0; i < n; i++) {
      switch (e.type) {
        case 1: case 7: out.push(e.data[i]); break;
        case 3: out.push(dv.getUint16(i * 2, L)); break;
        case 4: out.push(dv.getUint32(i * 4, L)); break;
        case 6: out.push(dv.getInt8(i)); break;
        case 8: out.push(dv.getInt16(i * 2, L)); break;
        case 9: out.push(dv.getInt32(i * 4, L)); break;
        case 11: out.push(+dv.getFloat32(i * 4, L).toFixed(5)); break;
        case 12: out.push(+dv.getFloat64(i * 8, L).toFixed(8)); break;
        case 5: { const d = dv.getUint32(i * 8 + 4, L); out.push(d ? dv.getUint32(i * 8, L) / d : 0); break; }
        case 10: { const d = dv.getInt32(i * 8 + 4, L); out.push(d ? dv.getInt32(i * 8, L) / d : 0); break; }
      }
    }
    return out;
  }
  function text(T, e) {
    if (e.type === 2) return TL.ascii(e.data, 0, e.data.length).replace(/\0+$/, "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "·");
    if (e.tag === 0x9286 && e.data.length > 8) { const cs = TL.ascii(e.data, 0, 8).replace(/\0/g, ""); const body = e.data.subarray(8); return (cs ? cs + ": " : "") + (cs === "UNICODE" ? new TextDecoder(T.little ? "utf-16le" : "utf-16be").decode(body) : TL.ascii(body, 0, body.length)).replace(/\0+$/, ""); }
    if (e.tag >= 0x9c9b && e.tag <= 0x9c9f) return new TextDecoder("utf-16le").decode(e.data).replace(/\0+$/, "");
    if (e.type === 7) { if (e.data.length <= 4 && e.tag !== 0x927c) return Array.from(e.data).join(" "); return "[" + e.data.length + " bytes of binary data]"; }
    const v = values(T, e);
    if (e.ifd === "gps" && (e.tag === 2 || e.tag === 4) && v.length === 3) return v[0] + "° " + v[1] + "′ " + v[2].toFixed(3) + "″";
    return v.map((x) => (typeof x === "number" && !Number.isInteger(x) ? +x.toFixed(4) : x)).join(", ") + (e.count > 24 ? " …" : "");
  }

  /* Rebuild a TIFF block from entry lists. model: {little, ifd0:[], exif:[], gps:[]} where entries keep raw `data` in the model's byte order. */
  function build(model) {
    const little = !!model.little, L = little;
    const ex = model.exif.filter((e) => e.tag !== 0xa005 && e.tag !== 0x927c);
    const ifd0 = model.ifd0.filter((e) => ![0x8769, 0x8825, 0x14a, 0x111, 0x117].includes(e.tag));
    const gps = model.gps;
    const lists = [{ k: "ifd0", ents: ifd0.slice(), ptrs: [] }];
    if (ex.length) { lists[0].ptrs.push({ tag: 0x8769, to: 1 }); lists.push({ k: "exif", ents: ex.slice() }); }
    if (gps.length) { lists[0].ptrs.push({ tag: 0x8825, to: lists.length }); lists.push({ k: "gps", ents: gps.slice() }); }
    const w16 = (dv, o, v) => dv.setUint16(o, v, L), w32 = (dv, o, v) => dv.setUint32(o, v, L);
    let pos = 8; const meta = lists.map((l) => { const n = l.ents.length + (l.ptrs ? l.ptrs.length : 0); const o = pos; pos += 2 + n * 12 + 4; return { l, n, o }; });
    const dataStart = pos; let dpos = dataStart;
    const place = new Map();
    for (const m of meta) for (const e of m.l.ents) if (e.data.length > 4) { place.set(e, dpos); dpos += e.data.length + (e.data.length & 1); }
    const out = new Uint8Array(dpos), dv = new DataView(out.buffer);
    out[0] = out[1] = little ? 0x49 : 0x4d; w16(dv, 2, 42); w32(dv, 4, 8);
    for (const m of meta) {
      const all = m.l.ents.map((e) => ({ e })).concat((m.l.ptrs || []).map((p) => ({ ptr: p })));
      all.sort((a, b) => (a.e ? a.e.tag : a.ptr.tag) - (b.e ? b.e.tag : b.ptr.tag));
      w16(dv, m.o, m.n);
      all.forEach((x, i) => {
        const p = m.o + 2 + i * 12;
        if (x.ptr) { w16(dv, p, x.ptr.tag); w16(dv, p + 2, 4); w32(dv, p + 4, 1); w32(dv, p + 8, meta[x.ptr.to].o); }
        else { const e = x.e; w16(dv, p, e.tag); w16(dv, p + 2, e.type); w32(dv, p + 4, e.count); if (e.data.length > 4) { w32(dv, p + 8, place.get(e)); out.set(e.data, place.get(e)); } else out.set(e.data, p + 8); }
      });
      w32(dv, m.o + 2 + m.n * 12, 0);
    }
    return out;
  }

  /* Helpers for creating entries from JS values (used by the editor). */
  function makeAscii(tag, str) { const d = new Uint8Array(str.length + 1); for (let i = 0; i < str.length; i++) d[i] = str.charCodeAt(i); return { tag, type: 2, count: d.length, data: d }; }
  function makeShort(tag, v, little) { const d = new Uint8Array(2); new DataView(d.buffer).setUint16(0, v, little); return { tag, type: 3, count: 1, data: d }; }

  TL.Tiff = { parse, build, text, values, num, names: NAMES, tagName, makeAscii, makeShort, hex };
})(typeof window !== "undefined" ? window : globalThis);
