/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#fbfbf2',
        surface: '#e5e6e4',
        line: '#cfd2cd',
        muted: '#a6a2a2',
        ink: '#4a4a48'
      },
      fontFamily: {
        sans: ['Inter', 'sans-serif'],
        editorial: ['Cormorant Garamond', 'serif']
      }
    }
  },
  plugins: []
}
