/** Entrada de la app del dentista (todo lo que no es la página pública del paciente). */
import React from 'react'
import type { Root } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import Bloqueo from './components/Bloqueo'
import CapaDialogos from './components/CapaDialogos'
import Layout from './components/Layout'
import { iniciarSincronizacion } from './lib/sync'
import { iniciarAvisos } from './lib/avisos'
import Ajustes from './pages/Ajustes'
import Bienvenida from './pages/Bienvenida'
import Caja from './pages/Caja'
import Cartel from './pages/Cartel'
import Citas from './pages/Citas'
import Inventario from './pages/Inventario'
import Mas from './pages/Mas'
import PacienteDetalle from './pages/PacienteDetalle'
import Pacientes from './pages/Pacientes'
import Reportes from './pages/Reportes'
import SalaEspera from './pages/SalaEspera'

export function montar(raiz: Root) {
  // Copia sin conexión de la app (solo para el dentista, no para los pacientes del QR)
  registerSW({ immediate: true })
  iniciarSincronizacion()
  iniciarAvisos()
  // Pide al navegador que no borre los datos locales automáticamente
  navigator.storage?.persist?.()

  raiz.render(
    <React.StrictMode>
      <CapaDialogos />
      <BrowserRouter>
        <Routes>
          <Route path="cartel" element={<Bloqueo><Cartel /></Bloqueo>} />
          <Route path="bienvenida" element={<Bloqueo><Bienvenida /></Bloqueo>} />
          <Route element={<Bloqueo><Layout /></Bloqueo>}>
            <Route index element={<SalaEspera />} />
            <Route path="citas" element={<Citas />} />
            <Route path="pacientes" element={<Pacientes />} />
            <Route path="pacientes/:id" element={<PacienteDetalle />} />
            <Route path="caja" element={<Caja />} />
            <Route path="inventario" element={<Inventario />} />
            <Route path="mas" element={<Mas />} />
            <Route path="reportes" element={<Reportes />} />
            <Route path="ajustes/*" element={<Ajustes />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </React.StrictMode>,
  )
}
