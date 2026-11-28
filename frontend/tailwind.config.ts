
import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Segoe UI"', "Inter", "system-ui", "-apple-system", "sans-serif"],
        serif: ['"Georgia"', '"Cambria"', '"Times New Roman"', "serif"],
        mono: ['"Cascadia Code"', '"Consolas"', "ui-monospace", "monospace"],
      },
      colors: {
        paper: "#F6F5F1",
        ink: "#18181B",
        hairline: "#E7E5E0",
      },
      animation: {
        "bbox-pulse": "bboxPulse 1.8s ease-in-out infinite",
      },
      keyframes: {
        bboxPulse: {
          "0%, 100%": { opacity: "0.88", strokeWidth: "0.004" },
          "50%": { opacity: "0.38", strokeWidth: "0.008" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
