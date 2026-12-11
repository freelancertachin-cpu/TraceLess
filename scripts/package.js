/* Builds dist/TraceLess-Website-Upgrade.zip with the repo's own ZIP writer. Excludes git data, node_modules, dist, test scratch output and caches. */
const fs = require("fs"), path = require("path");
require("../tests/load.js"); const TL = globalThis.TL;
const root = path.join(__dirname, ".."), skip = new Set([".git", "node_modules", "dist", "out", "__pycache__", ".DS_Store"]);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap((e) => (skip.has(e.name) || /\.(log|zip)$/.test(e.name) || /^\.env/.test(e.name) ? [] : e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const files = walk(root).map((f) => ({ name: "TraceLess/" + path.relative(root, f).split(path.sep).join("/"), data: new Uint8Array(fs.readFileSync(f)) }));
fs.mkdirSync(path.join(root, "dist"), { recursive: true });
const out = path.join(root, "dist", "TraceLess-Website-Upgrade.zip"); fs.writeFileSync(out, TL.Zip.create(files));
console.log("wrote", path.relative(root, out), files.length + " files,", TL.fmtBytes(fs.statSync(out).size));
