import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarClock, Check, ChevronDown, MessageCircle, Wallet } from 'lucide-react'
import { useState } from 'react'
import { avisoWhatsApp, db, sumarMeses, varsPlantilla, type Consulta, type MetodoPago, type Paciente } from '../lib/db'
import { dinero, fechaCorta } from '../lib/format'
import { estadoPlan } from '../lib/planes'
import { useConfig } from '../lib/useConfig'
import { BotonCobrarQR, MetodoSelector } from './Cobro'
import { Campo } from './ui'

const PLANTILLA_CUOTA = 'Hola {nombre} 👋, le escribimos de {consultorio}. Le recordamos su cuota {cuota} de {tratamiento}: Bs {monto} ({vence}). ¡Gracias!'

/** Formulario para empezar un tratamiento que se paga en cuotas. */
export function FormPlan({ pacienteId, onListo }: { pacienteId: number; onListo: () => void }) {
  const tratamientos = useLiveQuery(() => db.tratamientos.orderBy('nombre').toArray(), [])
  const [f, setF] = useState({ tratamiento: '', total: '', adelanto: '', cuotas: '6', primera: sumarMeses(1) })
  const [metodo, setMetodo] = useState<MetodoPago>('efectivo')
  const total = Number(f.total) || 0
  const adelanto = Math.min(total, Number(f.adelanto) || 0)
  const cuotas = Math.max(1, Math.round(Number(f.cuotas) || 0))
  const cuota = total > adelanto ? (total - adelanto) / cuotas : 0
  const valido = f.tratamiento.trim() && total > 0 && cuotas >= 1 && f.primera

  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault()
      if (!valido) return
      await db.consultas.add({
        pacienteId, fecha: Date.now(), motivo: 'Plan de pagos', tratamiento: f.tratamiento.trim(),
        costo: total, pagado: adelanto, metodoPago: adelanto > 0 ? metodo : undefined,
        plan: { cuotas, primera: f.primera },
      })
      onListo()
    }}>
      <Campo label="Tratamiento">
        <input className="input" list="tratamientos-plan" placeholder="Ej: Ortodoncia" required value={f.tratamiento}
          onChange={(e) => {
            const t = tratamientos?.find((x) => x.nombre === e.target.value)
            setF({ ...f, tratamiento: e.target.value, total: t && !f.total ? String(t.precio) : f.total })
          }} />
        <datalist id="tratamientos-plan">{tratamientos?.map((t) => <option key={t.id} value={t.nombre} />)}</datalist>
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo label="Precio total (Bs)"><input className="input" type="number" inputMode="decimal" min="1" step="any" required value={f.total} onChange={(e) => setF({ ...f, total: e.target.value })} /></Campo>
        <Campo label="Adelanto hoy (Bs)"><input className="input" type="number" inputMode="decimal" min="0" step="any" placeholder="0" value={f.adelanto} onChange={(e) => setF({ ...f, adelanto: e.target.value })} /></Campo>
      </div>
      {adelanto > 0 && (
        <div>
          <span className="label">El adelanto se pagó con</span>
          <MetodoSelector valor={metodo} onChange={setMetodo} />
          <div className="mt-2"><BotonCobrarQR monto={adelanto} onPagado={() => setMetodo('qr')} /></div>
        </div>
      )}
      <div>
        <span className="label">¿En cuántas cuotas mensuales?</span>
        <div className="flex flex-wrap gap-2">
          {[3, 6, 10, 12].map((n) => (
            <button key={n} type="button" onClick={() => setF({ ...f, cuotas: String(n) })}
              className={`btn min-w-14 border ${cuotas === n ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 bg-white text-slate-700'}`}>{n}</button>
          ))}
          <input className="input w-24" type="number" inputMode="numeric" min="1" max="60" aria-label="Otra cantidad de cuotas" value={f.cuotas} onChange={(e) => setF({ ...f, cuotas: e.target.value })} />
        </div>
      </div>
      <Campo label="Primera cuota"><input className="input" type="date" required value={f.primera} onChange={(e) => setF({ ...f, primera: e.target.value })} /></Campo>
      {total > 0 && (
        <p className="rounded-xl bg-teal-50 p-3 text-sm text-teal-900">
          {cuota > 0
            ? <><b>{cuotas} cuota{cuotas === 1 ? '' : 's'} de Bs {dinero(cuota)}</b>, una cada mes desde el {fechaCorta(new Date(f.primera + 'T00:00').getTime())}.</>
            : 'El adelanto cubre todo el tratamiento.'}
        </p>
      )}
      <button className="btn-primary w-full" disabled={!valido}>Crear plan de pagos</button>
    </form>
  )
}

