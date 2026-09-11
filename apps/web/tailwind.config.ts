import type { Config } from "tailwindcss";

// Design tokens live as CSS custom properties (app/globals.css) — a single
// committed dark palette, not a light/dark switch — exposed here as ordinary
// Tailwind color utilities via `rgb(var(--x) / <alpha-value>)`, which keeps
// opacity modifiers (`bg-accent/10`) working normally.
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--color-canvas) / <alpha-value>)",
        surface: "rgb(var(--color-surface) / <alpha-value>)",
        surface2: "rgb(var(--color-surface-2) / <alpha-value>)",
        line: "rgb(var(--color-line) / <alpha-value>)",
        line2: "rgb(var(--color-line-2) / <alpha-value>)",
        // Alias for the same token: `border-line-2` (with the hyphen) is the
        // form used throughout the app, but Tailwind only generates a real
        // utility for the exact config key ("line2"). Without this alias,
        // `border-line-2` silently fell back to Tailwind preflight's default
        // border color (gray-200) instead of our dark theme's line-2 — a
        // real bug found by checking computed styles, not a style choice.
        "line-2": "rgb(var(--color-line-2) / <alpha-value>)",
        ink: {
          DEFAULT: "rgb(var(--color-ink) / <alpha-value>)",
          muted: "rgb(var(--color-ink-muted) / <alpha-value>)",
          faint: "rgb(var(--color-ink-faint) / <alpha-value>)",
        },
        accent: "rgb(var(--color-accent) / <alpha-value>)",
        live: "rgb(var(--color-live) / <alpha-value>)",
        up: "rgb(var(--color-up) / <alpha-value>)",
        down: "rgb(var(--color-down) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-geist-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      fontSize: {
        "2xs": ["0.6875rem", { lineHeight: "1rem", letterSpacing: "0.02em" }],
      },
      boxShadow: {
        card: "0 1px 2px rgba(0, 0, 0, 0.3), 0 1px 1px rgba(0, 0, 0, 0.2)",
        raised: "0 8px 24px -6px rgba(0, 0, 0, 0.5), 0 2px 4px rgba(0, 0, 0, 0.3)",
      },
      borderRadius: {
        card: "1.25rem",
        pill: "999px",
      },
    },
  },
  plugins: [],
};

export default config;
