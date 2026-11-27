/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx}", "./templates/**/*.html"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ["'Inter Variable'", "Inter", "system-ui", "-apple-system", "'Segoe UI'", "sans-serif"],
        mono: ["'JetBrains Mono Variable'", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      colors: {
        brand: {
          50: "#eef4ff", 100: "#dbe6fe", 200: "#bfd3fe", 300: "#93b4fd", 400: "#6090fa",
          500: "#3b6cf6", 600: "#2552eb", 700: "#1d40d8", 800: "#1e36af", 900: "#1e338a", 950: "#172154",
        },
        ink: {
          50: "#f7f8fa", 100: "#eef0f4", 200: "#e1e5eb", 300: "#c9cfd8", 400: "#9aa3b2", 500: "#6b7585",
          600: "#4d5666", 700: "#384050", 800: "#232a36", 850: "#1a2029", 900: "#12161d", 950: "#0b0e13",
        },
      },
      boxShadow: {
        card: "0 1px 2px rgba(16,24,40,.04), 0 1px 3px rgba(16,24,40,.06)",
        pop: "0 12px 32px -8px rgba(16,24,40,.18), 0 4px 8px -4px rgba(16,24,40,.08)",
      },
      keyframes: {
        "fade-in": { from: { opacity: 0, transform: "translateY(4px)" }, to: { opacity: 1, transform: "none" } },
        "slide-in": { from: { transform: "translateX(24px)", opacity: 0 }, to: { transform: "none", opacity: 1 } },
        shimmer: { "100%": { transform: "translateX(100%)" } },
        float: { "0%, 100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-10px)" } },
      },
      animation: {
        "fade-in": "fade-in .18s ease-out both",
        "slide-in": "slide-in .22s cubic-bezier(.2,.8,.2,1) both",
        float: "float 6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
