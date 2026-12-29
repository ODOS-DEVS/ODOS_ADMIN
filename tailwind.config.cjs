// CommonJS on purpose: on Node 20.19+ Tailwind loads an ESM config through
// require(esm), which it cannot evict from cache, so edits to an ESM config
// are ignored until the dev server restarts. A .cjs config reloads on save.
const tokens = require("./src/theme/tokens.json");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // "The market office": a near-neutral stone canvas, white working
        // sheets, warm dark ink, and ODOS orange reserved for "act here"
        // (primary button, active nav marker, focus, unread markers).
        // Values live in src/theme/tokens.json — the one source of truth that
        // the MUI theme, chart palette and CSS variables also read from.
        ...tokens.color,
        // Legacy aliases kept so existing class names keep resolving.
        panel: tokens.color.surface,
        panelMuted: tokens.color.surfaceMuted,
        borderSubtle: tokens.color.line,
        textStrong: tokens.color.ink,
        // Chart series, for the rare non-SVG data mark (bars drawn with divs).
        series: Object.fromEntries(tokens.chart.categorical.map((value, index) => [index + 1, value])),
      },
      fontFamily: {
        // Montserrat throughout, the same as the website. Titles and key figures
        // differ by size and weight; reference IDs are in the system's fixed-width face.
        sans: ["Montserrat", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Montserrat", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      borderRadius: {
        // Smooth, tiered corners: chips 6 · controls 8 · containers 12 ·
        // overlays 16. Repointing these names moves every ad-hoc usage.
        DEFAULT: "6px",
        sm: "4px",
        md: "6px",
        lg: "8px",
        xl: "10px",
        "2xl": "12px",
        "3xl": "16px",
        chip: "6px",
        control: "8px",
        card: "12px",
        panel: "16px",
      },
      boxShadow: {
        // In-flow containers use borders. Only floating layers get elevation.
        card: "none",
        "nav-active": "none",
        soft: "0 12px 32px -8px rgb(29 28 25 / 0.18), 0 0 0 1px rgb(29 28 25 / 0.06)",
        overlay: "0 12px 32px -8px rgb(29 28 25 / 0.18), 0 0 0 1px rgb(29 28 25 / 0.06)",
      },
      keyframes: {
        // Entrance motion is gone. fadeUp resolves instantly to visible so any
        // leftover `animate-fade-up opacity-0` element still shows.
        fadeUp: { "0%, 100%": { opacity: "1", transform: "none" } },
        fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        pulseSoft: { "0%, 100%": { opacity: "1" } },
        drift: { "0%, 100%": { transform: "none" } },
        fillBar: { "0%, 100%": { width: "var(--fill-to, 100%)" } },
        sheetIn: { "0%": { opacity: "0", transform: "scale(.98)" }, "100%": { opacity: "1", transform: "none" } },
        drawerIn: { "0%": { transform: "translateX(16px)", opacity: "0" }, "100%": { transform: "none", opacity: "1" } },
      },
      animation: {
        "fade-up": "fadeUp 1ms linear forwards",
        "fade-in": "fadeIn 120ms ease-out forwards",
        "pulse-soft": "none",
        drift: "none",
        "fill-bar": "fillBar 1ms linear both",
        "sheet-in": "sheetIn 160ms cubic-bezier(.23,1,.32,1) both",
        "drawer-in": "drawerIn 200ms cubic-bezier(.23,1,.32,1) both",
      },
    },
  },
  plugins: [],
};
