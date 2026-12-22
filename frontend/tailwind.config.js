/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        civic: {
          navy: "#0F2544",
          blue: "#1D4ED8",
          sky: "#EFF6FF",
          slate: "#475569",
        },
      },
    },
  },
  plugins: [],
};
