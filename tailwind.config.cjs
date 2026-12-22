// CommonJS on purpose: on Node 20.19+ Tailwind loads an ESM config through
// require(esm), which it cannot evict from cache, so edits to an ESM config
// are ignored until the dev server restarts. A .cjs config reloads on save.
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // "The market office": a near-neutral stone canvas, white working
        // sheets, warm dark ink, and ODOS orange reserved for "act here"
        // (primary button, active nav marker, focus, unread markers).
        canvas: "#f3f3f1",
        surface: "#ffffff",
        surfaceMuted: "#f8f8f6",
        line: "#dddbd5",
        lineSoft: "#ebeae6",
        lineStrong: "#cfccc5",
        panel: "#ffffff",
        panelMuted: "#f8f8f6",
        borderSubtle: "#dddbd5",

        ink: "#1d1c19",
        ink2: "#45433d",
        textStrong: "#1d1c19",
        textMuted: "#67645c",
        textSubtle: "#8a867d",

        navSelected: "#e6e5e0",
        navHover: "#ecebe7",

        accent: "#c23d0e", // ODOS brand orange (AA on white)
        accentHover: "#a8330b",
        accentSoft: "#fbeee7",
        accentForeground: "#ffffff",

        success: { DEFAULT: "#1f7a4d", soft: "#eaf4ee", text: "#1a6741" },
        warning: { DEFAULT: "#c27c0e", soft: "#fbf3e3", text: "#8a5300" },
        danger: { DEFAULT: "#c8372d", soft: "#fbecea", text: "#a8261d" },
        info: { DEFAULT: "#2f6fae", soft: "#eaf1f8", text: "#235f96" },
        neutral: "#a19d94",
        neutralBadge: { DEFAULT: "#67645c", soft: "#ecebe7" },
      },
      fontFamily: {
        // Lora for the voice of the product (wordmark, titles, section
        // headings, key figures); Plex Sans for dense working UI; Plex Mono
        // for real reference IDs only.
        sans: ['"IBM Plex Sans"', "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        display: ["Lora", "Georgia", '"Times New Roman"', "serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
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
