/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        canvas: "#f7f4ee",
        surface: "#FFFDF7",
        "surface-subtle": "#faf8f3",
        ink: "#000000",
        accent: "#ccff00",
        "accent-hover": "#b8eb00",
        "accent-soft": "#ecff96",
        warning: "#fde047",
        danger: "#ff6b6b",
        "danger-hover": "#ff5252",
        "danger-text": "#e32929",
        emerald: "#10b981",
        sky: "#7dd3fc",
        "team-1": "#e8f4fd",
        "team-2": "#fef7c3",
        divider: "#e5e5e0",
      },
      fontFamily: {
        sans: ["PlusJakartaSans_600SemiBold"],
        "sans-bold": ["PlusJakartaSans_700Bold"],
        "sans-extrabold": ["PlusJakartaSans_800ExtraBold"],
        display: ["BarlowCondensed_800ExtraBold"],
        "display-black": ["BarlowCondensed_900Black"],
        mono: ["JetBrainsMono_700Bold"],
        "mono-extrabold": ["JetBrainsMono_800ExtraBold"],
      },
    },
  },
  plugins: [],
};
