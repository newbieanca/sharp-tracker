/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg:      '#0D1117',
        card:    '#161B22',
        border:  '#30363D',
        muted:   '#7D8590',
        text:    '#E6EDF3',
        amber:   '#F59E0B',
        sky:     '#38BDF8',
        green:   '#34D399',
        purple:  '#A78BFA',
        pink:    '#FB7185',
        orange:  '#FB923C',
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
}
