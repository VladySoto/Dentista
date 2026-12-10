/** Entrada liviana para la página pública del QR: no carga la app del dentista ni la base local. */
import React from 'react'
import type { Root } from 'react-dom/client'
import TomarTurno from './pages/TomarTurno'

export function montar(raiz: Root) {
  const codigo = decodeURIComponent(location.pathname.split('/')[2] ?? '')
  raiz.render(<React.StrictMode><TomarTurno codigo={codigo} /></React.StrictMode>)
}
