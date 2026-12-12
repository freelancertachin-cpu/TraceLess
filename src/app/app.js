/* TraceLess — UI controller: queue, scanning, operations. Panels are in panels.js. All dynamic text goes through TL.esc. */
(function () {
  "use strict";
  const TL = window.TL, $ = (id) => document.getElementById(id), esc = TL.esc;
  const A = (TL.App = { items: [], sel: null, tab: "overview", nextId: 1, cancelAll: false, running: 0 });
  const MAX_FILES = 100;
  const EXT = { jpeg: ".jpg", png: ".png", webp: ".webp", gif: ".gif", avif: ".avif" };

  A.announce = (m) => { $("live").textContent = ""; setTimeout(() => ($("live").textContent = m), 30); };
  A.setProgress = (text, pct) => { $("progressText").textContent = text; $("progressValue").textContent = Math.round(pct) + "%"; $("progressFill").style.width = pct + "%"; $("progressTrack").setAttribute("aria-valuenow", String(Math.round(pct))); };
  A.showError = (m) => { const e = $("globalError"); e.hidden = !m; e.textContent = m || ""; };
  A.byId = (id) => A.items.find((i) => i.id === id);
  A.current = () => A.byId(A.sel);
  const stemOf = (n) => TL.stem(n);
  const Cancel = function () { this.cancelled = true; };
  A.checkCancel = (it) => { if (it.cancel || A.cancelAll) throw new Cancel(); };

  /* ---------- adding & scanning ---------- */
  A.addFiles = async function (fileList) {
    const files = Array.from(fileList || []); if (!files.length) return;
    A.showError("");
    const room = MAX_FILES - A.items.length; if (files.length > room) A.showError("The queue holds up to " + MAX_FILES + " files; " + (files.length - Math.max(room, 0)) + " file(s) were not added.");
    const B = TL.Limits.budget(); let total = A.items.reduce((s, i) => s + (i.bytes ? i.bytes.length : 0), 0);
    const added = [];
    for (const f of files.slice(0, Math.max(room, 0))) {
      const it = { id: A.nextId++, file: f, name: f.name, size: f.size, mime: f.type, status: "queued", warnings: [], ops: [], outputs: [], urls: [], pending: [], cfg: { mode: "comprehensive", sel: new Set(TL.COMPREHENSIVE), confirmC2pa: false, gifMode: "preserve", staticFmt: "png", gifFrame: 1 }, conv: { target: "webp", quality: 92, bg: "#ffffff", frame: 1 }, includeValues: false };
      if (total + f.size > B.fileBytes * 3) { it.status = "failed"; it.error = "Not loaded: adding this file would exceed the memory budget for this session (" + TL.fmtBytes(B.fileBytes * 3) + " of queued files). Remove some files first."; }
      else total += f.size;
      A.items.push(it); added.push(it);
    }
    renderQueue(); if (A.sel === null && added.length) A.select(added[0].id, true);
    let n = 0;
    for (const it of added) { if (it.status === "queued") { A.setProgress("Scanning " + (n + 1) + " of " + added.length + ": " + it.name, (n / added.length) * 100); await scan(it); } n++; }
    A.setProgress("Ready — " + added.filter((i) => i.status === "ready").length + " of " + added.length + " scanned", 100);
    A.announce("Scan finished.");
  };

  async function scan(it) {
    it.status = "scanning"; renderQueue();
    try {
      const buf = await it.file.arrayBuffer(); it.bytes = new Uint8Array(buf);
      const d = TL.detectFormat(it.bytes, it.name, it.mime); it.fmt = d.id; it.warnings = d.warnings.slice();
      if (!it.fmt) { it.status = "failed"; it.error = it.bytes.length === 0 ? "This file is empty (0 bytes)." : "This file's signature does not match any supported or recognized image format." + (d.note ? " " + d.note : ""); it.bytes = null; return finish(it); }
      it.info = TL.headerInfo(it.bytes, it.fmt); it.limits = TL.Limits.assess(it.size, it.info);
      if (!it.limits.ok) { it.status = "failed"; it.error = it.limits.messages.join(" "); it.bytes = null; return finish(it); }
      await TL.tick();
      it.reader = await TL.Reader.read(it.bytes, it.fmt); it.info = Object.assign({}, it.info, it.reader.info); it.prov = TL.Provenance.inspect(it.reader);
      it.hashIn = await TL.sha256(it.bytes);
      if (["jpeg", "png", "gif", "webp", "bmp", "avif"].includes(it.fmt) && it.limits.canDecode) { it.previewUrl = URL.createObjectURL(it.file); it.urls.push(it.previewUrl); }
      it.status = "ready";
      TL.History.add({ name: it.name, format: TL.FORMATS[it.fmt].label, op: "scan", status: it.reader.errors.length ? "incomplete" : "complete", counts: { fields: it.reader.fields.length, high: it.reader.summary.High }, hashes: { input: it.hashIn }, summary: it.prov.category }).then(A.renderHistory);
    } catch (e) { it.status = "failed"; it.error = "Could not read this file: " + (e && e.message ? e.message : e); }
    finish(it);
  }
  function finish(it) { renderQueue(); if (A.sel === it.id) A.renderWork(); }

  A.retry = async (id) => { const it = A.byId(id); if (!it) return; it.error = ""; it.status = "queued"; await scan(it); };
  A.remove = (id) => {
    const it = A.byId(id); if (!it) return; it.cancel = true; it.urls.forEach((u) => URL.revokeObjectURL(u));
    A.items = A.items.filter((i) => i.id !== id); if (A.sel === id) A.sel = A.items.length ? A.items[0].id : null; renderQueue(); A.renderWork();
  };
  A.select = (id, quiet) => { A.sel = id; if (!quiet) A.tab = A.tab || "overview"; renderQueue(); A.renderWork(); };

  /* ---------- outputs ---------- */
  A.addOutput = function (it, o) {
    const blob = new Blob([o.bytes], { type: o.mime }); o.url = URL.createObjectURL(blob); o.blob = blob; it.urls.push(o.url); o.id = it.outputs.length + 1; it.outputs.push(o); return o;
  };
  const opName = { clean: "-privacy-copy", edit: "-edited", convert: "-converted", static: "-static" };
  A.outName = (it, kind, fmt) => stemOf(it.name) + (opName[kind] || "-out") + (EXT[fmt] || ".bin");

  function recordOp(it, rec) {
    it.ops.push(rec);
    return TL.History.add({ name: it.name, format: TL.FORMATS[it.fmt].label, op: rec.type, status: rec.verdict, counts: rec.counts || {}, hashes: { input: it.hashIn, output: rec.hash }, summary: rec.summary }).then(A.renderHistory);
  }

  /* ---------- operations ---------- */
  A.runClean = async function (it, sel, opts = {}) {
    if (!TL.Clean.canClean(it.fmt)) throw new Error("Metadata removal is not implemented for " + TL.FORMATS[it.fmt].label + ".");
    const t0 = performance.now(); it.status = "processing"; it.cancel = false; renderQueue();
    try {
      A.checkCancel(it);
      const r = TL.Clean.run(it.bytes, it.fmt, sel, opts); await TL.tick(); A.checkCancel(it);
      const rec = { type: "clean", time: new Date().toISOString(), outName: A.outName(it, "clean", it.fmt), warnings: [] };
      if (!r.changed) { Object.assign(rec, { verdict: "No matching metadata found — nothing was removed", size: 0, rows: [], summary: "No output was created because nothing matched the selected categories.", ms: performance.now() - t0, counts: { removed: 0 } }); it.lastClean = { rec, verdict: "nothing", v: null, effective: r.effective }; await recordOp(it, rec); it.status = "ready"; return it.lastClean; }
      const v = await TL.Verify.afterClean(it.bytes, r.bytes, it.fmt, it.reader, r.effective); await TL.tick(); A.checkCancel(it);
      const hash = await TL.sha256(r.bytes);
      let out = null;
      if (v.verdict === "verified") out = A.addOutput(it, { type: "clean", name: rec.outName, bytes: r.bytes, mime: TL.FORMATS[it.fmt].mime, hash, fmt: it.fmt });
      if (v.c2pa.before && !v.c2pa.after) rec.warnings.push("Content Credentials (C2PA) were removed at your request.");
      if (v.c2pa.before && v.c2pa.after) rec.warnings.push("Content Credentials were kept. After other metadata changes their signature may no longer match the file; this tool does not validate it.");
      const sum = v.counts.removed + " field(s) removed and verified, " + v.counts.kept + " preserved, " + v.counts.failed + " failed, " + v.counts.unsupported + " unsupported.";
      Object.assign(rec, { verdict: v.verdict === "verified" ? "Metadata removed and verified" : v.verdict === "nothing" ? "Nothing removed" : "Verification failed — no file offered", size: r.bytes.length, hash: out ? hash : null, rows: v.rows.map((x) => ({ name: x.name, source: x.source, status: x.status })).concat(v.catRows.map((x) => ({ name: x.label, source: "", status: x.status }))), pixel: v.pixel, summary: sum, ms: performance.now() - t0, counts: v.counts });
      it.lastClean = { rec, verdict: v.verdict, v, out, effective: r.effective, sideEffects: [...r.effective].filter((c) => !sel.has(c)) };
      await recordOp(it, rec); it.status = "ready"; return it.lastClean;
    } catch (e) { it.status = e instanceof Cancel ? "cancelled" : "failed"; it.error = e instanceof Cancel ? "Cancelled." : e.message; renderQueue(); throw e; }
  };

  A.runEdit = async function (it) {
    const t0 = performance.now(), edits = it.pending.slice();
    for (const e of edits) { const err = TL.Edit.validate(e, it.fmt); if (err) throw new Error((e.label || e.keyword || "Edit") + ": " + err); }
    const r = TL.Edit.apply(it.bytes, it.fmt, edits); await TL.tick();
    const v = await TL.Verify.afterEdit(r.bytes, it.fmt, edits), hash = await TL.sha256(r.bytes);
    const rec = { type: "edit", time: new Date().toISOString(), outName: A.outName(it, "edit", it.fmt), size: r.bytes.length, hash: v.ok ? hash : null, rows: v.rows.map((x) => ({ name: x.label, source: "", status: x.status })), verdict: v.ok ? "Edits applied and verified" : "Verification failed — no file offered", summary: edits.length + " edit(s).", warnings: r.sideEffects.slice(), ms: performance.now() - t0, counts: { edits: edits.length } };
    let out = null; if (v.ok) out = A.addOutput(it, { type: "edit", name: rec.outName, bytes: r.bytes, mime: TL.FORMATS[it.fmt].mime, hash, fmt: it.fmt });
    it.lastEdit = { rec, v, out, sideEffects: r.sideEffects }; if (v.ok) it.pending = [];
    await recordOp(it, rec); return it.lastEdit;
  };

  A.runConvert = async function (it, kind) {
    const t0 = performance.now(), c = kind === "static" ? { target: it.cfg.staticFmt, quality: 92, bg: "#ffffff", frame: it.cfg.gifFrame - 1 } : { target: it.conv.target, quality: it.conv.quality / 100, bg: it.conv.bg, frame: it.conv.frame - 1 };
    if (kind !== "static") c.quality = it.conv.quality / 100;
    const r = await TL.Convert.run(it.bytes, it.fmt, c); const hash = await TL.sha256(r.bytes);
    const v = r.verification, good = v.decoded && v.dimensionsMatch && v.formatSignature === c.target;
    const rec = { type: kind === "static" ? "static image" : "convert", time: new Date().toISOString(), outName: A.outName(it, kind, c.target), size: r.bytes.length, hash: good ? hash : null, rows: [], verdict: good ? "Converted and verified (decoded, dimensions and format signature checked)" : "Verification failed — no file offered", summary: (kind === "static" ? "Static image from frame " + (c.frame + 1) + " of " + (it.info.frames || 1) + ". " : "") + TL.FORMATS[it.fmt].label + " → " + c.target.toUpperCase() + ", " + r.w + "×" + r.h + ", " + TL.fmtBytes(r.bytes.length), warnings: r.notes, ms: performance.now() - t0, counts: {} };
    let out = null; if (good) out = A.addOutput(it, { type: "convert", name: rec.outName, bytes: r.bytes, mime: r.mime, hash, fmt: c.target, w: r.w, h: r.h });
    it.lastConv = { rec, r, out, good }; await recordOp(it, rec); return it.lastConv;
  };

  /* ---------- batch ---------- */
  A.cleanAll = async function () {
    const list = A.items.filter((i) => i.status === "ready"); if (!list.length) return;
    A.cancelAll = false; $("cancelAllBtn").hidden = false; const res = { ok: 0, nothing: 0, failed: 0, skipped: 0, cancelled: 0 };
    for (let n = 0; n < list.length; n++) {
      const it = list[n]; A.setProgress("Cleaning " + (n + 1) + " of " + list.length + ": " + it.name, (n / list.length) * 100); await TL.tick();
      if (A.cancelAll) { res.cancelled += list.length - n; break; }
      if (!TL.Clean.canClean(it.fmt)) { res.skipped++; it.batch = "Skipped — " + TL.FORMATS[it.fmt].label + " cleaning is not implemented"; continue; }
      try { const r = await A.runClean(it, new Set(TL.COMPREHENSIVE)); if (r.verdict === "verified") { res.ok++; it.batch = "Cleaned and verified"; } else if (r.verdict === "nothing") { res.nothing++; it.batch = "Nothing to remove"; } else { res.failed++; it.batch = "Verification failed"; } }
      catch (e) { if (e instanceof Cancel) { res.cancelled++; it.batch = "Cancelled"; it.status = "ready"; } else { res.failed++; it.batch = "Failed: " + e.message; it.status = "ready"; } }
      renderQueue();
    }
    A.cancelAll = false; $("cancelAllBtn").hidden = true;
    const s = $("batchSummary"); const bad = res.failed || res.cancelled;
    s.innerHTML = '<div class="note ' + (bad ? "bad" : res.ok ? "ok" : "info") + '">Batch finished: ' + res.ok + " cleaned and verified, " + res.nothing + " had nothing to remove, " + res.skipped + " skipped (unsupported), " + res.failed + " failed" + (res.cancelled ? ", " + res.cancelled + " cancelled" : "") + ".</div>";
    A.setProgress("Batch finished", 100); A.announce("Batch finished."); A.renderWork();
  };
  A.zipAll = async function () {
    const files = [], used = new Set();
    for (const it of A.items) {
      for (const o of it.outputs) files.push({ name: "images/" + TL.uniqueName(o.name, used), data: o.bytes });
      if (it.ops.length) { const rep = TL.Report.build({ name: it.name, size: it.size, fmt: it.fmt, mime: it.mime, warnings: it.warnings, reader: it.reader, prov: it.prov, hashIn: it.hashIn, ops: it.ops }, { includeValues: false }); files.push({ name: "reports/" + TL.uniqueName(stemOf(it.name) + "-report.json", used), data: new TextEncoder().encode(JSON.stringify(rep, null, 2)) }); }
    }
    if (!files.length) { A.showError("There are no outputs to download yet. Clean, edit or convert an image first."); return; }
    A.showError(""); const zip = TL.Zip.create(files); A.download(new Blob([zip], { type: "application/zip" }), "TraceLess-output.zip");
  };
  A.download = (blob, name) => { const u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = TL.safeName(name); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };

  /* ---------- queue rendering ---------- */
  const STAT = { queued: ["Waiting", ""], scanning: ["Scanning…", "warn"], ready: ["Ready", "ok"], processing: ["Working…", "warn"], failed: ["Failed", "bad"], cancelled: ["Cancelled", "bad"] };
  function renderQueue() {
    $("queueTools").hidden = !A.items.length; $("queueCount").textContent = "(" + A.items.length + ")";
    $("queue").innerHTML = A.items.map((it) => {
      const st = STAT[it.status] || ["", ""], sub = [it.fmt ? TL.FORMATS[it.fmt].label : "unrecognized", TL.fmtBytes(it.size), it.info && it.info.w ? it.info.w + "×" + it.info.h : ""].filter(Boolean).join(" · ");
      const thumb = it.previewUrl ? '<img alt="" src="' + esc(it.previewUrl) + '" data-hide-on-error="1">' : esc(it.fmt ? it.fmt.toUpperCase().slice(0, 4) : "?");
      const risk = it.reader ? ' <span class="badge ' + it.reader.summary.level + '">' + it.reader.summary.level + " risk</span>" : "";
      return '<li class="q-item" data-id="' + it.id + '"' + (A.sel === it.id ? ' aria-current="true"' : "") + '><div class="q-thumb">' + thumb + '</div><div><p class="q-name">' + esc(it.name) + '</p><p class="q-sub">' + esc(sub) + '</p><p class="q-sub"><span class="badge ' + st[1] + '">' + st[0] + "</span>" + risk + (it.batch ? " " + esc(it.batch) : "") + (it.error ? ' <span class="badge bad">' + esc(it.error) + "</span>" : "") + '</p></div><div class="q-actions"><button class="button button-quiet" data-act="select" data-id="' + it.id + '" type="button">Open</button>' + (it.status === "failed" || it.status === "cancelled" ? '<button class="button button-quiet" data-act="retry" data-id="' + it.id + '" type="button">Retry</button>' : "") + (it.status === "processing" || it.status === "scanning" ? '<button class="button button-quiet" data-act="cancel" data-id="' + it.id + '" type="button">Cancel</button>' : "") + '<button class="button button-quiet" data-act="remove" data-id="' + it.id + '" type="button" aria-label="Remove ' + esc(it.name) + '">Remove</button></div></li>';
    }).join("");
    $("queue").querySelectorAll("img[data-hide-on-error]").forEach((im) => im.addEventListener("error", () => im.remove(), { once: true }));
  }
  A.renderQueue = renderQueue;

  /* ---------- global events ---------- */
  function init() {
    const dz = $("dropZone"), fi = $("fileInput");
    $("chooseButton").addEventListener("click", (e) => { e.stopPropagation(); fi.click(); });
    dz.addEventListener("click", () => fi.click());
    dz.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fi.click(); } });
    fi.addEventListener("change", () => { A.addFiles(fi.files); fi.value = ""; });
    ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("is-over"); }));
    ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("is-over"); }));
    dz.addEventListener("drop", (e) => A.addFiles(e.dataTransfer.files));
    ["dragover", "drop"].forEach((ev) => window.addEventListener(ev, (e) => e.preventDefault()));
    $("queue").addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]"), li = e.target.closest(".q-item"); if (!li) return; const id = +li.dataset.id;
      if (!b) return A.select(id);
      const act = b.dataset.act; if (act === "select") A.select(id); else if (act === "remove") A.remove(id); else if (act === "retry") A.retry(id); else if (act === "cancel") { const it = A.byId(id); if (it) { it.cancel = true; A.announce("Cancelling " + it.name); } }
    });
    $("cleanAllBtn").addEventListener("click", () => A.cleanAll());
    $("cancelAllBtn").addEventListener("click", () => { A.cancelAll = true; A.announce("Cancelling the batch after the current step."); });
    $("zipBtn").addEventListener("click", () => A.zipAll());
    $("clearBtn").addEventListener("click", () => { A.items.slice().forEach((i) => A.remove(i.id)); $("batchSummary").innerHTML = ""; A.setProgress("Ready", 0); });
    const tb = $("themeBtn"), modes = ["system", "light", "dark"], lab = { system: "System", light: "Light", dark: "Dark" };
    const apply = (m) => { if (m === "system") document.documentElement.removeAttribute("data-theme"); else document.documentElement.setAttribute("data-theme", m); tb.textContent = "Theme: " + lab[m]; TL.Prefs.set("tl.theme", m); };
    let cur = TL.Prefs.get("tl.theme", "system"); if (!modes.includes(cur)) cur = "system"; apply(cur);
    tb.addEventListener("click", () => { cur = modes[(modes.indexOf(cur) + 1) % 3]; apply(cur); });
    A.initHistory(); A.initCapTable(); A.renderWork();
  }
  document.addEventListener("DOMContentLoaded", init);
  if (document.readyState !== "loading") init();
})();
