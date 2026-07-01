/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        mono: ["'JetBrains Mono'", "'Fira Code'", "Consolas", "monospace"],
      },
      colors: {
        jarvis: {
          green: "#4ade80",
          dim:   "#166534",
          bg:    "#030712",
          panel: "#0f172a",
        },
      },
    },
  },
  plugins: [],
};
