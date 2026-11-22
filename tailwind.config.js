/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Ported from web_odos's `app/globals.css`, which is the Vendor
        // Dashboard's token layer, so the two surfaces read as one product.
        // The NAMES are deliberately unchanged: 236 usages of `accent`, 66 of
        // `shadow-*` and 37 of `rounded-card` already exist across 29 pages,
        // and repointing the token moves all of them at once. Renaming would
        // mean editing every page to achieve the same result.
        //
        // Each value below names the web_odos custom property it mirrors. When
        // that file changes, change these — they are a copy, not a coincidence,
        // because the two apps are separate builds on different Tailwind
        // majors and cannot share a stylesheet.
        canvas: "#fbfaf7", // --background
        surface: "#ffffff", // --surface
        surfaceMuted: "#f3f1ea", // --surface-muted
        line: "#e8e4da", // --line
        lineSoft: "#f1ede3", // between --line and --surface-muted
        panel: "#ffffff",
        panelMuted: "#f3f1ea",
        borderSubtle: "#e8e4da",

        ink: "#16140f", // --foreground
        ink2: "#413d35", // --foreground lightened toward --muted
        textStrong: "#16140f", // --foreground
        textMuted: "#6b675e", // --muted
        textSubtle: "#8a8578",

        // The active nav item is tinted with the accent on the Vendor
        // Dashboard rather than shaded grey, which is most of why the two
        // sidebars used to feel like different products.
        navSelected: "#fdebe3", // --accent-soft
        navHover: "#f3f1ea", // --surface-muted

        accent: "#cf4310", // --accent
        accentSoft: "#fdebe3", // --accent-soft
        accentForeground: "#ffffff", // --accent-foreground

        success: { DEFAULT: "#1f7a4d", soft: "#e3f4ea", text: "#1a6741" },
        warning: { DEFAULT: "#8a5a00", soft: "#fbf0d6", text: "#704900" },
        danger: { DEFAULT: "#b3261e", soft: "#fbe6e4", text: "#8f1e17" },
        info: { DEFAULT: "#cf4310", soft: "#fdebe3" },
        neutral: "#8a8578",
        neutralBadge: { DEFAULT: "#6b675e", soft: "#f3f1ea" },
      },
      fontFamily: {
        // Montserrat, matching the Vendor Dashboard (web_odos loads it through
        // next/font; here it comes from the stylesheet link in index.html).
        sans: [
          "Montserrat",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif",
        ],
        display: ["Montserrat", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        // The Vendor Dashboard's scale: rounded-xl on inputs and nav items,
        // rounded-2xl on cards, rounded-3xl on modals. These three names are
        // used 37 times between them, so repointing them is what turns the
        // squared-off tool look back into the softer product look everywhere at
        // once. Buttons are a separate case — see components/ui/Button.tsx.
        control: "0.75rem", // rounded-xl
        card: "1rem", // rounded-2xl
        panel: "1.5rem", // rounded-3xl
      },
      boxShadow: {
        // Previously all three resolved to "none", on the old brief's "1px
        // borders only" rule. The Vendor Dashboard does use elevation, so these
        // paint again — and every existing `shadow-card` call site starts
        // working without being touched.
        card: "0 1px 2px 0 rgb(22 20 15 / 0.04)",
        "nav-active": "0 1px 2px 0 rgb(207 67 16 / 0.10)",
        soft: "0 10px 30px -12px rgb(22 20 15 / 0.12)",
      },
      keyframes: {
        fadeUp: {
          "0%": { opacity: "0", transform: "translateY(10px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        pulseSoft: {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.72" },
        },
        drift: {
          "0%, 100%": { transform: "translate(0, 0)" },
          "50%": { transform: "translate(-16px, 18px)" },
        },
        fillBar: {
          "0%": { width: "0%" },
          "100%": { width: "var(--fill-to, 100%)" },
        },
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
