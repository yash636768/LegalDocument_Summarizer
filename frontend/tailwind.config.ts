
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
        "bbox-pulse":    "bboxPulse 1.8s ease-in-out infinite",
        "fade-in-up":    "fadeInUp 0.4s ease-out both",
        "fade-in":       "fadeIn 0.3s ease-out both",
        "scale-in":      "scaleIn 0.25s ease-out both",
        "shimmer":       "shimmer 1.8s infinite linear",
        "spin-slow":     "spinSlow 2s linear infinite",
        "counter-up":    "counterUp 0.5s ease-out both",
        "border-pulse":  "borderPulse 1.4s ease-in-out infinite",
      },
      keyframes: {
        bboxPulse: {
          "0%, 100%": { opacity: "0.88", strokeWidth: "0.004" },
          "50%": { opacity: "0.38", strokeWidth: "0.008" },
        },
        fadeInUp: {
          from: { opacity: "0", transform: "translateY(16px)" },
          to:   { opacity: "1", transform: "translateY(0)" },
        },
        fadeIn: {
          from: { opacity: "0" },
          to:   { opacity: "1" },
        },
        scaleIn: {
          from: { opacity: "0", transform: "scale(0.95)" },
          to:   { opacity: "1", transform: "scale(1)" },
        },
        shimmer: {
          from: { backgroundPosition: "-200% 0" },
          to:   { backgroundPosition:  "200% 0" },
        },
        spinSlow: { to: { transform: "rotate(360deg)" } },
        counterUp: {
          from: { opacity: "0", transform: "translateY(8px)" },
          to:   { opacity: "1", transform: "translateY(0)" },
        },
        borderPulse: {
          "0%,100%": { borderColor: "rgba(217,119,6,0.4)" },
          "50%":     { borderColor: "rgba(217,119,6,1)" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
