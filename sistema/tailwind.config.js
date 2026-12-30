/** @type {import('tailwindcss').Config} */
// Mismos colores y fuentes que la web (../tailwind.config.js), más los tonos
// oscuros "tinta" que se leen bien como texto sobre fondo claro.
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        tinta: { DEFAULT: '#151413', media: '#444039', suave: '#5e584e' },
        gold: { DEFAULT: '#c9a874', light: '#dfc49a', dark: '#a8864f', tinta: '#76592b' },
        sage: { DEFAULT: '#8fac8a', light: '#b2c9ad', dark: '#6a8a65', tinta: '#456142' },
        nude: { DEFAULT: '#e8d5b7', light: '#f5ede0', fondo: '#fbf8f3', linea: '#e5dac8' },
        alerta: '#b02a1c',
      },
      fontFamily: {
        sans: ['Poppins', 'sans-serif'],
        display: ['"Cormorant Garamond"', 'serif'],
      },
    },
  },
  plugins: [],
}
