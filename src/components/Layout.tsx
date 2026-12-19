import { BarChart3, CalendarDays, LayoutGrid, ListOrdered, Package, Search, Settings, Users, Wallet } from 'lucide-react'
import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { CONFIG_INICIAL, db } from '../lib/db'
import { useAlertasInventario } from '../lib/inventario'
import { useConfig } from '../lib/useConfig'
import BuscadorGlobal from './BuscadorGlobal'
import { AvisoNube, EstadoNube, IndicadorNube } from './CuentaNube'
import RecordatorioRespaldo from './RecordatorioRespaldo'
import ResumenDia from './ResumenDia'

const principales = [
  { to: '/', label: 'Sala de espera', corto: 'Espera', icono: ListOrdered },
  { to: '/citas', label: 'Citas', corto: 'Citas', icono: CalendarDays },
  { to: '/pacientes', label: 'Pacientes', corto: 'Pacientes', icono: Users },
  { to: '/caja', label: 'Caja', corto: 'Caja', icono: Wallet },
]
export const SECUNDARIOS = [
  { to: '/inventario', label: 'Inventario', icono: Package },
  { to: '/reportes', label: 'Reportes', icono: BarChart3 },
  { to: '/ajustes', label: 'Ajustes', icono: Settings },
]

const Insignia = ({ n }: { n: number }) =>
  n > 0 ? <span className="ml-auto rounded-full bg-amber-500 px-1.5 text-xs font-bold leading-5 text-white">{n}</span> : null

export default function Layout() {
  const config = useConfig()
  const alertas = useAlertasInventario()
  const { pathname } = useLocation()
  const navigate = useNavigate()

  // Primera vez en este dispositivo (sin pacientes ni datos del consultorio): abre el asistente
  useEffect(() => {
    if (pathname !== '/') return
    (async () => {
      if (await db.meta.get('asistente')) return
      const cfg = await db.config.get('general')
      const nuevo = (await db.pacientes.count()) === 0 && (!cfg || cfg.consultorio === CONFIG_INICIAL.consultorio)
      if (nuevo) navigate('/bienvenida', { replace: true })
      else await db.meta.put({ clave: 'asistente', valor: 'no-hacía-falta' })
    })()
  }, [navigate, pathname])
  const enMas = pathname === '/mas' || SECUNDARIOS.some((s) => pathname.startsWith(s.to))
  const [buscar, setBuscar] = useState(false)

  // Ctrl+K (o Cmd+K) abre el buscador desde cualquier pantalla
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setBuscar(true) } }
    document.addEventListener('keydown', fn)
    return () => document.removeEventListener('keydown', fn)
  }, [])

  const enlaceLateral = (to: string, label: string, I: typeof Users) => (
    <NavLink key={to} to={to} end={to === '/'}
      className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-teal-50 text-teal-700' : 'text-slate-600 hover:bg-slate-100'}`}>
      <I size={19} /> {label}{to === '/inventario' && <Insignia n={alertas} />}
    </NavLink>
  )

  return (
    <div className="min-h-screen md:flex">
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-slate-200 bg-white p-4 md:flex">
        <div className="mb-8 flex items-center gap-3 px-2">
          <img src="/icon.svg" alt="" className="h-10 w-10" />
          <div className="min-w-0">
            <p className="truncate font-bold leading-tight">{config.consultorio}</p>
            <p className="flex items-center gap-1.5 truncate text-xs text-slate-500"><IndicadorNube />{config.dentista || 'Nube'}</p>
          </div>
        </div>
        <button onClick={() => setBuscar(true)} className="mb-4 flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-500 hover:border-teal-300">
          <Search size={16} /> Buscar… <kbd className="ml-auto rounded border border-slate-200 px-1.5 text-xs">Ctrl K</kbd>
        </button>
        <nav className="space-y-1">
          {principales.map(({ to, label, icono }) => enlaceLateral(to, label, icono))}
          <div className="my-3 border-t border-slate-100" />
          {SECUNDARIOS.map(({ to, label, icono }) => enlaceLateral(to, label, icono))}
        </nav>
      </aside>

      <header className="sticky top-0 z-30 flex items-center gap-2.5 border-b border-slate-200 bg-white/90 px-4 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur md:hidden">
        <img src="/icon.svg" alt="" className="h-7 w-7" />
        <p className="min-w-0 flex-1 truncate text-sm font-semibold">{config.consultorio}</p>
        <EstadoNube />
        <button onClick={() => setBuscar(true)} className="btn-ghost -mr-2 h-11 w-11 justify-center p-0" aria-label="Buscar paciente o pantalla"><Search size={21} /></button>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 pb-28 pt-4 md:px-8 md:pb-10 md:pt-6 2xl:max-w-6xl">
        <AvisoNube />
        {pathname === '/' && <><ResumenDia /><RecordatorioRespaldo /></>}
        <Suspense fallback={<div className="flex justify-center py-16" role="status" aria-label="Cargando"><span className="h-8 w-8 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" /></div>}><Outlet /></Suspense>
      </main>

      <BuscadorGlobal abierto={buscar} onCerrar={() => setBuscar(false)} />

      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {principales.map(({ to, corto, icono: I }) => (
          <NavLink key={to} to={to} end={to === '/'}
            className={({ isActive }) => `flex flex-col items-center gap-0.5 min-h-14 py-2 text-xs font-semibold ${isActive ? 'text-teal-700' : 'text-slate-500'}`}>
            <I size={22} /> {corto}
          </NavLink>
        ))}
        <NavLink to="/mas" className={`flex flex-col items-center gap-0.5 min-h-14 py-2 text-xs font-semibold ${enMas ? 'text-teal-700' : 'text-slate-500'}`}>
          <span className="relative">
            <LayoutGrid size={22} />
            {alertas > 0 && <span className="absolute -right-1 -top-0.5 h-2.5 w-2.5 rounded-full bg-amber-500" aria-label="Hay materiales por acabarse" />}
          </span>
          Más
        </NavLink>
      </nav>
    </div>
  )
}
