const colors = require('tailwindcss/colors')

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './lib/*.ts',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    // The colour of this app, for the screens that all three apps share.
    extend: { colors: { brand: colors.emerald } },
  },
  plugins: [],
}
