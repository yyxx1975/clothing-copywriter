/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        luxury: {
          50:  '#fdfaf4',
          100: '#f8f1e0',
          200: '#f0e2c4',
          300: '#e3cfa0',
          400: '#d4b87c',
          500: '#c8a96e',
          600: '#b3925a',
          700: '#95774a',
          800: '#7c6240',
          900: '#675137',
        },
        warm: {
          50:  '#faf8f5',
          100: '#f5f0e8',
          200: '#ebe3d6',
          300: '#d9ceba',
          400: '#bfb097',
          500: '#a6987a',
          600: '#8c7e64',
          700: '#736752',
          800: '#5f5545',
          900: '#4a4236',
        },
        rosegold: {
          50:  '#fdf7f4',
          100: '#f9ece4',
          200: '#f2d7c8',
          300: '#e7baa3',
          400: '#da987a',
          500: '#c49b8a',
          600: '#a87e70',
          700: '#8c675b',
          800: '#74564d',
          900: '#5f4841',
        },
      },
      fontFamily: {
        serif: ['"Noto Serif SC"', '"Source Han Serif SC"', 'Georgia', 'serif'],
      },
    },
  },
  plugins: [],
  corePlugins: {
    preflight: false,
  },
}
