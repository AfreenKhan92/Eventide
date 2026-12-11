/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#05070d',
          900: '#080d17',
          800: '#0d1524',
          700: '#142034',
          600: '#1d2d47',
        },
        mist: {
          50: '#f7f8fb',
          100: '#eceff6',
          200: '#d8deea',
          300: '#b7c2d6',
          400: '#8b9ab5',
          500: '#687793',
          600: '#4e5b74',
        },
        lime: {
          300: '#d9ff7a',
          400: '#c6ff4a',
          500: '#a8e82a',
          600: '#86c20f',
        },
        coral: {
          300: '#ff9f8f',
          400: '#ff7b63',
          500: '#f5553a',
        },
        aqua: {
          300: '#8ff3f5',
          400: '#5ce1e6',
          500: '#25c2c9',
        },
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(198,255,74,0.18), 0 20px 60px -20px rgba(198,255,74,0.30)',
        card: '0 24px 80px -32px rgba(0, 0, 0, 0.85)',
        inset: 'inset 0 1px 0 0 rgba(255,255,255,0.06)',
      },
      backgroundImage: {
        'grid-faint':
          'linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px)',
        'radial-lime': 'radial-gradient(circle at center, rgba(198,255,74,0.22), transparent 65%)',
        'radial-aqua': 'radial-gradient(circle at center, rgba(92,225,230,0.18), transparent 65%)',
        'radial-coral': 'radial-gradient(circle at center, rgba(255,123,99,0.16), transparent 65%)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-12px)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-600px 0' },
          '100%': { backgroundPosition: '600px 0' },
        },
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(14px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(198,255,74,0.35)' },
          '70%': { boxShadow: '0 0 0 12px rgba(198,255,74,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(198,255,74,0)' },
        },
        'toast-bar': {
          '0%': { transform: 'scaleX(1)' },
          '100%': { transform: 'scaleX(0)' },
        },
      },
      animation: {
        float: 'float 7s ease-in-out infinite',
        shimmer: 'shimmer 1.6s linear infinite',
        'fade-up': 'fade-up 0.5s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 0.35s ease-out both',
        'scale-in': 'scale-in 0.25s cubic-bezier(0.22, 1, 0.36, 1) both',
        'pulse-ring': 'pulse-ring 2.4s ease-out infinite',
        'toast-bar': 'toast-bar 4.5s linear forwards',
      },
    },
  },
  plugins: [],
};
