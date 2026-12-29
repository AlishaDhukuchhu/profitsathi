/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#087F5B',
          dark: '#065F46',
          light: '#E7F5EF',
          50: '#ECFDF5',
          100: '#D1FAE5',
          200: '#A7F3D0',
          500: '#10B981',
          600: '#087F5B',
          700: '#065F46',
          800: '#064E3B',
        },
        surface: {
          bg: '#F6F8FA',
          card: '#FFFFFF',
          darkBg: '#0B1117',
          darkCard: '#111922',
        },
        ink: {
          primary: '#182230',
          secondary: '#667085',
        },
        line: {
          DEFAULT: '#E4E7EC',
        },
        profit: '#16A34A',
        loss: '#DC2626',
        warn: '#F59E0B',
        info: '#2563EB',
      },
      fontFamily: {
        sans: ['Inter', 'Noto Sans Devanagari', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(16, 24, 40, 0.04), 0 1px 3px 0 rgba(16, 24, 40, 0.03)',
        'card-hover': '0 4px 12px -2px rgba(16, 24, 40, 0.08), 0 2px 4px -2px rgba(16, 24, 40, 0.04)',
        dropdown: '0 12px 24px -4px rgba(16, 24, 40, 0.12), 0 4px 6px -2px rgba(16, 24, 40, 0.05)',
      },
    },
  },
  plugins: [],
};
