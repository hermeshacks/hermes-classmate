import type { Config } from "tailwindcss";

/**
 * Neo-Brutalism design tokens for the Classroom Intelligence Platform.
 * Thick black borders, hard offset shadows, flat playful colors, big type.
 * Reused across the landing page AND the teacher/student app.
 */
const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: "#FFF9EF", // page background
        ink: "#111111", // borders + text
        brand: {
          yellow: "#FFD84D",
          pink: "#FF8FCF",
          blue: "#7EC8FF",
          mint: "#8CE0B4",
          orange: "#FF9F5A",
          purple: "#C4A5FF",
          lime: "#D6F26B",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        body: ["var(--font-body)", "system-ui", "sans-serif"],
      },
      borderWidth: {
        3: "3px",
        5: "5px",
      },
      boxShadow: {
        // Hard offset "sticker" shadows — no blur.
        neo: "4px 4px 0 0 #111111",
        "neo-md": "6px 6px 0 0 #111111",
        "neo-lg": "8px 8px 0 0 #111111",
        "neo-xl": "12px 12px 0 0 #111111",
        "neo-hover": "10px 10px 0 0 #111111",
      },
      borderRadius: {
        neo: "14px",
        "neo-lg": "22px",
      },
      keyframes: {
        wiggle: {
          "0%,100%": { transform: "rotate(-1.5deg)" },
          "50%": { transform: "rotate(1.5deg)" },
        },
        float: {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-12px)" },
        },
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
      },
      animation: {
        wiggle: "wiggle 0.4s ease-in-out",
        float: "float 5s ease-in-out infinite",
        marquee: "marquee 24s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
