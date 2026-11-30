import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#21865B",
          hover: "#145C43",
          secondary: "#2E9B6C",
          accent: "#36A875",
          mint: "#EBF7F0",
        },
        surface: {
          main: "#F7F8FA",
          secondary: "#F2F4F7",
          card: "#FFFFFF",
        },
        ink: {
          primary: "#1E293B",
          secondary: "#475569",
          muted: "#94A3B8",
        },
        line: {
          DEFAULT: "#E2E8F0",
          subtle: "#EDF1F5",
        },
        safe: "#21865B",
        limit: "#D99A32",
        avoid: "#D9534F",
        info: "#4385B8",
      },
      fontFamily: {
        sans: ["Inter", "Noto Sans", "Noto Sans Telugu", "system-ui", "sans-serif"],
        body: ["Inter", "Noto Sans", "Noto Sans Telugu", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
