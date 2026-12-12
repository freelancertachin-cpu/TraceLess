/* TraceLess — metadata categories, personal-data classification and risk levels. */
(function (g) {
  "use strict";
  const TL = g.TL;
  /* Risk legend (shown in the UI and docs): High = precise location or direct personal identifier;
     Medium = device, author or capture details that may identify a person or routine; Low = technical/descriptive. */
  TL.CATEGORIES = [
    { id: "gps", label: "Location (GPS)", risk: "High", on: true, help: "Exact coordinates, altitude, direction and GPS timestamps." },
    { id: "serials", label: "Device & lens serial numbers", risk: "High", on: true, help: "Body and lens serial numbers identify a specific device." },
    { id: "author", label: "Owner, author & copyright (EXIF)", risk: "High", on: true, help: "Camera owner, Artist, Copyright and Windows XP author fields. XMP/IPTC are handled by their own blocks below." },
    { id: "imageid", label: "Image unique ID", risk: "Medium", on: true, help: "EXIF ImageUniqueID can link copies of the same capture." },
    { id: "device", label: "Camera & lens make/model", risk: "Medium", on: false, help: "Make, model and lens names. Not identifying on their own for common devices." },
    { id: "datetime", label: "Capture & edit dates", risk: "Medium", on: false, help: "Date/time and sub-second/offset fields can reveal routines." },
    { id: "software", label: "Software / host computer", risk: "Medium", on: false, help: "Editing software and host names." },
    { id: "comments", label: "EXIF comments & descriptions", risk: "Medium", on: false, help: "UserComment, ImageDescription, XP title/comment/keywords." },
    { id: "text", label: "Text chunks & comments", risk: "Medium", on: false, help: "PNG text chunks, JPEG COM and GIF comments. Generators often store prompts here." },
    { id: "thumbnail", label: "Embedded thumbnail", risk: "Medium", on: true, help: "A small preview that may still show content from before an edit." },
    { id: "makernote", label: "Maker notes & interoperability data", risk: "Medium", on: false, help: "Vendor-specific binary data. It cannot be edited safely, so any EXIF rewrite removes it." },
    { id: "xmp", label: "XMP packets (whole block)", risk: "Medium", on: false, help: "Removed as a whole packet; individual XMP fields are not rewritten." },
    { id: "iptc", label: "IPTC records (whole block)", risk: "Medium", on: false, help: "Removed as a whole block." },
    { id: "exiftech", label: "Other technical EXIF", risk: "Low", on: false, help: "Exposure, flash, focal length and similar. Orientation is always kept." },
    { id: "unknown", label: "Unrecognized segments / chunks", risk: "Low", on: false, help: "Blocks TraceLess does not understand. They are listed individually and only removed if you select this." },
    { id: "icc", label: "ICC color profile", risk: "Low", on: false, help: "Kept by default. Removing it can change how colors look." },
    { id: "c2pa", label: "C2PA / Content Credentials", risk: "Provenance", on: false, help: "Kept by default. Removing it deletes provenance information and requires confirmation." },
  ];
  TL.CAT = Object.fromEntries(TL.CATEGORIES.map((c) => [c.id, c]));
  TL.COMPREHENSIVE = TL.CATEGORIES.filter((c) => c.id !== "icc" && c.id !== "c2pa").map((c) => c.id);

  const EXIF_CAT = { 0xa431: "serials", 0xa435: "serials", 0xc62f: "serials", 0x13b: "author", 0xa430: "author", 0x8298: "author", 0x9c9d: "author", 0xa420: "imageid", 0x10f: "device", 0x110: "device", 0xa432: "device", 0xa433: "device", 0xa434: "device", 0xc614: "device", 0x132: "datetime", 0x9003: "datetime", 0x9004: "datetime", 0x9010: "datetime", 0x9011: "datetime", 0x9012: "datetime", 0x9290: "datetime", 0x9291: "datetime", 0x9292: "datetime", 0x131: "software", 0x13c: "software", 0x10e: "comments", 0x9286: "comments", 0x9c9b: "comments", 0x9c9c: "comments", 0x9c9e: "comments", 0x9c9f: "comments", 0x927c: "makernote" };
  const HIGH_TAGS = new Set([0x13b, 0xa430, 0x9c9d, 0xa431, 0xa435]);
  TL.exifCat = (ifd, tag) => {
    if (ifd === "gps") return "gps";
    if (ifd === "ifd1") return "thumbnail";
    if (ifd === "interop") return "makernote";
    if (tag === 0x112 && ifd === "ifd0") return "orientation";
    return EXIF_CAT[tag] || "exiftech";
  };
  const WHY = {
    gps: "Reveals where the photo was taken.", serials: "Identifies a specific camera or lens.", author: "Names or contacts the person behind the file.",
    imageid: "A unique ID that can link copies of the same capture.", device: "Shows what equipment was used; not identifying for common models.",
    datetime: "Shows when the image was captured or edited.", software: "Shows which software handled the file.", comments: "Free text that can contain names, places or prompts.",
    text: "Free text that can contain names, places or generation prompts.", thumbnail: "May show content from before the image was edited or cropped.",
    makernote: "Opaque vendor data that can contain device identifiers.", xmp: "Structured descriptive/rights data; may contain author or location.",
    iptc: "Press/caption data such as creator, credit and location.", exiftech: "Technical capture settings.", unknown: "Unrecognized data block.", icc: "Color management data.",
    c2pa: "Provenance data (Content Credentials).", orientation: "Needed to display the image upright; always kept.", technical: "Technical image property.",
  };
  const xmpRisk = (n) => (/creator\b|byline|credit|serialnumber|ownername|contactinfo|email|phone|address/i.test(n) ? "High" : /gps|location|city|country|date|software|creatortool|rights|description|title/i.test(n) ? "Medium" : "Low");
  /* Fill cls/risk/why on a field produced by the reader. */
  TL.classify = (f) => {
    const cat = f.cat || "unknown";
    f.why = WHY[cat] || "";
    if (f.source === "XMP" || f.source === "IPTC") f.risk = xmpRisk(f.name);
    else if (f.source === "EXIF" && HIGH_TAGS.has(f.tagId)) f.risk = "High";
    else if (cat === "exiftech" || cat === "icc" || cat === "orientation" || cat === "unknown" || cat === "technical") f.risk = "Low";
    else if (cat === "c2pa") f.risk = "Provenance";
    else f.risk = (TL.CAT[cat] && TL.CAT[cat].risk) || "Low";
    f.cls = { gps: "personal", serials: "personal", author: "personal", imageid: "personal", device: "personal", datetime: "personal", software: "descriptive", comments: "descriptive", text: "descriptive", thumbnail: "personal", makernote: "unknown", xmp: "descriptive", iptc: "descriptive", exiftech: "technical", icc: "color-management", c2pa: "provenance", unknown: "unknown", orientation: "technical", technical: "technical" }[cat] || "unknown";
    return f;
  };
  TL.privacySummary = (fields) => {
    const s = { High: 0, Medium: 0, Low: 0, Provenance: 0, byCat: {} };
    for (const f of fields) { if (f.risk in s) s[f.risk]++; if (f.cat && f.cat !== "orientation") s.byCat[f.cat] = (s.byCat[f.cat] || 0) + 1; }
    s.level = s.High ? "High" : s.Medium ? "Medium" : "Low";
    return s;
  };
})(typeof window !== "undefined" ? window : globalThis);
