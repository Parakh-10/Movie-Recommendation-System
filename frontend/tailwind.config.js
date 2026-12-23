/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#0d0e12",
        surface: "#16181e",
        surfaceLight: "#20242c",
        primary: "#e50914",
        accent: "#38bdf8",
      }
    },
  },
  plugins: [],
}
