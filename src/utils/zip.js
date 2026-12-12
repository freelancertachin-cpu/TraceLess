/* TraceLess — minimal ZIP writer (STORE method, no compression). Verified by tests with `unzip -t`. */
(function (g) {
  "use strict";
  const TL = g.TL;
  TL.Zip = {
    create(files) {
      const enc = new TextEncoder(), parts = [], central = [];
      let offset = 0;
      const d = new Date(), dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
      const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
      const le16 = (n) => new Uint8Array([n & 255, (n >> 8) & 255]);
      for (const f of files) {
        const name = enc.encode(f.name), crc = TL.crc32(f.data), size = f.data.length;
        if (size > 0xfffffffe || files.length > 0xfffe) throw new Error("ZIP export is limited to 4 GB and 65,534 files.");
        const local = TL.concat([new Uint8Array([0x50,0x4b,3,4]), le16(20), le16(0x0800), le16(0), le16(dosTime), le16(dosDate), TL.w32le(crc), TL.w32le(size), TL.w32le(size), le16(name.length), le16(0), name]);
        parts.push(local, f.data);
        central.push(TL.concat([new Uint8Array([0x50,0x4b,1,2]), le16(20), le16(20), le16(0x0800), le16(0), le16(dosTime), le16(dosDate), TL.w32le(crc), TL.w32le(size), TL.w32le(size), le16(name.length), le16(0), le16(0), le16(0), le16(0), TL.w32le(0), TL.w32le(offset), name]));
        offset += local.length + size;
      }
      const cd = TL.concat(central);
      const end = TL.concat([new Uint8Array([0x50,0x4b,5,6]), le16(0), le16(0), le16(files.length), le16(files.length), TL.w32le(cd.length), TL.w32le(offset), le16(0)]);
      return TL.concat([...parts, cd, end]);
    },
  };
})(typeof window !== "undefined" ? window : globalThis);
