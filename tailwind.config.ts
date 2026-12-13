import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F5F2EC',
        surface: '#FFFFFF',
        surface2: '#F8F5EF',
        ink: '#201E19',
        ink2: '#625D53',
        ink3: '#91897D',
        line: '#E8E1D5',
        line2: '#F1ECE3',
        'line-strong': '#D8CFBF',
        accent: '#806A43',
        'accent-hover': '#665333',
        accentSoft: '#F0EADE',
        danger: '#8A2F2F',
        warn: '#8A6A1F',
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      borderRadius: { xl: '10px', '2xl': '14px' },
    },
  },
  plugins: [],
}

export default config
