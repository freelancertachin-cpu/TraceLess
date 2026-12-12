/* TraceLess — ReportBuilder: quick summary, detailed technical JSON/text, and PDF content. Values are masked unless includeValues is true. */
(function (g) {
  "use strict";
  const TL = g.TL;
  TL.VERSION = "2.0.0";
  const mask = "[hidden — enable “Include metadata values” to show]";
  TL.Report = {
    build(item, opts = {}) {
      const iv = !!opts.includeValues, r = item.reader, p = item.prov, h = r ? r.info : {};
      const fields = (r ? r.fields : []).map((f) => ({ name: f.name, source: f.source, group: f.group, category: f.cat, classification: f.cls, risk: f.risk, removable: f.removable, editable: !!f.editable, value: iv ? f.value : mask }));
      const rep = {
        tool: "TraceLess " + TL.VERSION, generated: new Date().toISOString(), scope: "Results are limited to the metadata structures and formats this tool actually inspected (listed below). Absence of a field here does not prove absence elsewhere in the file.",
        input: { name: opts.maskName ? "[masked]" : item.name, bytes: item.size, detectedFormat: item.fmt ? TL.FORMATS[item.fmt].label : "unrecognized", extension: TL.extOf(item.name), mimeReportedByBrowser: item.mime || "", warnings: item.warnings || [], width: h.w || null, height: h.h || null, frames: h.frames || 1, animated: !!h.animated, sha256: item.hashIn || null },
        capabilities: item.fmt ? TL.FORMATS[item.fmt].caps : null,
        inspected: r ? r.inspected : [], notInspected: r ? Array.from(new Set(r.notInspected)) : [], parseErrors: r ? r.errors : [], notes: r ? r.notes : [],
        privacy: r ? { highestRisk: r.summary.level, high: r.summary.High, medium: r.summary.Medium, low: r.summary.Low, categories: r.summary.byCat, riskLegend: "High = precise location or direct personal identifier; Medium = device, author or capture details that may identify a person or routine; Low = technical or descriptive details." } : null,
        provenance: p ? { result: p.category, evidence: p.evidence, generatorsMatched: p.generators, contentCredentials: { present: p.c2pa.present, parsed: p.c2pa.parsed, cryptographicallyValidated: p.c2pa.validated }, confidence: p.confidence, limitations: p.limits } : null,
        fields: iv || !opts.namesOnly ? fields : [],
        operations: (item.ops || []).map((o) => ({ type: o.type, time: o.time, outputName: o.outName, outputBytes: o.size, outputSha256: o.hash, verdict: o.verdict, summary: o.summary, statuses: o.rows || [], pixelCheck: o.pixel || null, warnings: o.warnings || [], durationMs: o.ms })),
        environment: { userAgent: opts.includeEnv ? (g.navigator && g.navigator.userAgent) : "[not included]", sha256Source: g.crypto && g.crypto.subtle ? "Web Crypto" : "JavaScript fallback" },
      };
      if (item.hashIn && item.ops) for (const o of rep.operations) o.hashComparison = o.outputSha256 ? (o.outputSha256 === item.hashIn ? "Identical bytes" : "Different bytes (expected after metadata changes; this does not prove visible pixel differences)") : null;
      return rep;
    },
    quick(rep) {
      const L = [];
      L.push("File: " + rep.input.name + " (" + rep.input.detectedFormat + ", " + TL.fmtBytes(rep.input.bytes) + ")");
      L.push("Scan: " + (rep.parseErrors.length ? "incomplete — " + rep.parseErrors[0] : rep.privacy ? "complete for the inspected structures" : "metadata reading not available for this format"));
      if (rep.privacy) L.push("Privacy: highest risk " + rep.privacy.highestRisk + " (" + rep.privacy.high + " high, " + rep.privacy.medium + " medium, " + rep.privacy.low + " low)");
      if (rep.provenance) L.push("AI / provenance: " + rep.provenance.result);
      const last = rep.operations[rep.operations.length - 1];
      L.push("Latest operation: " + (last ? last.type + " — " + last.verdict : "none yet"));
      (rep.input.warnings || []).forEach((w) => L.push("Warning: " + w));
      return L.join("\n");
    },
    /* PDF blocks for TL.Pdf.build */
    pdfBlocks(rep) {
      const B = [], kv = (key, text) => B.push({ t: "kv", key, text: String(text) }), h2 = (t) => B.push({ t: "h2", text: t }), p = (t) => B.push({ t: "p", text: t });
      B.push({ t: "h1", text: "TraceLess privacy report" });
      kv("Generated", rep.generated); kv("Tool", rep.tool); p(rep.scope);
      h2("Input file"); kv("Name", rep.input.name); kv("Format (by signature)", rep.input.detectedFormat); kv("Size", TL.fmtBytes(rep.input.bytes) + " (" + rep.input.bytes + " bytes)");
      kv("Dimensions", rep.input.width ? rep.input.width + " x " + rep.input.height : "unknown"); kv("Frames", rep.input.frames); kv("SHA-256", rep.input.sha256 || "not computed"); rep.input.warnings.forEach((w) => kv("Warning", w));
      h2("Summary of findings");
      if (rep.privacy) { kv("Highest privacy risk", rep.privacy.highestRisk); kv("Fields by risk", rep.privacy.high + " high / " + rep.privacy.medium + " medium / " + rep.privacy.low + " low"); kv("Categories detected", Object.entries(rep.privacy.categories).map(([k, v]) => (TL.CAT[k] ? TL.CAT[k].label : k) + " (" + v + ")").join("; ") || "none"); p(rep.privacy.riskLegend); }
      else p("Metadata reading is not implemented for this format.");
      h2("AI / provenance evidence");
      if (rep.provenance) { kv("Result", rep.provenance.result); kv("Confidence", rep.provenance.confidence); kv("Content Credentials", rep.provenance.contentCredentials.present ? "present (detected; signature NOT validated)" : "not found"); rep.provenance.evidence.forEach((e) => kv(e.kind, e.text)); rep.provenance.limitations.forEach((l) => p("Limitation: " + l)); }
      h2("Operations");
      if (!rep.operations.length) p("No cleaning, editing or conversion was performed.");
      rep.operations.forEach((o, i) => {
        kv("#" + (i + 1), o.type + " — " + o.verdict); if (o.summary) p(o.summary); kv("Output", o.outputName + " (" + TL.fmtBytes(o.outputBytes || 0) + ")"); kv("Output SHA-256", o.outputSha256 || "n/a"); if (o.hashComparison) kv("Hash comparison", o.hashComparison);
        if (o.pixelCheck) kv("Image-data check", (o.pixelCheck.identical ? "Image-bearing bytes identical. " : "Differences found. ") + o.pixelCheck.method);
        const by = {}; (o.statuses || []).forEach((s) => { if (!s.status) return; (by[s.status] = by[s.status] || []).push(s.name + (s.source ? " [" + s.source + "]" : "")); });
        Object.entries(by).forEach(([k, v]) => kv(k + " (" + v.length + ")", v.join(", ")));
        (o.warnings || []).forEach((w) => kv("Warning", w));
      });
      h2("Metadata fields");
      if (!rep.fields.length) p("No fields listed."); rep.fields.forEach((f) => kv(f.source + " / " + f.name, "risk " + f.risk + ", " + f.category + (f.value !== mask ? " = " + String(f.value).slice(0, 200) : "")));
      h2("Inspected structures"); p(rep.inspected.join(", ") || "none"); h2("Not inspected"); p(rep.notInspected.join(", ") || "n/a");
      return B;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
