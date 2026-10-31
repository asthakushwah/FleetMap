/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          50:  '#f0f4ff',
          100: '#dce5ff',
          200: '#b9cbff',
          300: '#89a4f8',
          400: '#5572ef',
          500: '#3450e0',
          600: '#2535c6',
          700: '#1d27a1',
          800: '#1b2480',
          900: '#1a2268',
          950: '#121543',
        },
        sidebar: '#0f1629',
        'sidebar-hover': '#1a2340',
        surface: '#1a2340',
        'surface-2': '#1e2a4a',
        border: '#2a3a5c',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
    },
  },
  plugins: [],
}