/** Tarjeta de un plan en la ficha del paciente: avance, cuota que toca y atrasos. */
export function TarjetaPlan({ c, pagos, paciente, onCobrar }: {
  c: Consulta; pagos: Parameters<typeof estadoPlan>[1]; paciente: Paciente
  onCobrar: (monto: number, nota: string) => void
}) {
  const config = useConfig()
  const [verCuotas, setVerCuotas] = useState(false)
  const e = estadoPlan(c, pagos)
  const nombre = c.tratamiento || 'Tratamiento'
  const q = e.siguiente
  const cobrar = e.atrasadas.length > 1 ? e.atrasado : e.porCobrar
  const wa = q && avisoWhatsApp(paciente, PLANTILLA_CUOTA, {
    ...varsPlantilla(config, paciente), cuota: `${q.n} de ${e.cuotas.length}`, tratamiento: nombre.toLowerCase(),
    monto: dinero(cobrar), vence: q.vence < new Date().toISOString().slice(0, 10) ? 'ya venció' : `vence el ${fechaCorta(new Date(q.vence + 'T00:00').getTime())}`,
  })
  const pct = e.total ? Math.round((e.pagado / e.total) * 100) : 0

  return (
    <section aria-label={`Plan de pagos: ${nombre}`} className={`card mb-4 p-4 ${e.atrasadas.length ? 'border-rose-300' : ''}`}>
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-teal-50 p-2.5 text-teal-700"><Wallet size={20} /></div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Plan de pagos</p>
          <p className="font-bold leading-tight">{nombre}</p>
          <p className="text-sm text-slate-600">Pagó Bs {dinero(e.pagado)} de Bs {dinero(e.total)} · falta <b className="text-rose-700">Bs {dinero(e.saldo)}</b></p>
        </div>
      </div>
      <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance del pago">
        <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
      </div>
      {q && (
        <p className={`mt-3 flex items-center gap-2 text-sm ${e.atrasadas.length ? 'font-semibold text-rose-700' : 'text-slate-700'}`}>
          <CalendarClock size={17} className="shrink-0" />
          {e.atrasadas.length > 1
            ? `${e.atrasadas.length} cuotas atrasadas: Bs ${dinero(e.atrasado)}`
            : `Cuota ${q.n} de ${e.cuotas.length}: Bs ${dinero(e.porCobrar)} · ${e.atrasadas.length ? 'venció' : 'vence'} el ${fechaCorta(new Date(q.vence + 'T00:00').getTime())}`}
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {cobrar > 0 && <button className="btn-primary flex-1" onClick={() => onCobrar(cobrar, e.atrasadas.length > 1 ? `Cuotas ${e.atrasadas.map((x) => x.n).join(', ')} · ${nombre}` : `Cuota ${q!.n} de ${e.cuotas.length} · ${nombre}`)}>
          Cobrar Bs {dinero(cobrar)}
        </button>}
        {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn-soft flex-1"><MessageCircle size={17} /> Recordar cuota</a>}
      </div>
      <button className="btn-ghost mt-2 w-full text-sm" aria-expanded={verCuotas} onClick={() => setVerCuotas(!verCuotas)}>
        <ChevronDown size={17} className={`transition ${verCuotas ? 'rotate-180' : ''}`} /> {verCuotas ? 'Ocultar cuotas' : 'Ver todas las cuotas'}
      </button>
      {verCuotas && (
        <ol className="mt-1 divide-y divide-slate-100 text-sm">
          {e.adelanto > 0 && <li className="flex items-center gap-2 py-2 text-slate-600"><Check size={16} className="text-emerald-600" /> Adelanto <span className="ml-auto">Bs {dinero(e.adelanto)}</span></li>}
          {e.cuotas.map((x) => {
            const atrasada = !x.pagada && e.atrasadas.includes(x)
            return (
              <li key={x.n} className={`flex items-center gap-2 py-2 ${atrasada ? 'font-semibold text-rose-700' : x.pagada ? 'text-slate-500' : ''}`}>
                {x.pagada ? <Check size={16} className="text-emerald-600" /> : <span className="w-4 text-center">{x.n}</span>}
                <span>{fechaCorta(new Date(x.vence + 'T00:00').getTime())}{atrasada && ' · atrasada'}{!x.pagada && x.parcial > 0 && ` · abonó Bs ${dinero(x.parcial)}`}</span>
                <span className="ml-auto">Bs {dinero(x.monto)}</span>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}
