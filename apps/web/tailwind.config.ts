import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Trading-terminal / mission-control palette. Near-black ground,
        // amber for urgency/attention (countdown, live badges), teal for
        // data/technical accents (addresses, hashes, chain reads).
        ink: {
          950: "#05070a",
          900: "#0a0e14",
          850: "#0e131b",
          800: "#131a24",
          700: "#1b2430",
          600: "#26313f",
          500: "#374759",
          400: "#5a6f85",
          300: "#8a9bb0",
          200: "#c2ced9",
          100: "#e7ecf1",
        },
        amber: {
          400: "#ffb84d",
          500: "#ff9f1c",
          600: "#e8830a",
        },
        teal: {
          300: "#7fe7d6",
          400: "#4fd6c0",
          500: "#22bfa6",
          600: "#189c87",
        },
        up: "#34d399",
        down: "#f87171",
      },
      fontFamily: {
        display: ["Georgia", "Cambria", "Times New Roman", "serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
        sans: ["-apple-system", "BlinkMacSystemFont", "Segoe UI", "Inter", "sans-serif"],
      },
      boxShadow: {
        panel: "0 0 0 1px rgba(255,255,255,0.04), 0 8px 24px rgba(0,0,0,0.4)",
      },
    },
  },
  plugins: [],
};

export default config;
