/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./public/pagina.php",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        dark: {
          900: '#0d0611',
          800: '#150a1b',
          700: '#1f1127',
          600: '#2b1836',
          500: '#3b2349',
        },
        rosa: {
          DEFAULT: '#ff9dbb',
          light: '#ffc6d7',
          dark: '#d9567f',
        },
        sage: {
          DEFAULT: '#8fac8a',
          light: '#b2c9ad',
          dark: '#6a8a65',
        },
        nude: {
          DEFAULT: '#e8d5b7',
          light: '#f5ede0',
          dark: '#c4a882',
        },
      },
      fontFamily: {
        sans: ['Poppins', 'sans-serif'],
        display: ['Unbounded Variable', 'Poppins', 'sans-serif'],
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-in-out',
        'slide-up': 'slideUp 0.4s ease-out',
        'float': 'float 3s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
    },
  },
  plugins: [],
}

