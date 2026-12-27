/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#11151d",
        surface: "#1a202c",
        surfaceLight: "#2d3748",
        primary: "#f2b233",
        accent: "#f2b233",
      },
      fontFamily: {
        sans: ['Mukta', 'sans-serif'],
        heading: ['Anybody', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
