/* TraceLess — minimal local PDF writer (text only, built-in Helvetica, WinAnsi). No external library. */
(function (g) {
  "use strict";
  const TL = g.TL;
  const W = 595, H = 842, M = 50, LH = 13;
  const clean = (s) => String(s).replace(/[\r\t]/g, " ").replace(/[^\x20-\x7e\xa1-\xff]/g, "?");
  const pdfEsc = (s) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  function wrap(text, max) {
    const out = [];
    for (const raw of String(text).split("\n")) {
      let line = clean(raw);
      if (!line) { out.push(""); continue; }
      while (line.length > max) {
        let cut = line.lastIndexOf(" ", max); if (cut < max * 0.5) cut = max;
        out.push(line.slice(0, cut)); line = line.slice(cut).trimStart();
      }
      out.push(line);
    }
    return out;
  }
  /* blocks: [{t:"h1"|"h2"|"p"|"kv", text, key}] */
  TL.Pdf = {
    build(title, blocks) {
      const pages = []; let cur = [], y = H - M;
      const newPage = () => { pages.push(cur); cur = []; y = H - M; };
      const put = (txt, size, font) => { if (y < M + LH) newPage(); cur.push(`BT /${font} ${size} Tf ${M} ${y} Td (${pdfEsc(txt)}) Tj ET`); y -= size + 3; };
      for (const b of blocks) {
        if (b.t === "h1") { y -= 4; for (const l of wrap(b.text, 60)) put(l, 16, "F2"); y -= 4; }
        else if (b.t === "h2") { y -= 8; for (const l of wrap(b.text, 75)) put(l, 12, "F2"); }
        else if (b.t === "kv") { for (const l of wrap(b.key + ": " + b.text, 98)) put(l, 9.5, "F1"); }
        else for (const l of wrap(b.text, 98)) put(l, 9.5, "F1");
      }
      pages.push(cur);
      const objs = [];
      const add = (s) => { objs.push(s); return objs.length; };
      add("<< /Type /Catalog /Pages 2 0 R >>");
      add(""); // pages placeholder
      add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
      add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
      const kids = [];
      pages.forEach((ops, i) => {
        const footer = `BT /F1 8 Tf ${M} 28 Td (${pdfEsc(clean(title) + " - page " + (i + 1) + " of " + pages.length)}) Tj ET`;
        const stream = ops.join("\n") + "\n" + footer;
        const c = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
        const p = add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${c} 0 R >>`);
        kids.push(p + " 0 R");
      });
      objs[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>`;
      let out = "%PDF-1.4\n"; const offs = [];
      objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
      const xref = out.length;
      out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
      out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
      return TL.bytesOf(out);
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
