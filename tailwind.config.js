/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        church: {
          gold: '#C9A227',
          burgundy: '#722F37',
          cream: '#F5F0E6',
          dark: '#2C1810',
          sage: '#87A878',
        }
      },
    },
  },
  plugins: [],
}
