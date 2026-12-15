import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        terminal: {
          bg: "#0B0F17",
          surface: "#121826",
          border: "#1F2937",
        },
      },
    },
  },
  plugins: [],
};

export default config;
