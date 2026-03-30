/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['Playfair Display', 'serif'],
        body: ['DM Sans', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        crimson: {
          50: '#fff1f1',
          100: '#ffe1e1',
          500: '#DC2626',
          600: '#B91C1C',
          700: '#991B1B',
        },
        stone: {
          850: '#1c1917',
          950: '#0c0a09',
        },
        luxury: {
          slate: '#121212',
          gold: '#D4AF37',
          brass: '#B5A642',
          cream: '#FFFDD0',
          champagne: '#F7E7CE',
          ebony: '#0e0e0e',
        }
      },
      animation: {
        'fade-up': 'fadeUp 0.6s ease-out forwards',
        'shimmer': 'shimmer 2s infinite',
        'pulse-slow': 'pulse 3s infinite',
        'scan': 'scan 2s ease-in-out infinite',
      },
      keyframes: {
        fadeUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        scan: {
          '0%, 100%': { transform: 'translateY(0%)' },
          '50%': { transform: 'translateY(100%)' },
        }
      }
    }
  },
  plugins: []
}
