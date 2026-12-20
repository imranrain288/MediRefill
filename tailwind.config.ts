import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-noto-sans)', 'var(--font-noto-devanagari)', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#eefaf7',
          100: '#d5f2ea',
          200: '#ade5d7',
          300: '#78d1be',
          400: '#42b5a0',
          500: '#1f9985',
          600: '#167b6c',
          700: '#156258',
          800: '#154e47',
          900: '#14413c',
        },
      },
    },
  },
  plugins: [],
};

export default config;
