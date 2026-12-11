/* TraceLess — workspace panels (Overview, Metadata, Clean, Edit, Convert, Compare, Report), history and capability table. */
(function () {
  "use strict";
  const TL = window.TL, A = TL.App, $ = (id) => document.getElementById(id), esc = TL.esc;
  const TABS = [["overview", "Overview"], ["metadata", "Metadata"], ["clean", "Clean"], ["edit", "Edit"], ["convert", "Convert"], ["compare", "Compare"], ["report", "Report"]];
  const badge = (t, c) => '<span class="badge ' + (c || "") + '">' + esc(t) + "</span>";
  const ICON = { "Removed and verified": "✓", Preserved: "•", "Not present": "–", Unsupported: "!", Failed: "✕", Verified: "✓" };
  const dl = (o) => '<a class="button button-primary download" href="' + esc(o.url) + '" download="' + esc(TL.safeName(o.name)) + '">Download ' + esc(o.name) + "</a>";
  const verdict = (cls, title, body) => '<div class="verdict ' + cls + '" role="status"><span aria-hidden="true">' + (cls === "ok" ? "✓" : cls === "warn" ? "!" : "✕") + "</span><div><strong>" + esc(title) + "</strong>" + body + "</div></div>";
  A.encoders = null;

  A.renderWork = function () {
    const it = A.current(), w = $("work");
    if (!it) { w.hidden = true; return; }
    w.hidden = false;
    const f = it.fmt ? TL.FORMATS[it.fmt] : null;
    $("workHead").innerHTML = '<div class="selected"><div class="thumb">' + (it.previewUrl ? '<img alt="Preview of ' + esc(it.name) + '" src="' + esc(it.previewUrl) + '">' : "") + '</div><div><p class="file-name">' + esc(it.name) + '</p><p class="file-meta">' + esc([f ? f.label : "Unrecognized", TL.fmtBytes(it.size), it.info && it.info.w ? it.info.w + "×" + it.info.h + " px" : ""].filter(Boolean).join(" · ")) + "</p></div></div>";
    const usable = it.status !== "failed" && it.fmt && it.reader;
    const tabs = usable ? TABS : TABS.slice(0, 1);
    if (!tabs.some((t) => t[0] === A.tab)) A.tab = "overview";
    $("tabs").innerHTML = tabs.map(([id, l]) => '<button class="tab" role="tab" id="tab-' + id + '" data-tab="' + id + '" aria-selected="' + (A.tab === id) + '" aria-controls="panel" tabindex="' + (A.tab === id ? 0 : -1) + '" type="button">' + l + "</button>").join("");
    $("panel").setAttribute("aria-labelledby", "tab-" + A.tab);
    const fn = { overview, metadata, clean, edit, convert, compare, report }[A.tab];
    $("panel").innerHTML = usable || A.tab === "overview" ? fn(it) : "";
    if (A.tab === "compare") compareAsync(it);
    if (A.tab === "convert" && !A.encoders) TL.Convert.support().then((s) => { A.encoders = s; if (A.tab === "convert" && A.current() === it) A.renderWork(); });
  };

  /* ---------- Overview ---------- */
  function overview(it) {
    if (it.status === "failed" || !it.reader) return '<div class="note bad">' + esc(it.error || (it.status === "scanning" ? "Scanning…" : "This file could not be processed.")) + "</div>" + (it.status === "scanning" ? "" : '<p class="muted">Nothing was uploaded and your original file is unchanged.</p>');
    const r = it.reader, p = it.prov, i = it.info, s = r.summary, f = TL.FORMATS[it.fmt];
    let h = "";
    it.warnings.concat(it.limits ? it.limits.messages : []).forEach((w) => (h += '<div class="note">' + esc(w) + "</div>"));
    r.errors.forEach((e) => (h += '<div class="note bad">Inspection incomplete: ' + esc(e) + "</div>"));
    h += '<h3>File</h3><dl class="facts"><dt>Detected format</dt><dd>' + esc(f.label) + ' <span class="muted">(by file signature)</span></dd><dt>Browser MIME</dt><dd>' + esc(it.mime || "not reported") + "</dd><dt>Dimensions</dt><dd>" + (i.w ? i.w + " × " + i.h + " px" : "unknown") + "</dd><dt>Frames</dt><dd>" + (i.frames || 1) + (i.animated ? " (animated)" : "") + "</dd><dt>Size</dt><dd>" + TL.fmtBytes(it.size) + " (" + it.size + " bytes)</dd><dt>SHA-256</dt><dd class=\"mono\">" + esc(it.hashIn || "…") + "</dd>" + (i.orientation ? "<dt>Orientation</dt><dd>" + i.orientation + "</dd>" : "") + (i.icc ? "<dt>ICC profile</dt><dd>" + esc(i.icc) + "</dd>" : "") + "</dl>";
    h += '<h3>What TraceLess can do with this format</h3><dl class="facts">' + Object.keys(TL.CAP_LABELS).map((k) => "<dt>" + TL.CAP_LABELS[k] + "</dt><dd>" + esc(f.caps[k]) + "</dd>").join("") + "</dl>";
    h += '<div class="box"><div class="row between"><h2>Privacy scan</h2>' + (r.unsupported ? badge("Not available for this format", "warn") : badge("Highest risk: " + s.level, s.level)) + "</div>";
    if (r.unsupported) h += '<p class="muted">Metadata reading is not implemented for ' + esc(f.label) + ", so no privacy conclusion can be drawn.</p>";
    else { h += '<p class="muted">' + s.High + " high · " + s.Medium + " medium · " + s.Low + " low-risk fields found in the inspected structures.</p>"; const cats = Object.entries(s.byCat); h += cats.length ? '<div class="chips">' + cats.map(([c, n]) => '<span class="chip">' + esc(TL.CAT[c] ? TL.CAT[c].label : c) + " · " + n + "</span>").join("") + "</div>" : '<p class="muted">No metadata fields were found.</p>'; h += '<p class="muted mt"><strong>Risk levels:</strong> High = precise location or a direct personal identifier. Medium = device, author or capture details that may identify a person or routine. Low = technical or descriptive details.</p>'; }
    h += '<p class="muted">Inspected: ' + esc(r.inspected.join(", ") || "none") + ". <strong>Not inspected:</strong> " + esc(Array.from(new Set(r.notInspected)).join(", ") || "n/a") + ".</p></div>";
    h += '<div class="box ai-box"><div class="row between"><h2>AI source &amp; provenance</h2>' + badge(p.category, p.tone === "ai" ? "warn" : p.tone === "unsupported" || p.tone === "unavailable" ? "bad" : "") + "</div>";
    if (p.evidence.length) h += '<ul>' + p.evidence.map((e) => "<li><strong>" + esc(e.kind) + ":</strong> " + esc(e.text) + "</li>").join("") + "</ul>";
    if (p.software.length) h += '<p class="muted">Software named in metadata: ' + esc(p.software.join(", ")) + "</p>";
    h += '<p class="muted">Confidence: not calibrated — TraceLess reports evidence, not probabilities.</p>' + p.limits.map((l) => '<div class="note info">' + esc(l) + "</div>").join("") + "</div>";
    return h;
  }

  /* ---------- Metadata ---------- */
  function metaRows(it, q) {
    q = (q || "").toLowerCase().trim();
    const list = it.reader.fields.filter((f) => !q || (f.name + " " + f.value + " " + f.source + " " + f.group + " " + f.cat).toLowerCase().includes(q));
    if (!list.length) return '<p class="muted mt">' + (it.reader.fields.length ? "No fields match your search." : it.reader.unsupported ? "Metadata reading is not implemented for this format." : "No metadata fields were found in the inspected structures.") + "</p>";
    const groups = {}; list.forEach((f) => (groups[f.group] = groups[f.group] || []).push(f));
    return Object.entries(groups).map(([g, fs]) => '<details open><summary>' + esc(g) + " (" + fs.length + ')</summary><div class="table-wrap"><table><thead><tr><th>Name</th><th>Value</th><th>Category</th><th>Risk</th><th>Actions</th></tr></thead><tbody>' + fs.map((f) => "<tr><td>" + esc(f.name) + '<div class="muted">' + esc(f.source) + (f.typeName ? " · " + esc(f.typeName) : "") + '</div></td><td class="val">' + esc(f.value) + "</td><td>" + esc(TL.CAT[f.cat] ? TL.CAT[f.cat].label : f.cat) + '<div class="muted">' + esc(f.why) + "</div></td><td>" + badge(f.risk, f.risk) + "</td><td>" + (f.removable ? "Removable" : "Kept / read-only") + (f.editable ? "<br>Editable" : "") + "</td></tr>").join("") + "</tbody></table></div></details>").join("");
  }
  function metadata(it) {
    return '<div class="row"><input id="metaQ" type="search" placeholder="Search names and values" aria-label="Search metadata" value="' + esc(it.q || "") + '"><span class="muted">' + it.reader.fields.length + ' field(s). Values are shown as plain text.</span></div><div id="metaBody">' + metaRows(it, it.q) + "</div>";
  }

  /* ---------- Clean ---------- */
  function clean(it) {
    if (!TL.Clean.canClean(it.fmt)) return '<div class="note bad">Metadata removal is not implemented for ' + esc(TL.FORMATS[it.fmt].label) + ". TraceLess can inspect it" + (it.reader.unsupported ? " only by signature" : " read-only") + ", and you can convert it to a supported format in the Convert tab (conversion drops metadata, but check the result).</div>";
    const c = it.cfg, comp = c.mode === "comprehensive", byCat = it.reader.summary.byCat, eff = TL.Clean.expand(c.sel);
    let h = '<div class="seg" role="radiogroup" aria-label="Cleaning mode"><label><input type="radio" name="mode" value="selective"' + (!comp ? " checked" : "") + "> Selective</label><label><input type=\"radio\" name=\"mode\" value=\"comprehensive\"" + (comp ? " checked" : "") + "> Comprehensive</label></div>";
    h += '<p class="muted">' + (comp ? "Comprehensive removes every supported category below. ICC color profile and C2PA Content Credentials are kept unless you opt in." : "Selective removes only the categories you tick.") + "</p><div>";
    h += TL.CATEGORIES.map((k) => { const n = byCat[k.id] || 0, locked = comp && k.id !== "icc" && k.id !== "c2pa"; return '<div class="cat"><input type="checkbox" id="cat-' + k.id + '" data-cat="' + k.id + '"' + (c.sel.has(k.id) || (locked && true) ? " checked" : "") + (locked ? " disabled" : "") + '><div><label for="cat-' + k.id + '">' + esc(k.label) + '</label><p>' + esc(k.help) + "</p></div><div>" + (n ? badge(n + " found", "warn") : badge("not present")) + "</div></div>"; }).join("") + "</div>";
    const auto = [...eff].filter((x) => !c.sel.has(x) && !(comp && TL.COMPREHENSIVE.includes(x)));
    if (auto.length) h += '<div class="note info">EXIF is rewritten as a whole, so these are also removed automatically: ' + esc(auto.map((x) => TL.CAT[x].label).join(", ")) + ". EXIF orientation is always kept.</div>";
    if (c.sel.has("c2pa") && it.reader.c2pa.present) h += '<div class="note bad"><label class="row"><input type="checkbox" id="c2paConfirm"' + (c.confirmC2pa ? " checked" : "") + "> I understand this deletes Content Credentials (provenance data) from the copy.</label></div>";
    else if (it.reader.c2pa.present) h += '<div class="note info">Content Credentials were found and will be kept. If you change the file, their signature may no longer match; TraceLess does not validate it.</div>';
    if (it.fmt === "gif" && it.info.animated) h += '<h3>Animated GIF</h3><div class="seg" role="radiogroup" aria-label="GIF mode"><label><input type="radio" name="gifmode" value="preserve"' + (c.gifMode === "preserve" ? " checked" : "") + '> Preserve animation</label><label><input type="radio" name="gifmode" value="static"' + (c.gifMode === "static" ? " checked" : "") + "> Create static image</label></div>" + (c.gifMode === "static" ? '<div class="row mt"><label>Frame <input id="gifFrame" type="number" min="1" max="' + it.info.frames + '" value="' + c.gifFrame + '"></label><label>Format <select id="staticFmt">' + ["png", "jpeg", "webp"].map((x) => '<option value="' + x + '"' + (c.staticFmt === x ? " selected" : "") + ">" + x.toUpperCase() + "</option>").join("") + "</select></label></div><p class=\"muted\">" + (TL.Convert.frameDecoderAvailable() ? "Any frame can be chosen (this browser provides ImageDecoder)." : "This browser cannot pick a frame; frame 1 is used.") + " The static image contains no metadata and the animation is not preserved.</p>" : '<p class="muted">Frames, timing and loop count are kept exactly; this is checked after cleaning.</p>');
    h += '<div class="row mt"><button id="runClean" class="button button-danger" type="button">' + (it.fmt === "gif" && c.gifMode === "static" && it.info.animated ? "Create static image" : "Create cleaned copy") + '</button></div><div id="cleanOut" aria-live="polite">' + cleanResult(it) + "</div>";
    return h;
  }
  function cleanResult(it) {
    if (it.fmt === "gif" && it.info.animated && it.cfg.gifMode === "static") return staticResult(it);
    const L = it.lastClean; if (!L) return "";
    const r = L.rec;
    if (L.verdict === "nothing") return verdict("warn", "Nothing to remove", "<p>No fields matched the selected categories, so no output file was created. Your image already has none of the selected metadata in the structures TraceLess inspects.</p>");
    const v = L.v, ok = L.verdict === "verified";
    let h = verdict(ok ? "ok" : "bad", ok ? "Metadata removed and verified" : "Verification failed", "<p>" + esc(r.summary) + (ok ? " The output was re-read to confirm." : " No file is offered because the output could not be confirmed.") + "</p>");
    if (L.sideEffects && L.sideEffects.length) h += '<div class="note info">Also removed because EXIF was rewritten: ' + esc(L.sideEffects.map((x) => TL.CAT[x].label).join(", ")) + ".</div>";
    r.warnings.forEach((w) => (h += '<div class="note">' + esc(w) + "</div>"));
    h += '<p class="muted mt">Image data: ' + (v.pixel.identical ? "<strong>unchanged</strong>" : "<strong>DIFFERENT</strong>") + " — " + esc(v.pixel.method) + ".</p>";
    if (v.pixel.frames) h += '<p class="muted">Animation check: frames ' + v.pixel.frames.before + " → " + v.pixel.frames.after + ", timing " + (v.pixel.timing.ok ? "identical" : "CHANGED") + ", loop count " + (v.pixel.loop.ok ? "identical" : "CHANGED") + ".</p>";
    if (L.out) h += '<p class="muted">Original SHA-256: <span class="mono">' + esc(it.hashIn) + '</span><br>Output SHA-256: <span class="mono">' + esc(L.out.hash) + "</span><br>Output size: " + TL.fmtBytes(L.out.bytes.length) + " (original " + TL.fmtBytes(it.size) + ").</p><div class=\"mt\">" + dl(L.out) + "</div>";
    h += "<details><summary>Per-field results (" + (v.rows.length + v.catRows.length) + ")</summary>" + statusTable(v.rows, v.catRows) + "</details>";
    return h;
  }
  function statusTable(rows, catRows) {
    return '<div class="table-wrap"><table><thead><tr><th>Field</th><th>Source</th><th>Risk</th><th>Result</th></tr></thead><tbody>' + rows.map((x) => "<tr><td>" + esc(x.name) + "</td><td>" + esc(x.source) + "</td><td>" + badge(x.risk || "", x.risk || "") + "</td><td>" + (ICON[x.status] || "") + " " + esc(x.status) + (x.note ? '<div class="muted">' + esc(x.note) + "</div>" : "") + "</td></tr>").join("") + (catRows || []).map((x) => "<tr><td>" + esc(x.label) + '</td><td>category</td><td></td><td>– Not present</td></tr>').join("") + "</tbody></table></div>";
  }
  function staticResult(it) {
    const L = it.lastStatic; if (!L) return "";
    return L.good ? verdict("ok", "Static image created and verified", "<p>" + esc(L.rec.summary) + "</p>" + L.r.notes.map((n) => "<p>" + esc(n) + "</p>").join("")) + "<p class=\"muted\">SHA-256: <span class=\"mono\">" + esc(L.out.hash) + '</span></p><div class="mt">' + dl(L.out) + "</div>" : verdict("bad", "Verification failed", "<p>No file is offered.</p>");
  }

  /* ---------- Edit ---------- */
  function edit(it) {
    if (it.fmt !== "jpeg" && it.fmt !== "png") return '<div class="note bad">Metadata editing is not implemented for ' + esc(TL.FORMATS[it.fmt].label) + ". JPEG (EXIF ASCII fields and orientation) and PNG (text chunks) are supported.</div>";
    it.pendMap = it.pendMap || {};
    const jpeg = it.fmt === "jpeg", fs = it.reader.fields.filter((f) => (jpeg ? f.source === "EXIF" && f.cat !== "orientation" || f.name === "Orientation" : f.source === "PNG" && f.chunk));
    let h = jpeg ? '<div class="note info">JPEG editing rewrites the EXIF block. Embedded thumbnail, MakerNote and interoperability data cannot be rewritten safely and are removed when you apply edits. Only ASCII text fields and Orientation can be edited; other fields can be deleted. XMP/IPTC are read-only here — use Clean.</div>' : '<div class="note info">PNG editing works on tEXt chunks (Latin-1 text). zTXt/iTXt chunks can be deleted but not edited.</div>';
    h += '<div class="table-wrap"><table><thead><tr><th>Field</th><th>Value</th><th>Delete</th></tr></thead><tbody>' + (fs.length ? fs.map((f) => { const key = jpeg ? f.ifd + ":" + f.tagId : "t:" + f.chunk + ":" + f.kw, pm = it.pendMap[key], canEdit = f.editable; return "<tr><td>" + esc(f.name) + '</td><td>' + (canEdit ? '<input type="text" data-ekey="' + esc(key) + '" aria-label="Value of ' + esc(f.name) + '" value="' + esc(pm && pm.op !== "delete" ? pm.value : f.value) + '">' : '<span class="val">' + esc(f.value) + '</span><div class="muted">read-only value</div>') + '</td><td><input type="checkbox" data-del="' + esc(key) + '" aria-label="Delete ' + esc(f.name) + '"' + (pm && pm.op === "delete" ? " checked" : "") + "></td></tr>"; }).join("") : '<tr><td colspan="3" class="muted">No editable fields found. You can add one below.</td></tr>') + "</tbody></table></div>";
    h += '<h3>Add or overwrite a field</h3><div class="row">' + (jpeg ? '<select id="addTag" aria-label="EXIF field to add">' + TL.EXIF_ADDABLE.map((a, n) => '<option value="' + n + '">' + esc(a.name) + (a.date ? " (YYYY:MM:DD HH:MM:SS)" : "") + "</option>").join("") + "</select>" : '<input id="addKw" type="text" placeholder="Keyword (e.g. Author)" aria-label="PNG text keyword">') + '<input id="addVal" type="text" placeholder="Value" aria-label="New value"><button id="addBtn" class="button button-quiet" type="button">Stage edit</button></div>';
    const pend = Object.values(it.pendMap);
    h += '<h3>Staged edits (' + pend.length + ')</h3>' + (pend.length ? "<ul>" + pend.map((e) => "<li>" + esc(e.op) + " <strong>" + esc(e.label || e.keyword) + "</strong>" + (e.op !== "delete" ? " → " + esc(e.value) : "") + "</li>").join("") + "</ul>" : '<p class="muted">Nothing staged. The original is never changed; edits create a new file.</p>');
    h += '<div class="row mt"><button id="applyEdit" class="button button-danger"' + (pend.length ? "" : " disabled") + ' type="button">Apply edits to a new copy</button><button id="resetEdit" class="button button-quiet" type="button">Reset staged edits</button></div><div id="editErr"></div><div id="editOut" aria-live="polite">' + editResult(it) + "</div>";
    return h;
  }
  function editResult(it) {
    const L = it.lastEdit; if (!L) return "";
    let h = verdict(L.v.ok ? "ok" : "bad", L.rec.verdict, "<p>" + esc(L.rec.summary) + "</p>");
    L.sideEffects.forEach((s) => (h += '<div class="note">' + esc(s) + "</div>"));
    h += '<div class="table-wrap"><table><tbody>' + L.v.rows.map((r) => "<tr><td>" + esc(r.label) + "</td><td>" + esc(r.op) + "</td><td>" + (ICON[r.status] || "") + " " + esc(r.status) + "</td></tr>").join("") + "</tbody></table></div>";
    if (L.out) h += '<p class="muted mt">Output SHA-256: <span class="mono">' + esc(L.out.hash) + '</span></p><div class="mt">' + dl(L.out) + "</div>";
    return h;
  }

  /* ---------- Convert ---------- */
  function convert(it) {
    const f = TL.FORMATS[it.fmt], c = it.conv;
    if (!["jpeg", "png", "webp", "gif", "bmp", "avif", "heic", "tiff"].includes(it.fmt)) return '<div class="note bad">' + esc(f.label) + " cannot be decoded by TraceLess or by browsers, so conversion is unavailable.</div>";
    if (it.limits && !it.limits.canDecode) return '<div class="note bad">' + esc(it.limits.messages.join(" ")) + "</div>";
    if (!A.encoders) return '<p class="muted">Checking which formats this browser can encode…</p>';
    const opts = ["jpeg", "png", "webp", "avif"].filter((k) => A.encoders[k]);
    if (!opts.length) return '<div class="note bad">This browser provides no canvas image encoders.</div>';
    if (!opts.includes(c.target)) c.target = opts[0];
    const alpha = it.info.alpha, lossy = c.target !== "png";
    let h = '<p class="muted">Conversion decodes the image in your browser and re-encodes it. The result contains no EXIF/XMP/ICC metadata.</p><div class="row"><label>Output format <select id="cvTarget">' + opts.map((k) => '<option value="' + k + '"' + (c.target === k ? " selected" : "") + ">" + k.toUpperCase() + "</option>").join("") + "</select></label>" + (lossy ? '<label>Quality <input id="cvQ" type="range" min="5" max="100" value="' + c.quality + '"> <span id="cvQv">' + c.quality + "%</span></label>" : "") + (c.target === "jpeg" && alpha ? '<label>Background for transparency <input id="cvBg" type="color" value="' + esc(c.bg) + '"></label>' : "") + "</div>";
    if (it.info.animated) h += '<div class="row mt"><label>Frame to convert <input id="cvFrame" type="number" min="1" max="' + it.info.frames + '" value="' + c.frame + '"></label></div><div class="note">This image is animated. Only the chosen frame is converted; the animation is not preserved. ' + (TL.Convert.frameDecoderAvailable() ? "" : "This browser can only use frame 1.") + "</div>";
    h += '<p class="muted mt">Output dimensions: ' + (it.info.w ? it.info.w + " × " + it.info.h + " px (unchanged)" : "same as source") + ". The final file size is shown after conversion.</p>";
    if (c.target === "jpeg" || c.target === "webp" || c.target === "avif") h += '<div class="note">' + esc(c.target.toUpperCase()) + " output here is lossy; pixels will differ slightly from the original.</div>";
    h += '<div class="row mt"><button id="runConv" class="button button-danger" type="button">Convert to ' + c.target.toUpperCase() + '</button></div><div id="convOut" aria-live="polite">' + convResult(it) + "</div>";
    return h;
  }
  function convResult(it) {
    const L = it.lastConv; if (!L) return "";
    let h = verdict(L.good ? "ok" : "bad", L.rec.verdict, "<p>" + esc(L.rec.summary) + "</p>");
    L.r.notes.forEach((n) => (h += '<div class="note">' + esc(n) + "</div>"));
    if (L.out) h += '<p class="muted mt">Source ' + TL.fmtBytes(it.size) + " → output " + TL.fmtBytes(L.out.bytes.length) + '. SHA-256: <span class="mono">' + esc(L.out.hash) + '</span></p><div class="mt">' + dl(L.out) + "</div>";
    return h;
  }

  /* ---------- Compare ---------- */
  function compare(it) {
    if (!it.outputs.length) return '<div class="note info">No processed copy yet. Clean, edit or convert this image first, then compare it here.</div>';
    const n = Math.min(it.cmpIdx == null ? it.outputs.length - 1 : it.cmpIdx, it.outputs.length - 1), o = it.outputs[n];
    let h = '<div class="row"><label>Processed copy <select id="cmpSel">' + it.outputs.map((x, i) => '<option value="' + i + '"' + (i === n ? " selected" : "") + ">" + esc(x.name) + "</option>").join("") + "</select></label></div>";
    if (it.previewUrl) h += '<div class="compare mt"><figure><img alt="Original image" src="' + esc(it.previewUrl) + '"><figcaption>Original</figcaption></figure><figure><img alt="Processed copy" src="' + esc(o.url) + '"><figcaption>Processed</figcaption></figure></div><div class="slider-box"><img alt="" src="' + esc(o.url) + '"><img class="top" id="cmpTop" alt="" src="' + esc(it.previewUrl) + '"></div><div class="slider-labels"><span>◀ Original</span><span>Processed ▶</span></div><input id="cmpRange" type="range" min="0" max="100" value="50" aria-label="Before and after slider" class="mt">';
    else h += '<div class="note">This browser cannot preview the original format, so the visual comparison is unavailable. The data comparison below still works.</div>';
    h += '<div class="table-wrap mt"><table><thead><tr><th></th><th>Original</th><th>Processed</th></tr></thead><tbody id="cmpStats"><tr><td colspan="3" class="muted">Reading processed file…</td></tr></tbody></table></div><div class="row mt"><button id="pxCmp" class="button button-quiet" type="button">Run decoded-pixel comparison</button></div><div id="pxOut" aria-live="polite"></div>';
    return h;
  }
  async function compareAsync(it) {
    if (!it.outputs.length) return;
    const n = Math.min(it.cmpIdx == null ? it.outputs.length - 1 : it.cmpIdx, it.outputs.length - 1), o = it.outputs[n];
    if (!o.reader) { o.reader = await TL.Reader.read(o.bytes, o.fmt); o.info = TL.headerInfo(o.bytes, o.fmt); }
    const tb = $("cmpStats"); if (!tb || A.current() !== it) return;
    const row = (a, b, c) => "<tr><td>" + a + "</td><td>" + esc(b) + "</td><td>" + esc(c) + "</td></tr>";
    tb.innerHTML = row("Format", TL.FORMATS[it.fmt].label, TL.FORMATS[o.fmt].label) + row("Dimensions", it.info.w + "×" + it.info.h, o.info.w + "×" + o.info.h) + row("File size", TL.fmtBytes(it.size), TL.fmtBytes(o.bytes.length)) + row("Metadata fields", String(it.reader.fields.length), String(o.reader.fields.length)) + row("High-risk fields", String(it.reader.summary.High), String(o.reader.summary.High)) + row("SHA-256", it.hashIn.slice(0, 16) + "…", o.hash.slice(0, 16) + "…");
  }
  async function pixelCompare(it) {
    const o = it.outputs[Math.min(it.cmpIdx == null ? it.outputs.length - 1 : it.cmpIdx, it.outputs.length - 1)], out = $("pxOut");
    if (!it.limits.canDecode) { out.innerHTML = '<div class="note bad">This image is too large to decode safely for comparison.</div>'; return; }
    out.innerHTML = '<p class="muted">Decoding both images…</p>';
    try {
      const a = await createImageBitmap(new Blob([it.bytes], { type: TL.FORMATS[it.fmt].mime })), b = await createImageBitmap(new Blob([o.bytes], { type: o.mime }));
      if (a.width !== b.width || a.height !== b.height) { out.innerHTML = '<div class="note">Dimensions differ (' + a.width + "×" + a.height + " vs " + b.width + "×" + b.height + "), so a pixel comparison is not meaningful.</div>"; return; }
      const px = (bm) => { const c = document.createElement("canvas"); c.width = bm.width; c.height = bm.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bm, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; c.width = c.height = 0; return d; };
      const da = px(a), db = px(b); let diff = 0, max = 0; for (let i = 0; i < da.length; i += 4) { let m = 0; for (let k = 0; k < 4; k++) m = Math.max(m, Math.abs(da[i + k] - db[i + k])); if (m) { diff++; if (m > max) max = m; } }
      out.innerHTML = '<div class="note ' + (diff ? "" : "ok") + '">' + (diff ? diff + " of " + da.length / 4 + " pixels differ (largest channel difference " + max + " of 255)." : "All " + da.length / 4 + " decoded pixels are identical.") + " Method: both images were decoded by this browser and drawn to canvas (colour management and orientation are applied by the browser).</div>";
      a.close && a.close(); b.close && b.close();
    } catch (e) { out.innerHTML = '<div class="note bad">The browser could not decode one of the images: ' + esc(e.message) + "</div>"; }
  }

  /* ---------- Report ---------- */
  function buildRep(it) { return TL.Report.build({ name: it.name, size: it.size, fmt: it.fmt, mime: it.mime, warnings: it.warnings, reader: it.reader, prov: it.prov, hashIn: it.hashIn, ops: it.ops }, { includeValues: it.includeValues, maskName: false }); }
  function report(it) {
    const rep = buildRep(it);
    return '<pre class="report">' + esc(TL.Report.quick(rep)) + '</pre><div class="row mt"><label class="row"><input type="checkbox" id="repVals"' + (it.includeValues ? " checked" : "") + '> Include metadata values (may expose personal data such as GPS coordinates)</label></div><p class="muted">By default reports list field names, categories and results but hide values.</p><div class="row mt"><button id="repPdf" class="button button-primary" type="button">Download PDF report</button><button id="repJson" class="button button-quiet" type="button">Download technical report (JSON)</button></div><details class="mt"><summary>Technical report preview</summary><pre class="report">' + esc(JSON.stringify(rep, null, 2)) + "</pre></details>";
  }

  /* ---------- delegated events ---------- */
  function bind() {
    $("tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-tab]"); if (b) { A.tab = b.dataset.tab; A.renderWork(); } });
    $("tabs").addEventListener("keydown", (e) => { if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return; const ts = [...$("tabs").querySelectorAll(".tab")], i = ts.findIndex((t) => t.dataset.tab === A.tab), n = (i + (e.key === "ArrowRight" ? 1 : ts.length - 1)) % ts.length; A.tab = ts[n].dataset.tab; A.renderWork(); $("tab-" + A.tab).focus(); });
    const P = $("panel");
    P.addEventListener("input", (e) => {
      const it = A.current(), t = e.target; if (!it) return;
      if (t.id === "metaQ") { it.q = t.value; $("metaBody").innerHTML = metaRows(it, it.q); }
      else if (t.dataset.ekey) stage(it, t.dataset.ekey, t.value);
      else if (t.id === "cvQ") { it.conv.quality = +t.value; $("cvQv").textContent = t.value + "%"; }
      else if (t.id === "cvBg") it.conv.bg = t.value;
      else if (t.id === "cmpRange") $("cmpTop").style.clipPath = "inset(0 " + (100 - +t.value) + "% 0 0)";
    });
    P.addEventListener("change", (e) => {
      const it = A.current(), t = e.target; if (!it) return;
      if (t.name === "mode") { it.cfg.mode = t.value; if (t.value === "comprehensive") it.cfg.sel = new Set(TL.COMPREHENSIVE.concat([...it.cfg.sel].filter((x) => x === "icc" || x === "c2pa"))); A.renderWork(); }
      else if (t.dataset.cat) { t.checked ? it.cfg.sel.add(t.dataset.cat) : it.cfg.sel.delete(t.dataset.cat); if (t.dataset.cat === "c2pa" && !t.checked) it.cfg.confirmC2pa = false; A.renderWork(); }
      else if (t.id === "c2paConfirm") it.cfg.confirmC2pa = t.checked;
      else if (t.name === "gifmode") { it.cfg.gifMode = t.value; A.renderWork(); }
      else if (t.id === "gifFrame") it.cfg.gifFrame = Math.max(1, Math.min(it.info.frames, Math.round(+t.value) || 1));
      else if (t.id === "staticFmt") it.cfg.staticFmt = t.value;
      else if (t.id === "cvTarget") { it.conv.target = t.value; A.renderWork(); }
      else if (t.id === "cvFrame") it.conv.frame = Math.max(1, Math.min(it.info.frames, Math.round(+t.value) || 1));
      else if (t.dataset.del) { const key = t.dataset.del; if (t.checked) { const f = it.reader.fields.find((x) => (it.fmt === "jpeg" ? x.ifd + ":" + x.tagId : "t:" + x.chunk + ":" + x.kw) === key); it.pendMap[key] = it.fmt === "jpeg" ? { op: "delete", ifd: f.ifd, tag: f.tagId, label: f.name } : { op: "delete", kind: "text", keyword: f.kw, chunk: f.chunk, label: f.name }; } else delete it.pendMap[key]; A.renderWork(); }
      else if (t.id === "cmpSel") { it.cmpIdx = +t.value; A.renderWork(); }
      else if (t.id === "repVals") { it.includeValues = t.checked; A.renderWork(); }
    });
    P.addEventListener("click", async (e) => {
      const it = A.current(), b = e.target.closest("button"); if (!it || !b) return;
      try {
        if (b.id === "runClean") await doClean(it, b);
        else if (b.id === "addBtn") addStage(it);
        else if (b.id === "resetEdit") { it.pendMap = {}; it.pending = []; A.renderWork(); }
        else if (b.id === "applyEdit") await doEdit(it, b);
        else if (b.id === "runConv") { b.disabled = true; b.textContent = "Converting…"; try { await A.runConvert(it, "convert"); } finally { A.renderWork(); } }
        else if (b.id === "pxCmp") await pixelCompare(it);
        else if (b.id === "repJson") A.download(new Blob([JSON.stringify(buildRep(it), null, 2)], { type: "application/json" }), TL.stem(it.name) + "-traceless-report.json");
        else if (b.id === "repPdf") A.download(new Blob([TL.Pdf.build("TraceLess report", TL.Report.pdfBlocks(buildRep(it)))], { type: "application/pdf" }), TL.stem(it.name) + "-traceless-report.pdf");
      } catch (err) { A.showError(err && err.message ? err.message : String(err)); A.renderWork(); }
    });
  }
  function stage(it, key, val) {
    const jpeg = it.fmt === "jpeg", f = it.reader.fields.find((x) => (jpeg ? x.ifd + ":" + x.tagId : "t:" + x.chunk + ":" + x.kw) === key); if (!f) return;
    if (val === f.value) delete it.pendMap[key]; else it.pendMap[key] = jpeg ? { op: "set", ifd: f.ifd, tag: f.tagId, value: val, label: f.name } : { op: "set", kind: "text", keyword: f.kw, value: val, chunk: "tEXt", label: f.name };
    it.pending = Object.values(it.pendMap); const ap = $("applyEdit"); if (ap) ap.disabled = !it.pending.length;
  }
  function addStage(it) {
    const v = $("addVal").value;
    if (it.fmt === "jpeg") { const a = TL.EXIF_ADDABLE[+$("addTag").value]; const e = { op: "set", ifd: a.ifd, tag: a.tag, value: v, label: a.name }, err = TL.Edit.validate(e, "jpeg"); if (err) { $("editErr").innerHTML = '<div class="note bad">' + esc(err) + "</div>"; return; } it.pendMap[a.ifd + ":" + a.tag] = e; }
    else { const kw = $("addKw").value, e = { op: "set", kind: "text", keyword: kw, value: v, chunk: "tEXt", label: kw }, err = TL.Edit.validate(e, "png"); if (err) { $("editErr").innerHTML = '<div class="note bad">' + esc(err) + "</div>"; return; } it.pendMap["t:tEXt:" + kw] = e; }
    it.pending = Object.values(it.pendMap); A.renderWork();
  }
  async function doClean(it, btn) {
    const c = it.cfg; A.showError(""); btn.disabled = true;
    try {
      if (it.fmt === "gif" && it.info.animated && c.gifMode === "static") { btn.textContent = "Creating…"; const L = await A.runConvert(it, "static"); it.lastStatic = L; it.lastClean = null; }
      else {
        if (!c.sel.size) { $("cleanOut").innerHTML = '<div class="note bad">Select at least one category.</div>'; return; }
        if (c.sel.has("c2pa") && it.reader.c2pa.present && !c.confirmC2pa) { $("cleanOut").innerHTML = '<div class="note bad">Tick the confirmation to remove Content Credentials, or untick that category.</div>'; return; }
        btn.textContent = "Cleaning…"; it.lastStatic = null; await A.runClean(it, new Set(c.sel), { confirmC2pa: c.confirmC2pa });
      }
    } catch (e) { it.status = "ready"; A.showError(e.message); } finally { A.renderQueue(); A.renderWork(); }
  }
  async function doEdit(it, btn) {
    btn.disabled = true; it.pending = Object.values(it.pendMap);
    try { await A.runEdit(it); it.pendMap = {}; } catch (e) { $("editErr").innerHTML = '<div class="note bad">' + esc(e.message) + "</div>"; btn.disabled = false; return; }
    A.renderWork();
  }

  /* ---------- history + capability table ---------- */
  A.renderHistory = async function () {
    const q = ($("histSearch").value || "").toLowerCase(), op = $("histFilter").value, list = (await TL.History.list()).filter((r) => (!op || r.op === op) && (!q || (r.name + " " + r.summary + " " + r.format).toLowerCase().includes(q)));
    $("histList").innerHTML = list.length ? list.slice(0, 200).map((r) => '<li><div><strong>' + esc(r.name) + "</strong> · " + esc(r.format) + " · " + esc(r.op) + " — " + esc(r.status) + '<div class="muted">' + esc(new Date(r.ts).toLocaleString()) + (r.summary ? " · " + esc(r.summary) : "") + (r.hashes ? '<br><span class="mono">' + esc(Object.values(r.hashes).filter(Boolean).join(" → ")) + "</span>" : "") + '</div></div><button class="button button-quiet" data-hdel="' + r.id + '" type="button" aria-label="Delete this history entry">Delete</button></li>').join("") : '<li class="muted">No history yet.</li>';
    const u = await TL.History.usage(); $("histUsage").textContent = (TL.History.memoryOnly ? "Browser storage is unavailable, so history is kept in memory only and disappears when you close this tab. " : "") + (u ? "Browser storage used by this site: " + TL.fmtBytes(u.used) + " of about " + TL.fmtBytes(u.quota) + "." : "");
  };
  A.initHistory = function () {
    $("histMask").checked = TL.History.settings.maskNames; $("histHash").checked = TL.History.settings.storeHashes;
    $("histMask").addEventListener("change", (e) => (TL.History.settings.maskNames = e.target.checked)); $("histHash").addEventListener("change", (e) => (TL.History.settings.storeHashes = e.target.checked));
    $("histSearch").addEventListener("input", A.renderHistory); $("histFilter").addEventListener("change", A.renderHistory);
    $("histClear").addEventListener("click", async () => { await TL.History.clear(); A.renderHistory(); });
    $("histList").addEventListener("click", async (e) => { const b = e.target.closest("[data-hdel]"); if (b) { await TL.History.remove(+b.dataset.hdel); A.renderHistory(); } });
    A.renderHistory(); bind();
  };
  A.initCapTable = function () {
    const keys = Object.keys(TL.CAP_LABELS);
    $("capTable").innerHTML = "<table><thead><tr><th>Format</th>" + keys.map((k) => "<th>" + esc(TL.CAP_LABELS[k]) + "</th>").join("") + "</tr></thead><tbody>" + Object.values(TL.FORMATS).map((f) => "<tr><td><strong>" + esc(f.label) + "</strong></td>" + keys.map((k) => "<td>" + esc(f.caps[k]) + "</td>").join("") + "</tr>").join("") + "</tbody></table>";
    TL.Convert.support().then((s) => { A.encoders = s; $("encoderLine").textContent = "This browser can encode: " + (Object.keys(s).filter((k) => s[k]).map((k) => k.toUpperCase()).join(", ") || "nothing") + (s.avif ? "" : " (AVIF encoding is not available here)") + ". ImageDecoder (frame picking): " + (TL.Convert.frameDecoderAvailable() ? "available" : "not available") + "."; });
  };
})();
