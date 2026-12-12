/* TraceLess — container walkers for JPEG, PNG, WebP and GIF. They locate blocks; they never decode pixels. */
(function (g) {
  "use strict";
  const TL = g.TL;

  const Jpeg = {
    /* Segments before the first SOS. Everything from `scanStart` on (SOS header + entropy data + EOI) is copied verbatim. */
    segments(b) {
      if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) throw new Error("The JPEG header (SOI) was not found.");
      const segs = []; let p = 2;
      while (p < b.length) {
        if (b[p] !== 0xff) throw new Error("Unexpected data between JPEG segments at byte " + p + ".");
        while (p < b.length && b[p] === 0xff) p++;
        if (p >= b.length) throw new Error("Truncated JPEG marker.");
        const m = b[p++], s = p - 2;
        if (m === 0xd9) return { segs, scanStart: s, complete: true };
        if (m === 0xda) return { segs, scanStart: s, complete: b[b.length - 2] === 0xff && b[b.length - 1] === 0xd9 };
        if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { segs.push({ m, s, e: p, ds: p, de: p }); continue; }
        if (p + 2 > b.length) throw new Error("Truncated JPEG segment length.");
        const len = TL.u16be(b, p);
        if (len < 2 || p + len > b.length) throw new Error("Invalid or truncated JPEG segment length (marker 0x" + m.toString(16) + ").");
        segs.push({ m, s, e: p + len, ds: p + 2, de: p + len }); p += len;
      }
      throw new Error("The JPEG has no image scan (SOS) — the file looks truncated.");
    },
  };

  const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const Png = {
    chunks(b) {
      if (b.length < 20 || !PNG_SIG.every((v, i) => b[i] === v)) throw new Error("The PNG signature was not found.");
      const out = []; let p = 8, end = false;
      while (p + 12 <= b.length) {
        const len = TL.u32be(b, p);
        if (len > b.length - p - 12) throw new Error("A PNG chunk is truncated or has an invalid length.");
        const type = TL.ascii(b, p + 4, p + 8);
        out.push({ type, s: p, ds: p + 8, de: p + 8 + len, e: p + 12 + len });
        p += 12 + len;
        if (type === "IEND") { end = true; break; }
      }
      if (!end) throw new Error("The PNG IEND chunk is missing — the file looks truncated.");
      return out;
    },
    chunkBytes(type, data) {
      const t = TL.bytesOf(type), body = TL.concat([t, data]);
      return TL.concat([TL.w32be(data.length), body, TL.w32be(TL.crc32(body))]);
    },
  };

  const Webp = {
    chunks(b) {
      if (TL.ascii(b, 0, 4) !== "RIFF" || TL.ascii(b, 8, 12) !== "WEBP") throw new Error("The RIFF/WEBP header was not found.");
      const total = TL.u32le(b, 4) + 8;
      if (total > b.length) throw new Error("The WebP file is truncated (RIFF size exceeds the file).");
      const out = []; let p = 12;
      while (p + 8 <= total) {
        const len = TL.u32le(b, p + 4), de = p + 8 + len, e = de + (len & 1);
        if (de > total) throw new Error("A WebP chunk is truncated.");
        out.push({ type: TL.ascii(b, p, p + 4), s: p, ds: p + 8, de, e: Math.min(e, total) });
        p = e;
      }
      return out;
    },
  };

  const Gif = {
    parse(b) {
      const r = { w: TL.u16le(b, 6), h: TL.u16le(b, 8), blocks: [], frames: 0, delays: [], disposals: [], loop: null, comments: [], apps: [], transparentFrames: 0 };
      const flags = b[10]; let p = 13;
      if (flags & 0x80) p += 3 * (1 << ((flags & 7) + 1));
      const skipSub = () => { while (true) { if (p >= b.length) throw new Error("GIF data is truncated."); const n = b[p++]; if (!n) return; p += n; } };
      let pendingDelay = 0, pendingDisp = 0, pendingTrans = false;
      while (p < b.length) {
        const s = p, t = b[p++];
        if (t === 0x3b) { r.blocks.push({ kind: "trailer", s, e: p }); r.complete = true; return r; }
        if (t === 0x21) {
          const label = b[p++];
          if (label === 0xf9) { const n = b[p]; pendingDelay = TL.u16le(b, p + 2) * 10; pendingDisp = (b[p + 1] >> 2) & 7; pendingTrans = !!(b[p + 1] & 1); p += 1 + n; skipSub(); r.blocks.push({ kind: "gce", s, e: p }); }
          else if (label === 0xfe) { const ds = p; skipSub(); let txt = ""; let q = ds; while (b[q]) { txt += TL.ascii(b, q + 1, q + 1 + b[q]); q += 1 + b[q]; } r.comments.push(txt); r.blocks.push({ kind: "comment", s, e: p }); }
          else if (label === 0xff) { const n = b[p]; const id = TL.ascii(b, p + 1, p + 1 + n); p += 1 + n; const ds = p; skipSub(); if (id.startsWith("NETSCAPE2.0") && b[ds] === 3) r.loop = TL.u16le(b, ds + 2); r.apps.push(id); r.blocks.push({ kind: id.startsWith("NETSCAPE") || id.startsWith("ANIMEXTS") ? "loop" : "app", id, s, e: p }); }
          else if (label === 0x01) { p += 1 + b[p]; skipSub(); r.blocks.push({ kind: "plain", s, e: p }); }
          else { skipSub(); r.blocks.push({ kind: "unknownext", label, s, e: p }); }
        } else if (t === 0x2c) {
          const f = b[p + 8]; p += 9; if (f & 0x80) p += 3 * (1 << ((f & 7) + 1));
          p++; skipSub();
          r.frames++; r.delays.push(pendingDelay); r.disposals.push(pendingDisp); if (pendingTrans) r.transparentFrames++;
          pendingDelay = 0; pendingDisp = 0; pendingTrans = false;
          r.blocks.push({ kind: "image", s, e: p });
        } else throw new Error("Unexpected GIF block 0x" + t.toString(16) + " at byte " + s + ".");
      }
      throw new Error("The GIF trailer is missing — the file looks truncated.");
    },
  };
  TL.Jpeg = Jpeg; TL.Png = Png; TL.Webp = Webp; TL.Gif = Gif;
})(typeof window !== "undefined" ? window : globalThis);
