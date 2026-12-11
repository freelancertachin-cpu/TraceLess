/* TraceLess — ProvenanceInspector. Evidence-based; it does NOT classify pixels and never proves an image is (or is not) AI-generated. */
(function (g) {
  "use strict";
  const TL = g.TL;
  /* Generator signatures. Matched against specific metadata field values (and, for C2PA, raw manifest bytes as a labelled heuristic). */
  const AI_RULES = [
    ["Google (Gemini / Imagen)", /\bgemini\b|\bimagen\b|made with google ai|edited with google ai|nano banana/i],
    ["OpenAI (ChatGPT / DALL·E / Sora)", /dall[-·.\s]?e|openai|chatgpt|gpt-?4o|gpt-image|\bsora\b/i],
    ["Midjourney", /midjourney/i],
    ["Adobe Firefly", /adobe firefly|\bfirefly\b/i],
    ["Stable Diffusion (or compatible UI)", /stable diffusion|stability\.ai|\bsdxl\b|dreamstudio|automatic1111|invokeai|comfyui|"class_type"|Steps: \d+, Sampler:|\bforge webui\b|fooocus|civitai/i],
    ["FLUX", /black forest labs|\bflux[.\- ]?(1|dev|schnell|pro|kontext)\b/i],
    ["Leonardo AI", /leonardo\.ai/i], ["Ideogram", /ideogram/i], ["xAI Grok", /\bgrok\b/i], ["Meta AI", /meta ai|imagine with meta/i],
    ["Microsoft (Designer / Copilot / Bing Image Creator)", /bing image creator|microsoft designer|\bcopilot\b/i], ["Amazon (Titan / Nova Canvas)", /amazon titan|nova canvas/i],
    ["Other AI image service", /playground ?ai|nightcafe|krea\.ai|recraft|runwayml|dreamina|seedream|kling ai|canva magic media|hunyuan/i],
  ];
  const SOFT = /photoshop|lightroom|gimp|affinity|capture one|snapseed|pixelmator|paint\.net|darktable|rawtherapee|canva|picsart|instagram|whatsapp/i;
  const AI_SOURCE_TYPES = /trainedAlgorithmicMedia|compositeWithTrainedAlgorithmicMedia|compositeSynthetic|algorithmicMedia/;

  TL.Provenance = {
    inspect(r) {
      const res = { category: "", tone: "none", evidence: [], limits: [], c2pa: { present: !!(r.c2pa && r.c2pa.present), parsed: false, validated: false }, generators: [], software: [] };
      if (r.unsupported) { res.category = "Format not supported for this inspection"; res.tone = "unsupported"; res.limits.push("Metadata reading is not implemented for this format, so no provenance conclusion is possible."); return res; }
      if (r.errors.length && !r.fields.length) { res.category = "Metadata unavailable"; res.tone = "unavailable"; res.limits.push("The file could not be parsed: " + r.errors[0]); return res; }
      let ai = false;
      if (r.info.xmpAiSourceType || (r.info.iptcSource && AI_SOURCE_TYPES.test(r.info.iptcSource))) { ai = true; res.evidence.push({ kind: "Declared source type", text: "XMP/IPTC digital source type: " + (r.info.xmpAiSourceType || r.info.iptcSource), strength: "declared" }); }
      const seen = new Set();
      for (const t of r.texts) {
        const v = String(t.value || ""), label = t.source;
        for (const [name, rx] of AI_RULES) {
          if (rx.test(v) && !seen.has(name + label)) { seen.add(name + label); ai = true; if (!res.generators.includes(name)) res.generators.push(name); res.evidence.push({ kind: "Generator string", text: name + " — found in " + label, strength: "metadata-string" }); }
        }
        if (/^PNG (tEXt|iTXt|zTXt) (parameters|prompt|workflow)$/i.test(label) && /Steps:|"class_type"|Negative prompt:|Sampler:/.test(v)) { ai = true; res.evidence.push({ kind: "Generation parameters", text: "Prompt/sampler parameters stored in " + label, strength: "metadata-string" }); }
        if (SOFT.test(v) && /Software|CreatorTool|HostComputer|ProcessingSoftware/i.test(label)) { const m = SOFT.exec(v)[0]; if (!res.software.includes(m)) res.software.push(m); }
        else if (/Software|CreatorTool/i.test(label) && v && v.length < 80 && !res.software.includes(v)) res.software.push(v);
      }
      if (res.c2pa.present) {
        res.evidence.push({ kind: "Content Credentials", text: "A C2PA/JUMBF manifest store is present in " + r.c2pa.where + ". It was detected, not cryptographically validated.", strength: "present" });
        if (r.c2pa.bytes) {
          const txt = TL.ascii(r.c2pa.bytes, 0, Math.min(r.c2pa.bytes.length, 4 * 1048576));
          for (const [name, rx] of AI_RULES) if (rx.test(txt) && !res.generators.includes(name)) { ai = true; res.generators.push(name); res.evidence.push({ kind: "Heuristic: manifest bytes", text: name + " — string found inside the manifest bytes (heuristic; the manifest was not parsed or validated)", strength: "heuristic" }); }
          if (AI_SOURCE_TYPES.test(txt)) { ai = true; res.evidence.push({ kind: "Heuristic: manifest bytes", text: "An AI digital-source-type string appears inside the manifest bytes (heuristic; not validated).", strength: "heuristic" }); }
        }
      }
      if (ai) { res.category = "AI-related metadata detected"; res.tone = "ai"; }
      else if (res.c2pa.present) { res.category = "Content Credentials detected"; res.tone = "credentials"; }
      else if (res.software.length) { res.category = "Known software metadata detected"; res.tone = "software"; }
      else if (r.errors.length) { res.category = "Inspection incomplete"; res.tone = "unavailable"; }
      else { res.category = "No recognized AI/provenance metadata found"; res.tone = "none"; }
      res.limits.push("Metadata can be edited, copied, stripped or wrong. A match is evidence, not proof; a missing marker does not show an image was made by a person.");
      res.limits.push("Pixel-level or invisible watermarks (including SynthID) are not detected by this tool. Detecting SynthID requires the issuer's own verifier.");
      if (res.c2pa.present) res.limits.push("Content Credentials were found but their signatures and certificate chain are NOT verified here. Use a C2PA validator to check authenticity.");
      if (r.errors.length) res.limits.push("Inspection incomplete: " + r.errors[0]);
      res.confidence = "Not calibrated";
      return res;
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
