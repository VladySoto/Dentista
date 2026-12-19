/** Entrada de la app del dentista (todo lo que no es la página pública del paciente). */
import React, { lazy, Suspense } from 'react'
import type { Root } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { registerSW } from 'virtual:pwa-register'
import Bloqueo from './components/Bloqueo'
import CapaDialogos from './components/CapaDialogos'
import Layout from './components/Layout'
import { iniciarSincronizacion } from './lib/sync'
import { iniciarAvisos } from './lib/avisos'
import SalaEspera from './pages/SalaEspera'

// Solo la sala de espera viene en la primera descarga; las demás pantallas se bajan al abrirlas
const Ajustes = lazy(() => import('./pages/Ajustes'))
const Bienvenida = lazy(() => import('./pages/Bienvenida'))
const Caja = lazy(() => import('./pages/Caja'))
const Cartel = lazy(() => import('./pages/Cartel'))
const Citas = lazy(() => import('./pages/Citas'))
const Inventario = lazy(() => import('./pages/Inventario'))
const Mas = lazy(() => import('./pages/Mas'))
const PacienteDetalle = lazy(() => import('./pages/PacienteDetalle'))
const Pacientes = lazy(() => import('./pages/Pacientes'))
const Reportes = lazy(() => import('./pages/Reportes'))
/** Baja en segundo plano las demás pantallas, para que después abran al instante (y sin internet). */
function precargar() {
  const ir = () => { for (const f of [() => import('./pages/Ajustes'), () => import('./pages/Bienvenida'), () => import('./pages/Caja'), () => import('./pages/Cartel'), () => import('./pages/Citas'), () => import('./pages/Inventario'), () => import('./pages/Mas'), () => import('./pages/PacienteDetalle'), () => import('./pages/Pacientes'), () => import('./pages/Reportes')]) f() }
  if ('requestIdleCallback' in window) requestIdleCallback(ir, { timeout: 4000 }); else setTimeout(ir, 2000)
}

const Cargando = () => <div className="flex justify-center py-16" role="status" aria-label="Cargando"><span className="h-8 w-8 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" /></div>

export function montar(raiz: Root) {
  // Copia sin conexión de la app (solo para el dentista, no para los pacientes del QR)
  registerSW({ immediate: true })
  iniciarSincronizacion()
  iniciarAvisos()
  // Pide al navegador que no borre los datos locales automáticamente
  navigator.storage?.persist?.()

  precargar()

  raiz.render(
    <React.StrictMode>
      <CapaDialogos />
      <BrowserRouter>
        <Suspense fallback={<Cargando />}>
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
        </Suspense>
      </BrowserRouter>
    </React.StrictMode>,
  )
}
