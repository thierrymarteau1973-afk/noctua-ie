/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#04070F',
          900: '#070C18',
          850: '#0B1222',
          800: '#101A2E',
          700: '#1A2742',
          600: '#27385B'
        },
        cyan: {
          electric: '#00E5FF',
          glow: '#38F2FF'
        },
        cobalt: {
          electric: '#1D6BFF'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace']
      },
      boxShadow: {
        'cyan-glow': '0 0 18px rgba(0, 229, 255, 0.22)',
        'panel': '0 10px 30px rgba(0, 0, 0, 0.45)'
      }
    }
  },
  plugins: []
};
