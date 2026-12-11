/* Loads the browser modules (classic scripts) into the current Node context, in index.html order. */
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]).filter((s) => !/app\/(app|panels|theme)\.js$/.test(s));
for (const s of scripts) vm.runInThisContext(fs.readFileSync(path.join(root, s), "utf8"), { filename: s });
module.exports = { TL: globalThis.TL, scripts };
