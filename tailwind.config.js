/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        lunuba: {
          bg: '#FAF9F5',
          surface: '#F2F0E9',
          surfaceHover: '#E8E5DC',
          border: '#E4E1D8',
          ink: '#1C1B18',
          muted: '#6E6B62',
          gold: '#D8A71C',
          goldLight: '#F7C429',
          goldSoft: '#FDF6DF'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['Georgia', 'Cambria', 'Times New Roman', 'serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace']
      }
    }
  },
  plugins: []
}
