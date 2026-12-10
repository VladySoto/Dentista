/** @type {import('tailwindcss').Config} */
const PALETAS = ['slate', 'teal', 'cyan', 'amber', 'rose', 'sky', 'emerald', 'orange', 'violet']
const PASOS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]

// Los colores salen de variables CSS (src/tema.css) para poder cambiar a modo oscuro de una sola vez
const variable = (nombre) => `rgb(var(--c-${nombre}) / <alpha-value>)`
const colores = Object.fromEntries(PALETAS.map((p) => [p, Object.fromEntries(PASOS.map((n) => [n, variable(`${p}-${n}`)]))]))

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      colors: {
        ...colores,
        white: variable('white'),
        // Blanco y negro que no cambian con el tema (visor de fotos, etc.)
        fijo: { blanco: '#ffffff', negro: '#000000' },
      },
    },
  },
  plugins: [],
}
