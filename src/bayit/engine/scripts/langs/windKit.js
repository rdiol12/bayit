/**
 * className="flex-1 bg-blue-500 p-4": Tailwind's words as styles, for projects
 * made with NativeWind and the like (their own compiler runs on a computer).
 * The usual words, dark: / sm: / md: / ios: / android:, [12px] values and
 * opacity (bg-black/50). What it doesn't know is left out. Text, see adapters.js.
 *
 * self.__wind({ dark, width, os, rtl }) → (words, colors) → style
 */
export const WIND_KIT = String.raw`
(function () {
  var HUES = {
    slate: "f8fafc f1f5f9 e2e8f0 cbd5e1 94a3b8 64748b 475569 334155 1e293b 0f172a 020617", gray: "f9fafb f3f4f6 e5e7eb d1d5db 9ca3af 6b7280 4b5563 374151 1f2937 111827 030712",
    zinc: "fafafa f4f4f5 e4e4e7 d4d4d8 a1a1aa 71717a 52525b 3f3f46 27272a 18181b 09090b", neutral: "fafafa f5f5f5 e5e5e5 d4d4d4 a3a3a3 737373 525252 404040 262626 171717 0a0a0a",
    stone: "fafaf9 f5f5f4 e7e5e4 d6d3d1 a8a29e 78716c 57534e 44403c 292524 1c1917 0c0a09", red: "fef2f2 fee2e2 fecaca fca5a5 f87171 ef4444 dc2626 b91c1c 991b1b 7f1d1d 450a0a",
    orange: "fff7ed ffedd5 fed7aa fdba74 fb923c f97316 ea580c c2410c 9a3412 7c2d12 431407", amber: "fffbeb fef3c7 fde68a fcd34d fbbf24 f59e0b d97706 b45309 92400e 78350f 451a03",
    yellow: "fefce8 fef9c3 fef08a fde047 facc15 eab308 ca8a04 a16207 854d0e 713f12 422006", lime: "f7fee7 ecfccb d9f99d bef264 a3e635 84cc16 65a30d 4d7c0f 3f6212 365314 1a2e05",
    green: "f0fdf4 dcfce7 bbf7d0 86efac 4ade80 22c55e 16a34a 15803d 166534 14532d 052e16", emerald: "ecfdf5 d1fae5 a7f3d0 6ee7b7 34d399 10b981 059669 047857 065f46 064e3b 022c22",
    teal: "f0fdfa ccfbf1 99f6e4 5eead4 2dd4bf 14b8a6 0d9488 0f766e 115e59 134e4a 042f2e", cyan: "ecfeff cffafe a5f3fc 67e8f9 22d3ee 06b6d4 0891b2 0e7490 155e75 164e63 083344",
    sky: "f0f9ff e0f2fe bae6fd 7dd3fc 38bdf8 0ea5e9 0284c7 0369a1 075985 0c4a6e 082f49", blue: "eff6ff dbeafe bfdbfe 93c5fd 60a5fa 3b82f6 2563eb 1d4ed8 1e40af 1e3a8a 172554",
    indigo: "eef2ff e0e7ff c7d2fe a5b4fc 818cf8 6366f1 4f46e5 4338ca 3730a3 312e81 1e1b4b", violet: "f5f3ff ede9fe ddd6fe c4b5fd a78bfa 8b5cf6 7c3aed 6d28d9 5b21b6 4c1d95 2e1065",
    purple: "faf5ff f3e8ff e9d5ff d8b4fe c084fc a855f7 9333ea 7e22ce 6b21a8 581c87 3b0764", fuchsia: "fdf4ff fae8ff f5d0fe f0abfc e879f9 d946ef c026d3 a21caf 86198f 701a75 4a044e",
    pink: "fdf2f8 fce7f3 fbcfe8 f9a8d4 f472b6 ec4899 db2777 be185d 9d174d 831843 500724", rose: "fff1f2 ffe4e6 fecdd3 fda4af fb7185 f43f5e e11d48 be123c 9f1239 881337 4c0519",
  };
  var STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
  var PLAIN = { white: "#ffffff", black: "#000000", transparent: "transparent" };
  var SIZE = { xs: [12, 16], sm: [14, 20], base: [16, 24], md: [16, 24], lg: [18, 28], xl: [20, 28], "2xl": [24, 32], "3xl": [30, 36], "4xl": [36, 40], "5xl": [48, 48], "6xl": [60, 60], "7xl": [72, 72], "8xl": [96, 96], "9xl": [128, 128] };
  var WEIGHT = { thin: "100", extralight: "200", light: "300", normal: "400", medium: "500", semibold: "600", bold: "700", extrabold: "800", black: "900" };
  var ROUND = { none: 0, xs: 2, sm: 4, "": 6, md: 6, lg: 8, xl: 12, "2xl": 16, "3xl": 24, "4xl": 32, full: 9999 };
  var MAXW = { "3xs": 256, "2xs": 288, xs: 320, sm: 384, md: 448, lg: 512, xl: 576, "2xl": 672, "3xl": 768, "4xl": 896, "5xl": 1024, "6xl": 1152, "7xl": 1280 };
  var SHADOW = { "": [1, 3, 0.1, 2], sm: [1, 2, 0.05, 1], md: [4, 6, 0.1, 4], lg: [10, 15, 0.1, 8], xl: [20, 25, 0.1, 12], "2xl": [25, 50, 0.25, 16] };
  var FIXED = {
    flex: { display: "flex" }, hidden: { display: "none" }, block: { display: "flex" }, "inline-flex": { display: "flex" }, grid: { display: "flex", flexDirection: "row", flexWrap: "wrap" },
    "flex-1": { flex: 1 }, "flex-auto": { flexGrow: 1, flexShrink: 1, flexBasis: "auto" }, "flex-none": { flex: 0 }, "flex-initial": { flexGrow: 0, flexShrink: 1 },
    "flex-row": { flexDirection: "row" }, "flex-col": { flexDirection: "column" }, "flex-row-reverse": { flexDirection: "row-reverse" }, "flex-col-reverse": { flexDirection: "column-reverse" },
    "flex-wrap": { flexWrap: "wrap" }, "flex-nowrap": { flexWrap: "nowrap" }, grow: { flexGrow: 1 }, "flex-grow": { flexGrow: 1 }, "grow-0": { flexGrow: 0 }, "flex-grow-0": { flexGrow: 0 }, shrink: { flexShrink: 1 }, "flex-shrink": { flexShrink: 1 }, "shrink-0": { flexShrink: 0 }, "flex-shrink-0": { flexShrink: 0 },
    absolute: { position: "absolute" }, relative: { position: "relative" }, fixed: { position: "absolute" }, sticky: {}, "overflow-hidden": { overflow: "hidden" }, "overflow-visible": { overflow: "visible" }, truncate: { overflow: "hidden" },
    italic: { fontStyle: "italic" }, "not-italic": { fontStyle: "normal" }, underline: { textDecorationLine: "underline" }, "line-through": { textDecorationLine: "line-through" }, "no-underline": { textDecorationLine: "none" },
    uppercase: { textTransform: "uppercase" }, lowercase: { textTransform: "lowercase" }, capitalize: { textTransform: "capitalize" }, "normal-case": { textTransform: "none" },
    "text-left": { textAlign: "left" }, "text-center": { textAlign: "center" }, "text-right": { textAlign: "right" }, "text-justify": { textAlign: "justify" }, "tabular-nums": { fontVariant: ["tabular-nums"] },
    "object-cover": { resizeMode: "cover" }, "object-contain": { resizeMode: "contain" }, "object-fill": { resizeMode: "stretch" }, "object-center": {},
    "border-solid": { borderStyle: "solid" }, "border-dashed": { borderStyle: "dashed" }, "border-dotted": { borderStyle: "dotted" }, "aspect-square": { aspectRatio: 1 }, "aspect-video": { aspectRatio: 16 / 9 },
    "tracking-tighter": { letterSpacing: -0.8 }, "tracking-tight": { letterSpacing: -0.4 }, "tracking-normal": { letterSpacing: 0 }, "tracking-wide": { letterSpacing: 0.4 }, "tracking-wider": { letterSpacing: 0.8 }, "tracking-widest": { letterSpacing: 1.6 },
    "font-mono": { fontFamily: "monospace" }, "font-sans": {}, "font-serif": { fontFamily: "serif" }, "pointer-events-none": { pointerEvents: "none" }, "pointer-events-auto": { pointerEvents: "auto" }, "pointer-events-box-none": { pointerEvents: "box-none" },
  };
  var AXIS = { "": [""], x: ["Horizontal"], y: ["Vertical"], t: ["Top"], b: ["Bottom"], l: ["Left"], r: ["Right"], s: ["Start"], e: ["End"] };
  var ALIGN = { start: "flex-start", end: "flex-end", center: "center", between: "space-between", around: "space-around", evenly: "space-evenly", stretch: "stretch", baseline: "baseline", auto: "auto" };

  self.__wind = function (env) {
    var seen = {};
    var len = function (v, neg) {
      var n;
      if (v === undefined || v === "") return undefined;
      if (v === "px") n = 1;
      else if (v === "full") return neg ? "-100%" : "100%";
      else if (v === "auto") return "auto";
      else if (v === "screen") return "100%";
      else if (/^\d*\.?\d+$/.test(v)) n = Number(v) * 4;
      else if (/^\d+\/\d+$/.test(v)) { var f = v.split("/"); return (neg ? "-" : "") + Math.round(f[0] / f[1] * 1e6) / 1e4 + "%"; }
      else if (/^\[.*\]$/.test(v)) {
        var m = /^(-?\d*\.?\d+)(px|rem|em|%|vh|vw|pt)?$/.exec(v.slice(1, -1));
        if (!m) return undefined;
        if (m[2] === "%") return m[1] + "%";
        n = Number(m[1]) * (m[2] === "rem" || m[2] === "em" ? 16 : m[2] === "vw" ? env.width / 100 : m[2] === "vh" ? env.height / 100 : 1);
      } else return undefined;
      return neg ? -n : n;
    };
    var color = function (v, extra) {
      var p = /^(.+?)(?:\/(\[?[\d.]+%?\]?))?$/.exec(v), name = p[1], c;
      if (/^\[.*\]$/.test(name)) { c = name.slice(1, -1).replace(/_/g, " "); if (!/^(#|rgb|hsl|[a-z]+$)/i.test(c)) return undefined; }
      else if (extra && extra[name]) c = extra[name];
      else if (PLAIN[name]) c = PLAIN[name];
      else { var m = /^([a-z]+)-(\d+)$/.exec(name); if (m && HUES[m[1]] && STEPS.indexOf(Number(m[2])) >= 0) c = "#" + HUES[m[1]].split(" ")[STEPS.indexOf(Number(m[2]))]; }
      if (!c || !p[2]) return c;
      var a = parseFloat(p[2].replace("[", ""));
      if (!/^\[0?\./.test(p[2])) a = a / 100;
      if (/^#[0-9a-f]{3}$/i.test(c)) c = "#" + c.slice(1).replace(/./g, "$&$&");
      return /^#[0-9a-f]{6}$/i.test(c) ? "rgba(" + parseInt(c.slice(1, 3), 16) + "," + parseInt(c.slice(3, 5), 16) + "," + parseInt(c.slice(5, 7), 16) + "," + a + ")" : c;
    };
    var one = function (w, out, extra) {
      var neg = w.charAt(0) === "-";
      if (neg) w = w.slice(1);
      if (FIXED[w]) return Object.assign(out, FIXED[w]);
      var m, v;
      if ((m = /^(p|m)([xytblrse]?)-(.+)$/.exec(w))) { v = len(m[3], neg); if (v !== undefined) out[(m[1] === "p" ? "padding" : "margin") + AXIS[m[2]][0]] = v; return; }
      if ((m = /^gap-(?:(x|y)-)?(.+)$/.exec(w)) || (m = /^space-(x|y)-(.+)$/.exec(w))) { v = len(m[2]); if (v !== undefined) out[m[1] === "x" ? "columnGap" : m[1] === "y" ? "rowGap" : "gap"] = v; return; }
      if ((m = /^(min-w|min-h|max-w|max-h|w|h|size)-(.+)$/.exec(w))) {
        v = len(m[2]); if (v === undefined && MAXW[m[2]]) v = MAXW[m[2]]; if (m[2] === "none" || v === undefined) return;
        if (m[1] === "size") { out.width = out.height = v; return; }
        out[{ w: "width", h: "height", "min-w": "minWidth", "min-h": "minHeight", "max-w": "maxWidth", "max-h": "maxHeight" }[m[1]]] = v; return;
      }
      if ((m = /^(top|bottom|left|right|start|end)-(.+)$/.exec(w))) { v = len(m[2], neg); if (v !== undefined) out[m[1]] = v; return; }
      if ((m = /^inset-(?:(x|y)-)?(.+)$/.exec(w))) { v = len(m[2], neg); if (v === undefined) return; if (m[1] !== "x") out.top = out.bottom = v; if (m[1] !== "y") out.left = out.right = v; return; }
      if ((m = /^items-(.+)$/.exec(w))) { if (ALIGN[m[1]]) out.alignItems = ALIGN[m[1]]; return; }
      if ((m = /^justify-(.+)$/.exec(w))) { if (ALIGN[m[1]]) out.justifyContent = ALIGN[m[1]]; return; }
      if ((m = /^self-(.+)$/.exec(w))) { if (ALIGN[m[1]]) out.alignSelf = ALIGN[m[1]]; return; }
      if ((m = /^content-(.+)$/.exec(w))) { if (ALIGN[m[1]]) out.alignContent = ALIGN[m[1]]; return; }
      if ((m = /^bg-(.+)$/.exec(w))) { v = color(m[1], extra); if (v) out.backgroundColor = v; return; }
      if ((m = /^text-(.+)$/.exec(w))) {
        var sz = /^([^/]+)(?:\/(.+))?$/.exec(m[1]);
        if (SIZE[sz[1]]) { out.fontSize = SIZE[sz[1]][0]; out.lineHeight = sz[2] ? len(sz[2]) || SIZE[sz[1]][1] : SIZE[sz[1]][1]; return; }
        if (/^\[\d/.test(m[1])) { v = len(m[1]); if (v !== undefined) out.fontSize = v; return; }
        v = color(m[1], extra); if (v) out.color = v; return;
      }
      if ((m = /^font-(.+)$/.exec(w))) { if (WEIGHT[m[1]]) out.fontWeight = WEIGHT[m[1]]; else if (/^\[/.test(m[1])) out.fontFamily = m[1].slice(1, -1).replace(/_/g, " "); return; }
      if ((m = /^leading-(.+)$/.exec(w))) { var L = { none: 1, tight: 1.25, snug: 1.375, normal: 1.5, relaxed: 1.625, loose: 2 }[m[1]]; if (L) out.__lead = L; else { v = len(m[1]); if (v !== undefined) out.lineHeight = v; } return; }
      if ((m = /^tracking-(\[.+\])$/.exec(w))) { v = len(m[1]); if (v !== undefined) out.letterSpacing = v; return; }
      if ((m = /^rounded(?:-(t|b|l|r|tl|tr|bl|br))?(?:-(.+))?$/.exec(w))) {
        v = ROUND[m[2] || ""]; if (v === undefined) v = len(m[2]); if (v === undefined) return;
        var c = { t: ["TopLeft", "TopRight"], b: ["BottomLeft", "BottomRight"], l: ["TopLeft", "BottomLeft"], r: ["TopRight", "BottomRight"], tl: ["TopLeft"], tr: ["TopRight"], bl: ["BottomLeft"], br: ["BottomRight"] }[m[1]] || [""];
        c.forEach(function (x) { out["border" + x + "Radius"] = v; }); return;
      }
      if ((m = /^border(?:-([xytblr]))?(?:-(.+))?$/.exec(w))) {
        var sides = { x: ["Left", "Right"], y: ["Top", "Bottom"], t: ["Top"], b: ["Bottom"], l: ["Left"], r: ["Right"] }[m[1]] || [""];
        if (!m[2] || /^\d+$/.test(m[2]) || /^\[\d/.test(m[2])) { v = !m[2] ? 1 : /^\d+$/.test(m[2]) ? Number(m[2]) : len(m[2]); sides.forEach(function (s) { out["border" + s + "Width"] = v; }); if (!out.borderColor) out.borderColor = (extra && extra.border) || (env.dark ? "#374151" : "#e5e7eb"); return; }
        v = color(m[2], extra); if (v) sides.forEach(function (s) { out["border" + s + "Color"] = v; }); return;
      }
      if ((m = /^opacity-(.+)$/.exec(w))) { v = /^\[/.test(m[1]) ? parseFloat(m[1].slice(1)) : Number(m[1]) / 100; if (v === v) out.opacity = v; return; }
      if ((m = /^z-(\d+|\[\d+\])$/.exec(w))) { out.zIndex = parseInt(m[1].replace("[", ""), 10); return; }
      if ((m = /^shadow(?:-(.+))?$/.exec(w))) { var S = SHADOW[m[1] || ""]; if (S) Object.assign(out, { shadowColor: "#000", shadowOffset: { width: 0, height: S[0] }, shadowRadius: S[1] / 2, shadowOpacity: S[2], elevation: S[3] }); else if (m[1] === "none") out.shadowOpacity = 0; return; }
      if ((m = /^(rotate|scale|scale-x|scale-y|translate-x|translate-y)-(.+)$/.exec(w))) {
        var t = out.transform || (out.transform = []), n = parseFloat(m[2].replace("[", "")) * (neg ? -1 : 1);
        if (m[1] === "rotate") t.push({ rotate: n + "deg" }); else if (/^scale/.test(m[1])) { var a = {}; a[m[1] === "scale" ? "scale" : m[1] === "scale-x" ? "scaleX" : "scaleY"] = n / 100; t.push(a); }
        else { v = len(m[2], neg); if (v !== undefined) t.push(m[1] === "translate-x" ? { translateX: v } : { translateY: v }); }
        return;
      }
      if ((m = /^aspect-\[(\d+)\/(\d+)\]$/.exec(w))) { out.aspectRatio = m[1] / m[2]; return; }
      if ((m = /^basis-(.+)$/.exec(w))) { v = len(m[1]); if (v !== undefined) out.flexBasis = v; return; }
    };
    var WIDE = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 };
    var on = function (when) {
      if (when === "dark") return env.dark;
      if (when === "light") return !env.dark;
      if (WIDE[when]) return env.width >= WIDE[when];
      if (when === "native" || when === env.os) return true;
      if (when === "rtl") return env.rtl;
      if (when === "ltr") return !env.rtl;
      return false; // hover:, web:, active: and the like
    };
    return function (words, extra) {
      words = String(words || "");
      if (!extra && seen[words]) return seen[words];
      var plain = [], later = [];
      words.split(/\s+/).forEach(function (w) {
        if (!w) return;
        w = w.replace(/^!|!$/g, "");
        var parts = w.split(/:(?![^\[]*\])/), last = parts.pop();
        if (!parts.length) plain.push(last);
        else if (parts.every(on)) later.push(last);
      });
      var out = {};
      plain.concat(later).forEach(function (w) { one(w.replace(/^!/, ""), out, extra); });
      if (out.__lead) { out.lineHeight = Math.round((out.fontSize || 16) * out.__lead); delete out.__lead; }
      if (!extra) seen[words] = out;
      return out;
    };
  };
})();
`;

