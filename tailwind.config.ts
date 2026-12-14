import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // `canvas` is the name used across the components; keep it as the same colour as paper
        canvas: '#F7F5F0',
        paper: '#FBFAF7',
        surface: '#FFFFFF',
        ink: '#14161A',
        ink2: '#4A4F57',
        ink3: '#7C828B',
        line: '#E3E1DB',
        line2: '#EFEDE7',
        accent: '#1B4D3E',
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
