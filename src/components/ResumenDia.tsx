import { useLiveQuery } from 'dexie-react-hooks'
import { BellRing, CalendarDays, ChevronRight, Package, PhoneCall, Sun, Wallet, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { calcularSaldo, db, hoy, type Consulta, type Pago } from '../lib/db'
import { dinero } from '../lib/format'
import { alertas } from '../lib/inventario'
import { planesActivos } from '../lib/planes'
import { useConfig } from '../lib/useConfig'

const CLAVE = 'resumen-oculto'

function manana() {
  const d = new Date(); d.setDate(d.getDate() + 1); return hoy(d)
}

/** Todo lo que conviene saber al empezar el día, en una sola tarjeta. */
export function useResumenDia() {
  return useLiveQuery(async () => {
    const [citasHoy, citasManana, consultas, pagos, materiales] = await Promise.all([
      db.citas.where('fecha').equals(hoy()).toArray(),
      db.citas.where('fecha').equals(manana()).toArray(),
      db.consultas.toArray(), db.pagos.toArray(), db.materiales.toArray(),
    ])
    const cPorPac = new Map<number, Consulta[]>()
    for (const c of consultas) cPorPac.set(c.pacienteId, [...(cPorPac.get(c.pacienteId) ?? []), c])
    const pPorPac = new Map<number, Pago[]>()
    for (const p of pagos) pPorPac.set(p.pacienteId, [...(pPorPac.get(p.pacienteId) ?? []), p])

    let porCobrar = 0, deudores = 0, vencidos = 0, cuotasAtrasadas = 0
    for (const [id, cs] of cPorPac) {
      const s = calcularSaldo(cs, pPorPac.get(id) ?? [])
      if (s > 0) { porCobrar += s; deudores++ }
      if (s > 0) cuotasAtrasadas += planesActivos(cs, pPorPac.get(id) ?? []).filter((x) => x.e.atrasadas.length).length
      const ultima = cs.reduce((a, b) => (b.fecha > a.fecha ? b : a))
      if (ultima.proximoControl && ultima.proximoControl < hoy()) vencidos++
    }
    const activas = (l: typeof citasHoy) => l.filter((c) => c.estado !== 'cancelada')
    return {
      citasHoy: activas(citasHoy).length,
      primeraHora: activas(citasHoy).map((c) => c.hora).sort()[0],
      citasManana: activas(citasManana).length,
      porCobrar, deudores, vencidos, cuotasAtrasadas,
      materiales: materiales.filter((m) => alertas(m).length > 0).length,
    }
  }, [])
}

function saludo() {
  const h = new Date().getHours()
  return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches'
}

export default function ResumenDia() {
  const config = useConfig()
  const r = useResumenDia()
  const [oculto, setOculto] = useState(() => {
    try { return localStorage.getItem(CLAVE) === hoy() } catch { return false }
  })
  // Si no hay nada que contar, no ocupa lugar sobre la sala
  if (!r || oculto || !(r.citasHoy || r.citasManana || r.vencidos || r.porCobrar || r.materiales)) return null
  const ocultar = () => {
    try { localStorage.setItem(CLAVE, hoy()) } catch { /* sin almacenamiento */ }
    setOculto(true)
  }
  const nombre = config.dentista?.trim()

  const filas = [
    r.citasHoy > 0 && { a: '/citas', icono: <CalendarDays size={18} />, color: 'text-teal-700', texto: `${r.citasHoy} cita${r.citasHoy === 1 ? '' : 's'} hoy · la primera a las ${r.primeraHora}` },
    r.cuotasAtrasadas > 0 && { a: '/caja?ver=deudas', icono: <Wallet size={18} />, color: 'text-rose-700', texto: `${r.cuotasAtrasadas} paciente${r.cuotasAtrasadas === 1 ? '' : 's'} con cuotas atrasadas` },
    r.vencidos > 0 && { a: '/caja?ver=controles', icono: <PhoneCall size={18} />, color: 'text-rose-700', texto: `${r.vencidos} control${r.vencidos === 1 ? '' : 'es'} vencido${r.vencidos === 1 ? '' : 's'} para llamar` },
    r.porCobrar > 0 && { a: '/caja?ver=deudas', icono: <Wallet size={18} />, color: 'text-slate-700', texto: `Bs ${dinero(r.porCobrar)} por cobrar (${r.deudores} paciente${r.deudores === 1 ? '' : 's'})` },
    r.materiales > 0 && { a: '/inventario', icono: <Package size={18} />, color: 'text-amber-700', texto: `${r.materiales} material${r.materiales === 1 ? '' : 'es'} por acabarse` },
    r.citasManana > 0 && { a: '/citas', icono: <BellRing size={18} />, color: 'text-sky-700', texto: `Recordar a los ${r.citasManana} de mañana` },
  ].filter(Boolean) as { a: string; icono: ReactNode; color: string; texto: string }[]

  return (
    <section aria-label="Resumen del día" className="card mb-5 overflow-hidden">
      <div className="flex items-center gap-2 py-1 pl-4 pr-1">
        <Sun size={19} className="shrink-0 text-amber-500" />
        <h2 className="min-w-0 flex-1 truncate font-bold">{saludo()}{nombre ? `, ${nombre}` : ''}</h2>
        <button className="btn-ghost p-2" aria-label="Ocultar el resumen hasta mañana" onClick={ocultar}><X size={18} /></button>
      </div>
      <ul className="divide-y divide-slate-100 border-t border-slate-100">
        {filas.map((f) => (
          <li key={f.texto}>
            <Link to={f.a} className={`flex min-h-11 items-center gap-3 px-4 text-sm font-medium hover:bg-slate-50 ${f.color}`}>
              {f.icono}<span className="min-w-0 flex-1">{f.texto}</span><ChevronRight size={17} className="text-slate-400" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
