import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        safe:   "#16a34a",
        limit:  "#d97706",
        avoid:  "#dc2626",
        brand:  "#f97316",
      },
      fontFamily: { body: ["Noto Sans", "sans-serif"] },
    },
  },
  plugins: [],
};
export default config;