/** Colours a project adds to Tailwind: @theme { --color-brand: #f00 } and tailwind.config's colors. */
export function windColors(files) {
  const out = {};
  const add = (k, v) => /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\)|hsla?\([\d\s.,%/deg]+\))$/i.test(v) && /^[\w-]{1,60}$/.test(k) && Object.keys(out).length < 300 && !out[k] && (out[k] = v);
  for (const f of files) {
    const text = String(f.text || "");
    const vars = {};
    if (/\.css$/i.test(f.name)) {
      const light = text.replace(/\.dark[^{]*\{[^}]*\}/g, "");
      for (const m of light.matchAll(/--([\w-]+)\s*:\s*([^;}]+)[;}]/g)) if (!vars[m[1]]) vars[m[1]] = m[2].trim();
      const read = (v, n = 0) => {
        const r = /^var\(--([\w-]+)\)$/.exec(v);
        if (r && vars[r[1]] && n < 6) return read(vars[r[1]], n + 1);
        const h = /^([\d.]+)(?:deg)?\s+([\d.]+)%\s+([\d.]+)%$/.exec(v);
        const w = r || h ? null : /^hsl\(var\(--([\w-]+)\)\)$/.exec(v);
        if (w && vars[w[1]]) return read(vars[w[1]], n + 1);
        return h ? `hsl(${h[1]}, ${h[2]}%, ${h[3]}%)` : v;
      };
      for (const [k, v] of Object.entries(vars)) add(k.replace(/^color-/, ""), read(v));
    } else if (/tailwind\.config\.[cm]?[jt]s$/.test(f.name)) {
      const at = text.indexOf("colors");
      if (at < 0) continue;
      const stack = [];
      for (const m of text.slice(text.indexOf("{", at) + 1).matchAll(/(["']?)([\w-]+)\1\s*:\s*(?:(\{)|(["'])([^"']+)\4)|(\})/g)) {
        if (m[6]) {
          if (!stack.length) break;
          stack.pop();
        } else if (m[3]) stack.push(m[2]);
        else add([...stack, m[2]].filter((x) => x !== "DEFAULT").join("-"), m[5]);
      }
    }
  }
  return out;
}
