/* Applies the saved theme before first paint (external script because the CSP forbids inline scripts). */
(function () { var t = "system"; try { t = localStorage.getItem("tl.theme") || "system"; } catch (e) {} if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t); })();
