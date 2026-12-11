/* TraceLess — ConversionEngine + AnimationHandler (frame extraction). Browser-only: uses canvas encoders the browser really provides. */
(function (g) {
  "use strict";
  const TL = g.TL, MIME = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };
  let supportCache = null;
  const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const toBlob = (c, type, q) => new Promise((res) => c.toBlob(res, type, q));
  const magic = (b) => (b[0] === 0xff && b[1] === 0xd8 ? "jpeg" : b[0] === 0x89 && b[1] === 0x50 ? "png" : TL.ascii(b, 0, 4) === "RIFF" && TL.ascii(b, 8, 12) === "WEBP" ? "webp" : TL.ascii(b, 4, 8) === "ftyp" && /avif|avis/.test(TL.ascii(b, 8, 12)) ? "avif" : "");

  TL.Convert = {
    MIME,
    /* Probe real encoder support by encoding a 1×1 canvas and checking the returned MIME type. */
    async support() {
      if (supportCache) return supportCache;
      const r = { jpeg: false, png: false, webp: false, avif: false };
      try { const c = canvasOf(1, 1); for (const k of Object.keys(r)) { const b = await toBlob(c, MIME[k], 0.8); r[k] = !!b && b.type === MIME[k]; } } catch (e) { /* no canvas */ }
      return (supportCache = r);
    },
    frameDecoderAvailable: () => typeof g.ImageDecoder === "function",
    /* Decode one frame of an animated image. Needs ImageDecoder (Chromium-based browsers); otherwise only the first frame is available. */
    async decodeFrame(bytes, mime, index) {
      if (index > 0 && TL.Convert.frameDecoderAvailable()) {
        const dec = new ImageDecoder({ data: bytes, type: mime });
        try { await dec.tracks.ready; const { image } = await dec.decode({ frameIndex: index }); const bmp = await createImageBitmap(image); image.close(); return bmp; } finally { dec.close(); }
      }
      if (index > 0) throw new Error("Choosing a specific frame needs the ImageDecoder API, which this browser does not provide. Only frame 1 can be used.");
      return createImageBitmap(new Blob([bytes], { type: mime }));
    },
    async run(bytes, fmt, o) {
      const sup = await TL.Convert.support();
      if (!sup[o.target]) throw new Error("This browser cannot encode " + o.target.toUpperCase() + ".");
      const mime = TL.FORMATS[fmt].mime, notes = [];
      let bmp;
      try { bmp = await TL.Convert.decodeFrame(bytes, mime, o.frame || 0); } catch (e) { throw new Error(e.message && /ImageDecoder/.test(e.message) ? e.message : "This browser could not decode the image (" + (e.message || "unsupported format") + ").") ; }
      const w = bmp.width, h = bmp.height, c = canvasOf(w, h), ctx = c.getContext("2d");
      if (o.target === "jpeg") { ctx.fillStyle = o.bg || "#ffffff"; ctx.fillRect(0, 0, w, h); notes.push("JPEG has no transparency; transparent areas are filled with " + (o.bg || "#ffffff") + "."); }
      ctx.drawImage(bmp, 0, 0); bmp.close && bmp.close();
      const lossy = o.target !== "png";
      const blob = await toBlob(c, MIME[o.target], lossy ? Math.min(1, Math.max(0.05, o.quality || 0.92)) : undefined);
      c.width = c.height = 0;
      if (!blob) throw new Error("The browser failed to encode the image.");
      const out = new Uint8Array(await blob.arrayBuffer());
      if (magic(out) !== o.target) throw new Error("The browser returned " + (magic(out) || "an unknown format") + " instead of " + o.target.toUpperCase() + ". The conversion was discarded.");
      /* verification: decode the OUTPUT and re-read its metadata */
      const chk = await createImageBitmap(new Blob([out], { type: MIME[o.target] })); const dimOk = chk.width === w && chk.height === h; chk.close && chk.close();
      const r = await TL.Reader.read(out, o.target);
      notes.push(lossy ? "Lossy conversion: pixel data differs from the original. All metadata (including ICC profile and orientation tags) is not carried over; EXIF orientation is applied to the pixels." : "PNG output is lossless with respect to the decoded pixels; metadata and ICC profile are not carried over.");
      if (TL.FORMATS[fmt] && (fmt === "gif" || (TL.headerInfo(bytes, fmt).animated))) notes.push("Animated source: only one frame was written. Animation is not preserved in this output.");
      return { bytes: out, w, h, target: o.target, mime: MIME[o.target], notes, verification: { decoded: true, dimensionsMatch: dimOk, formatSignature: magic(out), metadataFieldsInOutput: r.fields.length } };
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
