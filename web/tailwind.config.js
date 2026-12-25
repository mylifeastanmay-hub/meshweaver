/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bp: {
          bg: '#173A66',
          line: '#9FC6FF',
          text: '#EAF3FF',
        },
      },
      fontFamily: {
        display: ['"Saira"', 'sans-serif'],
        mono: ['"Spline Sans Mono"', 'monospace'],
      },
      borderRadius: {
        none: '0px',
      },
    },
  },
  plugins: [],
};
