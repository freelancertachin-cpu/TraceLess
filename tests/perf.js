/* Rough timing of the logic layer on a large synthetic JPEG (Node). Not a browser benchmark. Usage: python3 tests/make_large.py && node tests/perf.js */
const fs = require("fs"), path = require("path"); const { TL } = require("./load.js");
const f = path.join(__dirname, "out", "large.jpg"); if (!fs.existsSync(f)) { console.log("run tests/make_large.py first"); process.exit(1); }
(async () => {
  const b = new Uint8Array(fs.readFileSync(f)), t = (l, t0) => console.log(l.padEnd(28), (performance.now() - t0).toFixed(0) + " ms");
  console.log("file", TL.fmtBytes(b.length), JSON.stringify(TL.headerInfo(b, "jpeg")));
  let t0 = performance.now(); const r = await TL.Reader.read(b, "jpeg"); t("read metadata", t0);
  t0 = performance.now(); const c = TL.Clean.run(b, "jpeg", new Set(TL.COMPREHENSIVE)); t("clean", t0);
  t0 = performance.now(); const v = await TL.Verify.afterClean(b, c.bytes, "jpeg", r, c.effective); t("verify (re-read + hashes)", t0);
  t0 = performance.now(); await TL.sha256(b); t("sha-256", t0); console.log("verdict", v.verdict, "pixel-identical", v.pixel.identical);
})();
