import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FBFAF7',
        surface: '#FFFFFF',
        surface2: '#F3F6F3',
        ink: '#14161A',
        ink2: '#4A4F57',
        ink3: '#7C828B',
        line: '#E3E1DB',
        line2: '#EFF3EF',
        'line-strong': '#D6DFD8',
        accent: '#176B4B',
        'accent-hover': '#10583D',
        accentSoft: '#EAF1ED',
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
