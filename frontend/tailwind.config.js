/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Geist"', "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ['"Geist Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      colors: {
        civic: {
          navy: "#0F2544",
          ink: "#0B192E",
          blue: "#1D4ED8",
          blueHover: "#1E40AF",
          sky: "#EFF6FF",
          slate: "#475569",
          canvas: "#F6F8FB",
          surface: "#FFFFFF",
          subtle: "#F1F5F9",
          border: "#E2E8F0",
        },
      },
      boxShadow: {
        card: "0 1px 2px 0 rgba(15, 37, 68, 0.04), 0 4px 12px -2px rgba(15, 37, 68, 0.05)",
        elevated: "0 8px 24px -4px rgba(15, 37, 68, 0.08), 0 2px 6px -1px rgba(15, 37, 68, 0.04)",
        floating: "0 12px 32px -6px rgba(15, 37, 68, 0.10), 0 2px 8px -2px rgba(15, 37, 68, 0.05)",
      },
      transitionTimingFunction: {
        civic: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      transitionDuration: {
        civic: "500ms",
        hover: "300ms",
      },
    },
  },
  plugins: [],
};
