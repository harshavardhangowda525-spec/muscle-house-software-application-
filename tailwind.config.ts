import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { 950: '#0E0F11', 900: '#131518', 850: '#17191C', 800: '#1F2226', 750: '#23262A', 700: '#2A2E33', 600: '#3A3F45' },
        fog: { 100: '#F5F6F7', 200: '#D5D8DC', 300: '#C9CDD2', 400: '#B4B9BF', 500: '#9CA3AB', 600: '#8A9098', 700: '#6F757D' },
        accent: 'rgb(var(--accent) / <alpha-value>)',
        accent2: 'rgb(var(--accent2) / <alpha-value>)',
        gold: { DEFAULT: '#E8C46A', light: '#F5DE9A', deep: '#B88A2E', ink: '#1A1407' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['"Barlow Condensed"', 'Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
export default config;
