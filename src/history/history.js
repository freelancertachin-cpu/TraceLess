/* TraceLess — HistoryStore. IndexedDB (local to this browser profile); settings in localStorage; in-memory fallback if storage is blocked. */
(function (g) {
  "use strict";
  const TL = g.TL, DB = "traceless", STORE = "history";
  let dbp = null, mem = [], memMode = false;
  const lsGet = (k, d) => { try { const v = g.localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { g.localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } };
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res) => {
      if (!g.indexedDB) { memMode = true; return res(null); }
      let rq; try { rq = g.indexedDB.open(DB, 1); } catch (e) { memMode = true; return res(null); }
      rq.onupgradeneeded = () => rq.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      rq.onsuccess = () => res(rq.result); rq.onerror = rq.onblocked = () => { memMode = true; res(null); };
    });
    return dbp;
  }
  const tx = async (mode, fn) => { const db = await open(); if (!db) return fn(null); return new Promise((res, rej) => { const t = db.transaction(STORE, mode), s = t.objectStore(STORE); let out; const r = fn(s); if (r && r.onsuccess === null) r.onsuccess = () => (out = r.result); t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(t.error); }); };
  TL.History = {
    get memoryOnly() { return memMode; },
    settings: { get maskNames() { return lsGet("tl.hist.mask", "0") === "1"; }, set maskNames(v) { lsSet("tl.hist.mask", v ? "1" : "0"); }, get storeHashes() { return lsGet("tl.hist.hash", "0") === "1"; }, set storeHashes(v) { lsSet("tl.hist.hash", v ? "1" : "0"); } },
    /* Only minimal data is stored: no image bytes and no metadata values. */
    async add(rec) {
      const s = TL.History.settings;
      const r = { ts: Date.now(), name: s.maskNames ? "[masked]" : rec.name, format: rec.format, op: rec.op, status: rec.status, counts: rec.counts || {}, summary: rec.summary || "" };
      if (s.storeHashes && rec.hashes) r.hashes = rec.hashes;
      await open(); if (memMode) { r.id = mem.length ? mem[mem.length - 1].id + 1 : 1; mem.push(r); return r; }
      r.id = await tx("readwrite", (st) => st.add(r)); return r;
    },
    async list() { await open(); if (memMode) return mem.slice().reverse(); const all = await tx("readonly", (st) => st.getAll()); return (all || []).reverse(); },
    async remove(id) { await open(); if (memMode) { mem = mem.filter((x) => x.id !== id); return; } await tx("readwrite", (st) => st.delete(id)); },
    async clear() { await open(); if (memMode) { mem = []; return; } await tx("readwrite", (st) => st.clear()); },
    async usage() { try { if (g.navigator.storage && g.navigator.storage.estimate) { const e = await g.navigator.storage.estimate(); return { used: e.usage, quota: e.quota }; } } catch (x) { /* unavailable */ } return null; },
  };
  TL.Prefs = { get: lsGet, set: lsSet };
})(typeof window !== "undefined" ? window : globalThis);
