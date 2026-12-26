/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          orange: '#FF6039',
          'orange-hover': '#E54D26',
          'orange-text': '#C2410C',
          'orange-subtle': '#FFF0EC',
          'orange-border': '#FFD6CC',
          dark: '#161616',
          'dark-surface': '#1F1F1F',
          'dark-border': '#2E2E2E',
        },
        surface: {
          page: '#FAF7F2',
          card: '#FFFFFF',
          border: '#E4DDD2',
          subtle: '#EBE5DC',
        },
        ink: {
          primary: '#18181b',
          secondary: '#3f3f46',
          muted: '#52525b',
        },
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        sans: ['var(--font-ui)', 'system-ui', 'sans-serif'],
        ui: ['var(--font-ui)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-code)', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      keyframes: {
        'slide-in-right': {
          '0%': { transform: 'translateX(100%)' },
          '100%': { transform: 'translateX(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
      },
      animation: {
        'slide-in-right': 'slide-in-right 0.18s cubic-bezier(0.16, 1, 0.3, 1)',
        'fade-in': 'fade-in 0.15s ease-out',
      },
    },
  },
  plugins: [],
};
