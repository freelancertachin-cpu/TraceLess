/* TraceLess — VerificationEngine. Re-reads the OUTPUT bytes and reports what actually happened to each field. */
(function (g) {
  "use strict";
  const TL = g.TL;
  const S = { REMOVED: "Removed and verified", ABSENT: "Not present", UNSUP: "Unsupported", KEPT: "Preserved", FAIL: "Failed" };
  TL.STATUS = S;

  async function pixelCheck(orig, out, fmt, inR, outR) {
    const res = { method: "Image-bearing bytes compared (" + (fmt === "jpeg" ? "quantization/Huffman tables + scan data" : fmt === "png" ? "IHDR/PLTE/IDAT and related chunks" : fmt === "gif" ? "all frames, timing and palette blocks" : "bitstream chunks") + "); not a decoded-pixel comparison", identical: false, details: [] };
    try {
      const a = await TL.sha256(TL.Clean.coreBytes(orig, fmt)), b = await TL.sha256(TL.Clean.coreBytes(out, fmt));
      res.identical = a === b;
    } catch (e) { res.error = e.message; }
    if (inR.info.w !== outR.info.w || inR.info.h !== outR.info.h) { res.identical = false; res.details.push("Dimensions changed"); }
    if (fmt === "gif") {
      const fi = inR.info, fo = outR.info;
      res.frames = { before: fi.frames, after: fo.frames, ok: fi.frames === fo.frames };
      res.timing = { ok: JSON.stringify(fi.delays) === JSON.stringify(fo.delays) && JSON.stringify(fi.disposals) === JSON.stringify(fo.disposals) };
      res.loop = { before: fi.loop, after: fo.loop, ok: fi.loop === fo.loop };
      if (!res.frames.ok || !res.timing.ok || !res.loop.ok) { res.identical = false; res.details.push("Animation properties changed"); }
    }
    if (inR.info.orientation !== undefined && outR.info.orientation !== inR.info.orientation) { res.identical = false; res.details.push("Orientation changed"); }
    return res;
  }

  /* Verify a cleaning operation. selection = effective category set that was requested. */
  TL.Verify = {
    S,
    async afterClean(origBytes, outBytes, fmt, inR, effective) {
      const outR = await TL.Reader.read(outBytes, fmt);
      const rows = [], outKeys = {};
      for (const f of outR.fields) outKeys[f.id] = f;
      const readFail = outR.errors.length > 0;
      for (const f of inR.fields) {
        let status, note = "";
        const still = outKeys[f.id];
        if (f.cat === "orientation") { status = still ? S.KEPT : S.FAIL; note = "Always preserved so the image displays upright."; }
        else if (readFail) { status = S.FAIL; note = "Output could not be re-read."; }
        else if (effective.has(f.cat)) {
          if (f.removable === false) { status = S.UNSUP; note = "This field cannot be removed in this format."; }
          else status = still ? S.FAIL : S.REMOVED;
        } else if (f.removable === false) { status = S.KEPT; note = "Technical field required by the format."; }
        else status = still ? S.KEPT : S.FAIL;
        if (f.cat !== "orientation" && !effective.has(f.cat) && !still && !readFail) note = "Unexpectedly missing from output.";
        rows.push({ id: f.id, name: f.name, source: f.source, group: f.group, cat: f.cat, risk: f.risk, status, note });
      }
      const present = new Set(inR.fields.map((f) => f.cat));
      const catRows = [...effective].filter((c) => !present.has(c) && TL.CAT[c]).map((c) => ({ cat: c, label: TL.CAT[c].label, status: S.ABSENT }));
      const counts = { removed: 0, kept: 0, failed: 0, unsupported: 0, absentCats: catRows.length };
      rows.forEach((r) => { if (r.status === S.REMOVED) counts.removed++; else if (r.status === S.KEPT) counts.kept++; else if (r.status === S.FAIL) counts.failed++; else if (r.status === S.UNSUP) counts.unsupported++; });
      const pixel = await pixelCheck(origBytes, outBytes, fmt, inR, outR);
      const c2paAfter = outR.c2pa.present, c2paBefore = inR.c2pa.present;
      const verdict = readFail ? "failed" : counts.failed > 0 || !pixel.identical ? "failed" : counts.removed === 0 ? "nothing" : "verified";
      return { rows, catRows, counts, pixel, outR, c2pa: { before: c2paBefore, after: c2paAfter }, verdict };
    },
    async afterEdit(outBytes, fmt, edits) {
      const outR = await TL.Reader.read(outBytes, fmt), rows = [];
      for (const e of edits) {
        let ok = false, found;
        if (fmt === "jpeg") found = outR.fields.find((f) => f.source === "EXIF" && f.ifd === e.ifd && f.tagId === e.tag);
        else found = outR.fields.find((f) => f.source === "PNG" && f.chunk === (e.chunk || "tEXt") && f.kw === e.keyword);
        if (e.op === "delete") ok = !found; else ok = !!found && (fmt === "jpeg" && e.tag === 0x112 ? String(found.value) === String(e.value) : found.value === String(e.value));
        rows.push({ label: e.label || e.keyword || "tag", op: e.op, status: ok ? "Verified" : "Failed" });
      }
      return { rows, outR, ok: rows.every((r) => r.status === "Verified") && !outR.errors.length };
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
