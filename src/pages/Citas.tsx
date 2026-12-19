import { useLiveQuery } from 'dexie-react-hooks'
import { BellRing, CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, MessageCircle, Phone, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import PacienteSelector from '../components/PacienteSelector'
import { Campo, Encabezado, Modal, Vacio } from '../components/ui'
import { avisoWhatsApp, db, hoy, varsPlantilla, type Cita, type EstadoCita } from '../lib/db'
import { fechaLarga } from '../lib/format'
import { useConfig } from '../lib/useConfig'
import { borrarConDeshacer } from '../lib/dialogo'

const ESTADO: Record<EstadoCita, { label: string; cls: string }> = {
  pendiente: { label: 'Pendiente', cls: 'bg-slate-100 text-slate-600' },
  confirmada: { label: 'Confirmada', cls: 'bg-sky-100 text-sky-700' },
  llego: { label: 'Llegó', cls: 'bg-emerald-100 text-emerald-700' },
  cancelada: { label: 'Cancelada', cls: 'bg-rose-100 text-rose-700' },
}

function moverDia(fecha: string, dias: number) {
  const d = new Date(fecha + 'T00:00'); d.setDate(d.getDate() + dias); return hoy(d)
}

/** Lunes de la semana de una fecha. */
function lunesDe(fecha: string) {
  const d = new Date(fecha + 'T00:00')
  return moverDia(fecha, -((d.getDay() + 6) % 7))
}

/** Agenda de la semana: lista por día en el celular, 7 columnas en pantallas grandes. */
function Semana({ desde, onElegirDia }: { desde: string; onElegirDia: (d: string) => void }) {
  const dias = Array.from({ length: 7 }, (_, i) => moverDia(desde, i))
  const datos = useLiveQuery(async () => {
    const citas = (await db.citas.where('fecha').between(dias[0], dias[6], true, true).toArray()).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))
    const pacientes = new Map((await db.pacientes.bulkGet([...new Set(citas.map((c) => c.pacienteId))])).filter(Boolean).map((p) => [p!.id!, p!]))
    return { citas, pacientes }
  }, [desde])
  if (!datos) return null
  const total = datos.citas.filter((c) => c.estado !== 'cancelada').length
  return (
    <>
      <p className="mb-3 text-sm text-slate-500">{total ? `${total} cita${total === 1 ? '' : 's'} esta semana` : 'Sin citas esta semana'}</p>
      <div className="space-y-3 lg:grid lg:grid-cols-7 lg:gap-2 lg:space-y-0">
        {dias.map((d) => {
          const del = datos.citas.filter((c) => c.fecha === d)
          const dt = new Date(d + 'T00:00')
          const esHoy = d === hoy()
          return (
            <section key={d} className={`card overflow-hidden lg:min-h-[12rem] ${esHoy ? 'border-teal-300 ring-1 ring-teal-200' : ''}`}>
              <button onClick={() => onElegirDia(d)} className={`flex w-full items-center justify-between px-3 py-2 text-left ${esHoy ? 'bg-teal-50' : 'bg-slate-50'}`}>
                <span className="text-sm font-semibold first-letter:uppercase">{dt.toLocaleDateString('es', { weekday: 'long', day: 'numeric' })}{esHoy && ' · hoy'}</span>
                <span className="text-xs text-slate-500">{del.length || ''}</span>
              </button>
              {del.length === 0 ? <p className="px-3 py-2 text-xs text-slate-500 lg:py-3">—</p> : (
                <ul className="divide-y divide-slate-100">
                  {del.map((c) => (
                    <li key={c.id}>
                      <button onClick={() => onElegirDia(d)} className={`flex w-full items-center gap-2 px-3 py-2 text-left lg:flex-col lg:items-start lg:gap-0 ${c.estado === 'cancelada' ? 'line-through decoration-slate-500 [&>span:not(.chip)]:!text-slate-500' : ''}`}>
                        <span className="w-12 shrink-0 text-sm font-bold text-teal-700">{c.hora}</span>
                        <span className="min-w-0 flex-1 truncate text-sm lg:w-full">{datos.pacientes.get(c.pacienteId)?.nombre}</span>
                        <span className={`chip shrink-0 lg:mt-1 ${ESTADO[c.estado].cls}`}>{ESTADO[c.estado].label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </>
  )
}

export default function Citas() {
  const config = useConfig()
  const [fecha, setFecha] = useState(hoy())
  const [vista, setVista] = useState<'dia' | 'semana'>('dia')
  const [modal, setModal] = useState(false)
  const [pacienteId, setPacienteId] = useState<number | null>(null)
  const [form, setForm] = useState({ fecha: hoy(), hora: '09:00', motivo: '' })

  const datos = useLiveQuery(async () => {
    const citas = await db.citas.where('fecha').equals(fecha).sortBy('hora')
    const pacientes = new Map((await db.pacientes.bulkGet(citas.map((c) => c.pacienteId))).filter(Boolean).map((p) => [p!.id!, p!]))
    return { citas, pacientes }
  }, [fecha])
  const proximos = useLiveQuery(async () => {
    const lista = await db.citas.where('fecha').between(hoy(), moverDia(hoy(), 7), true, true).toArray()
    return lista.filter((c) => c.estado !== 'cancelada').reduce<Record<string, number>>((a, c) => ({ ...a, [c.fecha]: (a[c.fecha] ?? 0) + 1 }), {})
  })

  function abrir() { setForm({ fecha, hora: '09:00', motivo: '' }); setPacienteId(null); setModal(true) }
  async function guardar() {
    if (!pacienteId) return
    await db.citas.add({ pacienteId, ...form, motivo: form.motivo.trim() || undefined, estado: 'pendiente' })
    setFecha(form.fecha); setModal(false)
  }
  const cambiarEstado = (c: Cita, estado: EstadoCita) => db.citas.update(c.id!, { estado })

  function recordatorio(c: Cita) {
    const p = datos?.pacientes.get(c.pacienteId)
    return avisoWhatsApp(p, config.plantillas.cita, { ...varsPlantilla(config, p), fecha: fechaLarga(c.fecha), hora: c.hora })
  }

  const dias = Array.from({ length: 7 }, (_, i) => moverDia(hoy(), i))

  // Citas de mañana, para recordarlas todas de una vez
  const manana = moverDia(hoy(), 1)
  const deManana = useLiveQuery(async () => {
    const citas = (await db.citas.where('fecha').equals(manana).sortBy('hora')).filter((c) => c.estado !== 'cancelada')
    const pacientes = new Map((await db.pacientes.bulkGet(citas.map((c) => c.pacienteId))).filter(Boolean).map((p) => [p!.id!, p!]))
    return citas.map((c) => {
      const p = pacientes.get(c.pacienteId)
      return { c, p, wa: avisoWhatsApp(p, config.plantillas.cita, { ...varsPlantilla(config, p), fecha: fechaLarga(c.fecha), hora: c.hora }) }
    })
  }, [manana, config])
  const [recordar, setRecordar] = useState(false)
  // Se recuerda en este equipo a quién ya se avisó, para no repetir si sale de la pantalla
  const clave = `recordados-${manana}`
  const [enviados, setEnviadosEstado] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(clave) || '[]')) } catch { return new Set() }
  })
  const setEnviados = (f: (s: Set<number>) => Set<number>) => setEnviadosEstado((s) => {
    const n = f(s)
    try { localStorage.setItem(clave, JSON.stringify([...n])) } catch { /* sin almacenamiento */ }
    return n
  })
  const siguiente = deManana?.find((x) => x.wa && !enviados.has(x.c.id!))

  return (
    <>
      <Encabezado titulo="Citas" sub="Para pacientes que reservan con anticipación"
        accion={<button className="btn-primary min-h-11" onClick={abrir} aria-label="Nueva cita"><Plus size={18} /><span className="hidden sm:inline">Nueva cita</span></button>} />

      <div className="mb-4 grid grid-cols-2 rounded-xl bg-slate-200/60 p-1" role="tablist" aria-label="Vista">
        {([['dia', 'Día', CalendarDays], ['semana', 'Semana', CalendarRange]] as const).map(([k, l, I]) => (
          <button key={k} role="tab" aria-selected={vista === k} onClick={() => setVista(k)}
            className={`flex items-center justify-center gap-1.5 min-h-11 rounded-lg text-sm font-semibold transition ${vista === k ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600'}`}><I size={16} /> {l}</button>
        ))}
      </div>

      {vista === 'semana' ? (
        <>
          <div className="mb-4 flex items-center justify-between">
            <button className="btn-ghost h-11 w-11 justify-center p-0" onClick={() => setFecha(moverDia(lunesDe(fecha), -7))} aria-label="Semana anterior"><ChevronLeft /></button>
            <p className="text-center font-semibold">
              {new Date(lunesDe(fecha) + 'T00:00').toLocaleDateString('es', { day: 'numeric', month: 'short' })} – {new Date(moverDia(lunesDe(fecha), 6) + 'T00:00').toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}
            </p>
            <button className="btn-ghost h-11 w-11 justify-center p-0" onClick={() => setFecha(moverDia(lunesDe(fecha), 7))} aria-label="Semana siguiente"><ChevronRight /></button>
          </div>
          <Semana desde={lunesDe(fecha)} onElegirDia={(d) => { setFecha(d); setVista('dia') }} />
        </>
      ) : (<>
      {!!deManana?.length && (
        <button className="card mb-4 flex w-full items-center gap-3 border-sky-200 bg-sky-50 p-3 text-left text-sky-950" onClick={() => setRecordar(true)}>
          <BellRing size={22} className="shrink-0 text-sky-700" />
          <span className="min-w-0 flex-1 text-sm"><b>Recordar a todos los de mañana</b><span className="block text-sky-800">{deManana.length} cita{deManana.length === 1 ? '' : 's'} · {deManana.filter((x) => enviados.has(x.c.id!)).length} avisado{deManana.filter((x) => enviados.has(x.c.id!)).length === 1 ? '' : 's'}</span></span>
          <ChevronRight size={20} className="shrink-0 text-sky-700" />
        </button>
      )}

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
        {dias.map((d) => {
          const dt = new Date(d + 'T00:00')
          return (
            <button key={d} onClick={() => setFecha(d)}
              className={`flex min-w-[3.6rem] flex-col items-center rounded-2xl border px-2 py-2 transition ${fecha === d ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 bg-white'}`}>
              <span className="text-xs uppercase opacity-90">{dt.toLocaleDateString('es', { weekday: 'short' })}</span>
              <span className="text-lg font-bold">{dt.getDate()}</span>
              <span className={`h-1.5 w-1.5 rounded-full ${proximos?.[d] ? (fecha === d ? 'bg-white' : 'bg-teal-500') : 'bg-transparent'}`} />
            </button>
          )
        })}
      </div>

      <div className="mb-4 flex items-center justify-between">
        <button className="btn-ghost h-11 w-11 justify-center p-0" onClick={() => setFecha(moverDia(fecha, -1))} aria-label="Día anterior"><ChevronLeft /></button>
        <label className="relative cursor-pointer text-center font-semibold first-letter:uppercase">
          {fechaLarga(fecha)}
          <input type="date" className="absolute inset-0 opacity-0" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
        </label>
        <button className="btn-ghost h-11 w-11 justify-center p-0" onClick={() => setFecha(moverDia(fecha, 1))} aria-label="Día siguiente"><ChevronRight /></button>
      </div>

      {datos?.citas.length === 0 ? (
        <Vacio icono={<CalendarDays size={28} />} titulo="Sin citas este día" accion={<button className="btn-soft" onClick={abrir}><Plus size={18} /> Agendar cita</button>} />
      ) : (
        <div className="space-y-2">
          {datos?.citas.map((c) => {
            const p = datos.pacientes.get(c.pacienteId)
            const wa = recordatorio(c)
            return (
              <div key={c.id} className={`card p-3 ${c.estado === 'cancelada' ? 'opacity-60' : ''}`}>
                <div className="flex items-center gap-3">
                  <span className="w-14 text-center text-lg font-bold text-teal-700">{c.hora}</span>
                  <Link to={`/pacientes/${c.pacienteId}`} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center">
                    <p className="truncate font-semibold">{p?.nombre}</p>
                    {c.motivo && <p className="truncate text-xs text-slate-500">{c.motivo}</p>}
                  </Link>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-slate-100 pt-2">
                  <select aria-label={`Estado de la cita de ${p?.nombre ?? 'paciente'}`} className={`min-h-11 rounded-lg border-0 py-0 pl-3 pr-8 text-sm font-semibold ${ESTADO[c.estado].cls}`} value={c.estado} onChange={(e) => cambiarEstado(c, e.target.value as EstadoCita)}>
                    {Object.entries(ESTADO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                  </select>
                  {wa && <a href={wa} target="_blank" rel="noreferrer" className="btn-ghost min-h-11 px-3 text-sm"><MessageCircle size={17} /> Recordar</a>}
                  <button className="btn-ghost ml-auto h-11 w-11 justify-center p-0 text-rose-600" aria-label="Eliminar cita" onClick={() => borrarConDeshacer('citas', c.id!, 'Cita eliminada')}><Trash2 size={18} /></button>
                </div>
              </div>
            )
          })}
        </div>
      )}
      </>)}

      <Modal abierto={recordar} onCerrar={() => setRecordar(false)} titulo="Recordar las citas de mañana">
        <p className="mb-3 text-sm text-slate-600">Toque <b>Enviar</b>: se abre WhatsApp con el mensaje listo. Vuelva aquí y siga con el siguiente.</p>
        {siguiente ? (
          <a href={siguiente.wa!} target="_blank" rel="noreferrer" className="btn-primary mb-4 min-h-12 w-full"
            onClick={() => setEnviados((s) => new Set(s).add(siguiente.c.id!))}>
            <MessageCircle size={18} /> Enviar a {siguiente.p?.nombre} ({siguiente.c.hora})
          </a>
        ) : deManana?.some((x) => x.wa) && <p className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"><Check size={16} className="mr-1 inline" /> Ya se avisó a todos los que tienen WhatsApp.</p>}
        <ul className="divide-y divide-slate-100">
          {deManana?.map(({ c, p, wa }) => (
            <li key={c.id} className="flex items-center gap-3 py-2">
              <span className="w-12 shrink-0 font-bold text-teal-700">{c.hora}</span>
              <span className="min-w-0 flex-1 truncate text-sm">{p?.nombre}</span>
              {wa ? (enviados.has(c.id!)
                ? <a href={wa} target="_blank" rel="noreferrer" className="btn-ghost min-h-11 px-3 text-sm text-emerald-700"><Check size={17} /> Enviado</a>
                : <a href={wa} target="_blank" rel="noreferrer" className="btn-soft min-h-11 px-3 text-sm" onClick={() => setEnviados((s) => new Set(s).add(c.id!))}><MessageCircle size={17} /> Enviar</a>)
                : (p?.telefono || p?.contactoTelefono)
                  ? <a href={`tel:${p.telefono || p.contactoTelefono}`} className="btn-ghost min-h-11 px-3 text-sm"><Phone size={17} /> Llamar</a>
                  : <span className="text-xs text-slate-500">Sin teléfono</span>}
            </li>
          ))}
        </ul>
      </Modal>

      <Modal abierto={modal} onCerrar={() => setModal(false)} titulo="Nueva cita">
        {!pacienteId ? <PacienteSelector onElegir={setPacienteId} /> : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Campo label="Fecha"><input className="input" type="date" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} /></Campo>
              <Campo label="Hora"><input className="input" type="time" value={form.hora} onChange={(e) => setForm({ ...form, hora: e.target.value })} /></Campo>
            </div>
            <Campo label="Motivo"><input className="input" value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })} /></Campo>
            <button className="btn-primary w-full" onClick={guardar}>Agendar</button>
          </div>
        )}
      </Modal>
    </>
  )
}
