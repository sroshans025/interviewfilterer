/** @type {import('tailwindcss').Config} */
// Design language: "recruiter's desk" — warm paper, ink type, forest-green brand,
// a yellow highlighter for marks, serif display type and hairline rules.
module.exports = {
  content: ["./src/**/*.{js,jsx}", "./templates/**/*.html"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["'IBM Plex Sans'", "system-ui", "-apple-system", "'Segoe UI'", "sans-serif"],
        display: ["'Fraunces Variable'", "Georgia", "'Times New Roman'", "serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      colors: {
        brand: {
          50: "#eef5f0", 100: "#d9eadf", 200: "#b3d4bf", 300: "#84b897", 400: "#529870", 500: "#2f7d52",
          600: "#1f6b43", 700: "#195737", 800: "#16462e", 900: "#123a26", 950: "#0a2116",
        },
        ink: {
          50: "#f6f4ef", 100: "#eeebe4", 200: "#e1ddd3", 300: "#cac4b8", 400: "#a29b8e", 500: "#77716a",
          600: "#57524c", 700: "#403c37", 800: "#2b2824", 850: "#22201d", 900: "#1a1816", 950: "#12110f",
        },
        marker: { DEFAULT: "#ffe17a", strong: "#ffd43b" },
        pen: "#c92a2a",
      },
      borderRadius: {
        md: "5px",
        lg: "6px",
        xl: "8px",
        "2xl": "10px",
      },
      boxShadow: {
        card: "0 1px 0 rgba(26,24,22,0.04)",
        pop: "0 10px 30px -12px rgba(26,24,22,0.25), 0 2px 6px -2px rgba(26,24,22,0.08)",
        paper: "0 1px 2px rgba(26,24,22,0.06), 0 12px 32px -16px rgba(26,24,22,0.22)",
      },
      keyframes: {
        "fade-in": { from: { opacity: 0, transform: "translateY(4px)" }, to: { opacity: 1, transform: "none" } },
        "slide-in": { from: { transform: "translateX(24px)", opacity: 0 }, to: { transform: "none", opacity: 1 } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        draw: { from: { strokeDashoffset: "var(--len, 400)" }, to: { strokeDashoffset: "0" } },
        sweep: { from: { backgroundSize: "0% 100%" }, to: { backgroundSize: "100% 100%" } },
      },
      animation: {
        "fade-in": "fade-in .18s ease-out both",
        "slide-in": "slide-in .22s cubic-bezier(.2,.8,.2,1) both",
        draw: "draw .9s cubic-bezier(.6,0,.3,1) .5s both",
        sweep: "sweep .7s cubic-bezier(.6,0,.3,1) both",
      },
    },
  },
  plugins: [],
};
