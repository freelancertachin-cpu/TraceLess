/* Static validation: every script/style/asset referenced by index.html exists, every JS file parses, no forbidden brand strings, no remote URLs in source. */
const fs = require("fs"), path = require("path"), cp = require("child_process");
const root = path.join(__dirname, ".."); let bad = 0;
const BRAND = new RegExp(["vin" + "t[oø]re" + "x", "vin" + "to" + "x", "sell" + "bd"].join("|"), "i"); // unrelated brands that must never appear
const fail = (m) => { console.log("FAIL", m); bad++; };
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
for (const m of html.matchAll(/(?:src|href)="([^"#]+)"/g)) { if (/^(https?:|data:)/.test(m[1])) fail("remote reference in index.html: " + m[1]); else if (!fs.existsSync(path.join(root, m[1]))) fail("missing file referenced by index.html: " + m[1]); }
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (["node_modules", ".git", "dist", "out"].includes(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const f of walk(root)) {
  const rel = path.relative(root, f);
  if (/\.js$/.test(f)) { const r = cp.spawnSync(process.execPath, ["--check", f]); if (r.status) fail("syntax error in " + rel + "\n" + r.stderr); }
  if (/\.(js|html|css|md|json)$/.test(f) && !/samples/.test(f)) { const t = fs.readFileSync(f, "utf8"); if (BRAND.test(t)) fail("forbidden brand string in " + rel); if (/\.(js|html|css)$/.test(f) && !/^tests|^scripts/.test(rel) && /https?:\/\/(?!www\.w3\.org|ns\.adobe\.com|purl\.org|iptc\.org|cv\.iptc)/i.test(t.replace(/\/\*[\s\S]*?\*\//g, ""))) { const m = t.match(/https?:\/\/[^\s"')]+/g).filter((u) => !/ns\.adobe|w3\.org|purl\.org|iptc|github\.com\/freelancertachin|127\.0\.0\.1|localhost/.test(u)); if (m.length) fail("remote URL in " + rel + ": " + m[0]); } }
}
console.log(bad ? bad + " problem(s)" : "check OK"); process.exit(bad ? 1 : 0);
