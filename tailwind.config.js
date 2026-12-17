/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Sampled from the Figma redesign (file 219Xrdm4…, page "ODOS Admin ·
        // Redesign"). The palette is Tailwind's warm `stone` ramp plus one
        // orange, which is why the greys read warm rather than blue.
        //
        // The NAMES are deliberately unchanged from the previous theme: 236
        // usages of `accent`, 66 of `shadow-*` and 37 of `rounded-card` exist
        // across 29 pages, and repointing a token moves all of them at once.
        // Renaming would mean editing every page to achieve the same result.
        canvas: "#f5f5f4", // page ground — stone-100
        surface: "#ffffff", // cards, tables, panels
        surfaceMuted: "#fafaf9", // table header, inset rows — stone-50
        line: "#eaeae8", // container borders, header rules
        lineSoft: "#f1f1f0", // row dividers
        panel: "#ffffff",
        panelMuted: "#fafaf9",
        borderSubtle: "#eaeae8",

        ink: "#141414", // text, chart marks, primary surfaces
        ink2: "#4b4b4b", // secondary body
        textStrong: "#141414",
        textMuted: "#6b6b66", // captions, column headers — 4.6:1 on surface
        textSubtle: "#8f8f88",

        // The sidebar is dark in this design, so it needs its own ramp rather
        // than borrowing the page's. Kept as named tokens so the shell is the
        // only place that knows the sidebar is dark.
        sidebar: "#141414",
        sidebarHover: "#1f1f1f",
        sidebarActive: "#262626",
        sidebarText: "#a3a3a0",
        sidebarLabel: "#70706c",
        sidebarLine: "#262626",

        // "Orange only for the main action" — read-me-first, design principles.
        accent: "#d9481c",
        accentSoft: "#fdece6",
        accentForeground: "#ffffff",

        success: { DEFAULT: "#2f7d55", soft: "#e8f3ec", text: "#1f6442" },
        warning: { DEFAULT: "#b4690e", soft: "#fbf1e0", text: "#8a4f08" },
        danger: { DEFAULT: "#c44538", soft: "#fbe9e7", text: "#9d3329" },
        info: { DEFAULT: "#d9481c", soft: "#fdece6" },
        neutral: "#8f8f88",
        neutralBadge: { DEFAULT: "#6b6b66", soft: "#f5f5f4" },
      },
      fontFamily: {
        // IBM Plex, per the design principles: "Plain type (IBM Plex), thin
        // lines, orange only for the main action."
        sans: [
          "IBM Plex Sans",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "sans-serif",
        ],
        display: ["IBM Plex Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      fontSize: {
        // The frames use a compact scale: 13px body, 12px column headers.
        // Named so pages stop hand-picking `text-[13px]` one at a time.
        micro: ["11px", { lineHeight: "14px" }],
        label: ["12px", { lineHeight: "16px" }],
        body: ["13px", { lineHeight: "17px" }],
        control: ["13px", { lineHeight: "16px" }],
        section: ["14px", { lineHeight: "17px" }],
        kpi: ["20px", { lineHeight: "23px", letterSpacing: "-0.01em" }],
        queue: ["22px", { lineHeight: "26px", letterSpacing: "-0.01em" }],
        h1: ["24px", { lineHeight: "29px", letterSpacing: "-0.015em" }],
      },
      spacing: {
        sidebar: "232px", // frame-measured
        topbar: "55px",
        gutter: "28px", // Main content inset
      },
      borderRadius: {
        control: "6px", // inputs, buttons, nav items
        card: "8px", // containers
        panel: "12px", // modals
      },
      boxShadow: {
        // "Thin lines" — the design draws containers with 1px borders, not
        // elevation. These resolve to none so the 66 existing `shadow-card`
        // call sites stop painting without being edited.
        card: "none",
        "nav-active": "none",
        soft: "0 12px 32px -16px rgb(20 20 20 / 0.18)", // modals only
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        pulseSoft: { "0%, 100%": { opacity: "1" }, "50%": { opacity: "0.72" } },
        drift: {
          "0%, 100%": { transform: "translate(0, 0)" },
          "50%": { transform: "translate(-16px, 18px)" },
        },
        fillBar: { "0%": { width: "0%" }, "100%": { width: "var(--fill-to, 100%)" } },
      },
      animation: {
        "fade-up": "fadeUp 0.45s ease-out forwards",
        "fade-in": "fadeIn 0.35s ease-out forwards",
        "pulse-soft": "pulseSoft 2.4s ease-in-out infinite",
        drift: "drift 14s ease-in-out infinite",
        "fill-bar": "fillBar 1.1s 0.3s cubic-bezier(0.16,1,0.3,1) both",
      },
    },
  },
  plugins: [],
};
