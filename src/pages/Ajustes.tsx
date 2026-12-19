import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Building2, Check, ChevronRight, Clock, Cloud, Download, Landmark, Lock, Pill, QrCode, MessageCircle, Plus, ShieldCheck, Smartphone, Stethoscope, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import AjustesBloqueo from '../components/AjustesBloqueo'
import AjustesQRPago from '../components/AjustesQRPago'
import CuentaNube, { IndicadorNube } from '../components/CuentaNube'
import TurnosQR from '../components/TurnosQR'
import { Campo, Encabezado } from '../components/ui'
import { CONFIG_INICIAL, db, importarRespaldo, MEDICAMENTOS_EJEMPLO, rellenar, varsPlantilla, type Config } from '../lib/db'
import { useSync } from '../lib/sync'
import { fechaCorta, hora } from '../lib/format'
import { guardarRespaldo, useRespaldo } from '../lib/respaldo'
import { useConfig } from '../lib/useConfig'
import { borrarConDeshacer, confirmar } from '../lib/dialogo'

type Categoria = { id: string; titulo: string; sub: string; icono: ReactNode; contenido: () => ReactNode }

const CATEGORIAS: Categoria[] = [
  {
    id: 'consultorio', titulo: 'Consultorio', sub: 'Nombre, dentista, matrícula, dirección y horario', icono: <Building2 size={22} />,
    contenido: () => <DatosConsultorio />,
  },
  {
    id: 'atencion', titulo: 'Atención y precios', sub: 'Tratamientos y precios, tiempos por motivo, medicamentos', icono: <Stethoscope size={22} />,
    contenido: () => <><Tratamientos /><MotivosTiempos /><Medicamentos /></>,
  },
  {
    id: 'qr', titulo: 'QR de la sala', sub: 'Para que los pacientes vean cuánto les falta', icono: <QrCode size={22} />,
    contenido: () => <Seccion icono={<QrCode size={20} />} titulo="Turnos por QR"><TurnosQR /></Seccion>,
  },
  {
    id: 'cobros', titulo: 'Cobros', sub: 'QR de tu banco para cobrar', icono: <Landmark size={22} />,
    contenido: () => (
      <Seccion icono={<Landmark size={20} />} titulo="Cobro con QR" sub="Muestra el QR de tu banco en pantalla para que el paciente pague desde su celular.">
        <AjustesQRPago />
      </Seccion>
    ),
  },
  {
    id: 'mensajes', titulo: 'Mensajes de WhatsApp', sub: 'Textos de recordatorios de cita, control y saldo', icono: <MessageCircle size={22} />,
    contenido: () => <Plantillas />,
  },
  {
    id: 'seguridad', titulo: 'Seguridad', sub: 'PIN o huella para abrir la app', icono: <Lock size={22} />,
    contenido: () => (
      <Seccion icono={<Lock size={20} />} titulo="Bloqueo con PIN o huella"
        sub="Protege los datos de los pacientes si el celular se pierde o lo usa otra persona. Cada dispositivo tiene su propio PIN.">
        <AjustesBloqueo />
      </Seccion>
    ),
  },
  {
    id: 'nube', titulo: 'Nube y copias de seguridad', sub: 'Cuenta, sincronización y copia en Google Drive', icono: <Cloud size={22} />,
    contenido: () => (
      <>
        <Seccion icono={<Cloud size={20} />} titulo="Cuenta y nube"
          sub="Con una cuenta, los datos se guardan en la nube y se ven en todos tus dispositivos (celular, PC, tablet). Sin internet sigue funcionando y sube los cambios después.">
          <CuentaNube />
        </Seccion>
        <Respaldo />
      </>
    ),
  },
  {
    id: 'app', titulo: 'App', sub: 'Instalar en el celular o la PC, versión', icono: <Smartphone size={22} />,
    contenido: () => (
      <Seccion icono={<Smartphone size={20} />} titulo="Instalar como app">
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-500">
          <li><b>Android (Chrome):</b> menú ⋮ → “Instalar aplicación”.</li>
          <li><b>iPhone (Safari):</b> botón Compartir → “Agregar a inicio”.</li>
          <li><b>PC (Chrome/Edge):</b> ícono de instalar en la barra de direcciones.</li>
        </ul>
        <Apariencia />
        <Link to="/bienvenida" className="btn-soft mt-4">Repetir el asistente de bienvenida</Link>
        <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
          Versión del {new Date(__VERSION__).toLocaleString('es', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })} · {location.host}
        </p>
      </Seccion>
    ),
  },
]

/** Ajustes: una lista corta de categorías; cada una abre su pantalla (/ajustes/consultorio, /ajustes/atencion…). */
export default function Ajustes() {
  const cat = CATEGORIAS.find((c) => c.id === useParams()['*'])
  const { sesion, estado } = useSync()

  if (cat) return (
    <>
      <Link to="/ajustes" className="btn-ghost -ml-3 mb-3 min-h-11 px-3"><ArrowLeft size={18} /> Ajustes</Link>
      <Encabezado titulo={cat.titulo} />
      <div className="space-y-4">{cat.contenido()}</div>
    </>
  )

  return (
    <>
      <Encabezado titulo="Ajustes" />
      <div className="card divide-y divide-slate-100 overflow-hidden">
        {CATEGORIAS.map((c) => (
          <Link key={c.id} to={`/ajustes/${c.id}`} className="flex items-center gap-4 p-4 hover:bg-slate-50">
            <div className="rounded-xl bg-teal-50 p-2.5 text-teal-700">{c.icono}</div>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 font-semibold">{c.titulo}{c.id === 'nube' && <IndicadorNube />}</p>
              <p className="truncate text-sm text-slate-500">
                {c.id === 'nube' && sesion ? (estado === 'ok' ? `Todo guardado en la nube · ${sesion.user.email}` : c.sub) : c.sub}
              </p>
            </div>
            <ChevronRight size={18} className="text-slate-300" />
          </Link>
        ))}
      </div>
    </>
  )
}

function Seccion({ icono, titulo, sub, children }: { icono: ReactNode; titulo: string; sub?: string; children: ReactNode }) {
  return (
    <section className="card p-5">
      <div className="flex items-center gap-2 font-semibold"><span className="text-teal-700">{icono}</span>{titulo}</div>
      {sub && <p className="mt-1 text-sm text-slate-500">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

/** Formulario sobre la configuración con botón Guardar y aviso de guardado. */
function useFormConfig(autoGuardar = false) {
  const config = useConfig()
  const [form, setForm] = useState<Config>(config)
  const [ok, setOk] = useState(false)
  useEffect(() => setForm(config), [config])
  const cambiado = JSON.stringify(form) !== JSON.stringify(config)
  // En el asistente se guarda solo mientras se escribe (no hay que acordarse del botón)
  useEffect(() => {
    if (!autoGuardar || !cambiado) return
    const t = setTimeout(() => db.config.put(form), 400)
    return () => clearTimeout(t)
  }, [autoGuardar, cambiado, form])
  async function guardar() {
    await db.config.put(form)
    setOk(true); setTimeout(() => setOk(false), 2000)
  }
  const boton = autoGuardar ? null : (
    <button className="btn-primary mt-4" onClick={guardar} disabled={!cambiado && !ok}>
      {ok ? <><Check size={18} /> Guardado</> : 'Guardar cambios'}
    </button>
  )
  return { form, setForm, boton }
}

export function DatosConsultorio({ autoGuardar = false }: { autoGuardar?: boolean }) {
  const { form, setForm, boton } = useFormConfig(autoGuardar)
  const set = (k: 'consultorio' | 'dentista' | 'matricula' | 'telefono' | 'direccion' | 'horario') =>
    (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })
  return (
    <Seccion icono={<Building2 size={20} />} titulo="Datos del consultorio" sub="Se usan en el encabezado y en los mensajes de WhatsApp.">
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Nombre del consultorio"><input className="input" value={form.consultorio} onChange={set('consultorio')} /></Campo>
          <Campo label="Dentista"><input className="input" placeholder="Dr./Dra. …" value={form.dentista} onChange={set('dentista')} /></Campo>
          <Campo label="Matrícula profesional (para recetas)"><input className="input" value={form.matricula ?? ''} onChange={set('matricula')} /></Campo>
          <Campo label="Teléfono"><input className="input" type="tel" value={form.telefono} onChange={set('telefono')} /></Campo>
          <Campo label="Dirección"><input className="input" value={form.direccion} onChange={set('direccion')} /></Campo>
        </div>
        <Campo label="Horario de atención"><input className="input" value={form.horario} onChange={set('horario')} /></Campo>
        <Campo label="Recordar control cada (meses)">
          <input className="input w-28" type="number" min="1" max="24" value={form.mesesControl}
            onChange={(e) => setForm({ ...form, mesesControl: Math.max(1, Number(e.target.value) || 6) })} />
        </Campo>
      </div>
      {boton}
    </Seccion>
  )
}

export function Tratamientos() {
  const lista = useLiveQuery(() => db.tratamientos.orderBy('nombre').toArray(), [])
  const [nombre, setNombre] = useState('')
  const [precio, setPrecio] = useState('')
  async function agregar() {
    if (!nombre.trim()) return
    await db.tratamientos.add({ nombre: nombre.trim(), precio: Number(precio) || 0 })
    setNombre(''); setPrecio('')
  }
  return (
    <Seccion icono={<Stethoscope size={20} />} titulo="Tratamientos y precios"
      sub="Aparecen como botones al registrar una consulta; el precio se suma solo. Los precios iniciales son de ejemplo.">
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {lista?.map((t) => (
          <div key={t.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 p-2">
            <input className="input min-w-[13rem] flex-1 border-transparent px-2 py-1.5 hover:border-slate-200" defaultValue={t.nombre}
              onBlur={(e) => e.target.value.trim() && e.target.value !== t.nombre && db.tratamientos.update(t.id!, { nombre: e.target.value.trim() })} aria-label="Nombre" />
            <div className="ml-auto flex items-center gap-2">
            <span className="text-sm text-slate-500">Bs</span>
            <input className="input w-24 border-transparent px-2 py-1.5 text-right hover:border-slate-200" type="number" inputMode="decimal" min="0" defaultValue={t.precio}
              onBlur={(e) => Number(e.target.value) !== t.precio && db.tratamientos.update(t.id!, { precio: Number(e.target.value) || 0 })} aria-label="Precio" />
            <button className="btn-ghost h-11 w-11 shrink-0 justify-center p-0 text-slate-500 hover:text-rose-600" aria-label={`Eliminar ${t.nombre}`}
              onClick={() => borrarConDeshacer('tratamientos', t.id!, `“${t.nombre}” eliminado`)}><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <input className="input flex-1" placeholder="Nuevo tratamiento" value={nombre} onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && agregar()} />
        <input className="input w-24" placeholder="Bs" type="number" inputMode="decimal" min="0" value={precio} onChange={(e) => setPrecio(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && agregar()} />
        <button className="btn-soft w-11 justify-center px-0" onClick={agregar} aria-label="Agregar tratamiento"><Plus size={18} /></button>
      </div>
    </Seccion>
  )
}

/** Promedio real de minutos por motivo, según las atenciones terminadas (con hora de inicio y fin). */
function usePromediosReales() {
  return useLiveQuery(async () => {
    const acum = new Map<string, number[]>()
    for (const t of await db.turnos.where('estado').equals('atendido').toArray()) {
      if (!t.inicio || !t.fin || !t.motivo) continue
      const min = (t.fin - t.inicio) / 60000
      if (min < 2 || min > 180) continue // descarta olvidos de "terminar"
      const k = t.motivo.trim().toLowerCase()
      acum.set(k, [...(acum.get(k) ?? []), min])
    }
    return new Map([...acum].map(([k, v]) => [k, { minutos: Math.round(v.reduce((a, b) => a + b, 0) / v.length), veces: v.length }]))
  }, []) ?? new Map<string, { minutos: number; veces: number }>()
}

function MotivosTiempos() {
  const { form, setForm } = useFormConfig(true)
  const reales = usePromediosReales()
  const motivos = form.motivos ?? []
  const [nuevo, setNuevo] = useState('')
  const cambiar = (i: number, k: 'nombre' | 'minutos', v: string) =>
    setForm({ ...form, motivos: motivos.map((m, j) => (j === i ? { ...m, [k]: k === 'minutos' ? Math.max(1, Number(v) || 0) : v } : m)) })
  const conDatos = motivos.filter((m) => (reales.get(m.nombre.toLowerCase())?.veces ?? 0) >= 3)

  return (
    <Seccion icono={<Clock size={20} />} titulo="Motivos y tiempos de atención"
      sub="Cuánto suele durar cada motivo. Con esto se calcula a qué hora le toca a cada paciente (también a quienes tomaron turno con QR). Los cambios se guardan solos.">
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
        {motivos.map((m, i) => {
          const real = reales.get(m.nombre.toLowerCase())
          return (
            <div key={i} className="flex flex-wrap items-center gap-x-2 gap-y-1 p-2">
              <div className="min-w-[13rem] flex-1">
                <input className="input border-transparent px-2 py-1.5 hover:border-slate-200" value={m.nombre} aria-label="Motivo" onChange={(e) => cambiar(i, 'nombre', e.target.value)} />
                {real && <p className="px-2 text-xs text-slate-500">Real: {real.minutos} min ({real.veces} atenciones)</p>}
              </div>
              <div className="ml-auto flex items-center gap-2">
              <input className="input w-20 border-transparent px-2 py-1.5 text-right hover:border-slate-200" type="number" min="1" inputMode="numeric"
                value={m.minutos} aria-label={`Minutos de ${m.nombre}`} onChange={(e) => cambiar(i, 'minutos', e.target.value)} />
              <span className="text-sm text-slate-500">min</span>
              <button className="btn-ghost h-11 w-11 shrink-0 justify-center p-0 text-slate-500 hover:text-rose-600" aria-label={`Eliminar ${m.nombre}`}
                onClick={() => setForm({ ...form, motivos: motivos.filter((_, j) => j !== i) })}><Trash2 size={16} /></button>
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <input className="input flex-1" placeholder="Nuevo motivo (ej: Prótesis)" value={nuevo} onChange={(e) => setNuevo(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && nuevo.trim()) { setForm({ ...form, motivos: [...motivos, { nombre: nuevo.trim(), minutos: form.minutosPorDefecto ?? 20 }] }); setNuevo('') } }} />
        <button className="btn-soft w-11 justify-center px-0" aria-label="Agregar motivo" onClick={() => {
          if (!nuevo.trim()) return
          setForm({ ...form, motivos: [...motivos, { nombre: nuevo.trim(), minutos: form.minutosPorDefecto ?? 20 }] }); setNuevo('')
        }}><Plus size={18} /></button>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <span className="text-sm text-slate-600">Fichas sin motivo o no anotadas:</span>
        <input className="input w-20 px-2 py-1.5 text-right" type="number" min="1" inputMode="numeric" aria-label="Minutos sin motivo"
          value={form.minutosPorDefecto ?? 20} onChange={(e) => setForm({ ...form, minutosPorDefecto: Math.max(1, Number(e.target.value) || 0) })} />
        <span className="text-sm text-slate-500">min</span>
      </div>
      {conDatos.length > 0 && (
        <button className="btn-ghost mt-3 min-h-11 px-3 text-sm text-teal-700" onClick={() => setForm({
          ...form, motivos: motivos.map((m) => {
            const r = reales.get(m.nombre.toLowerCase())
            return r && r.veces >= 3 ? { ...m, minutos: Math.max(5, Math.round(r.minutos / 5) * 5) } : m
          }),
        })}><Clock size={16} /> Usar los tiempos reales ({conDatos.length} motivo{conDatos.length === 1 ? '' : 's'} con datos)</button>
      )}
    </Seccion>
  )
}

function Medicamentos() {
  const lista = useLiveQuery(() => db.medicamentos.orderBy('nombre').toArray(), [])
  const [nombre, setNombre] = useState('')
  const [indicacion, setIndicacion] = useState('')
  const usaEjemplo = lista !== undefined && lista.length === 0

  // La lista de ejemplo se guarda recién al editarla (así no se duplica entre dispositivos)
  async function asegurarLista() {
    if ((await db.medicamentos.count()) === 0) await db.medicamentos.bulkAdd(MEDICAMENTOS_EJEMPLO.map((m) => ({ ...m })))
  }
  async function agregar() {
    if (!nombre.trim()) return
    await asegurarLista()
    await db.medicamentos.add({ nombre: nombre.trim(), indicacion: indicacion.trim() })
    setNombre(''); setIndicacion('')
  }

  return (
    <Seccion icono={<Pill size={20} />} titulo="Medicamentos frecuentes"
      sub="Aparecen como botones al hacer una receta. Revisa las dosis: la lista inicial es solo un ejemplo.">
      {usaEjemplo ? (
        <div className="space-y-3">
          <ul className="space-y-1 text-sm text-slate-600">
            {MEDICAMENTOS_EJEMPLO.map((m) => <li key={m.nombre}><b>{m.nombre}</b> · {m.indicacion}</li>)}
          </ul>
          <button className="btn-soft" onClick={asegurarLista}>Editar esta lista</button>
        </div>
      ) : (
        <>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {lista?.map((m) => (
              <div key={m.id} className="flex items-start gap-2 p-2">
                <div className="min-w-0 flex-1 space-y-1">
                  <input className="input border-transparent px-2 py-1 font-semibold hover:border-slate-200" defaultValue={m.nombre} aria-label="Medicamento"
                    onBlur={(e) => e.target.value.trim() && e.target.value !== m.nombre && db.medicamentos.update(m.id!, { nombre: e.target.value.trim() })} />
                  <input className="input border-transparent px-2 py-1 text-sm text-slate-600 hover:border-slate-200" defaultValue={m.indicacion} aria-label="Indicación"
                    onBlur={(e) => e.target.value !== m.indicacion && db.medicamentos.update(m.id!, { indicacion: e.target.value.trim() })} />
                </div>
                <button className="btn-ghost h-11 w-11 shrink-0 justify-center p-0 text-slate-500 hover:text-rose-600" aria-label={`Eliminar ${m.nombre}`}
                  onClick={() => borrarConDeshacer('medicamentos', m.id!, `“${m.nombre}” eliminado`)}><Trash2 size={16} /></button>
              </div>
            ))}
          </div>
          <div className="mt-3 space-y-2">
            <input className="input" placeholder="Nuevo medicamento (ej: Dexametasona 4 mg)" value={nombre} onChange={(e) => setNombre(e.target.value)} />
            <div className="flex gap-2">
              <input className="input flex-1" placeholder="Indicación (dosis, frecuencia, días)" value={indicacion} onChange={(e) => setIndicacion(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && agregar()} />
              <button className="btn-soft px-3" onClick={agregar} aria-label="Agregar medicamento"><Plus size={18} /></button>
            </div>
          </div>
        </>
      )}
    </Seccion>
  )
}

const PLANTILLAS: { k: keyof Config['plantillas']; titulo: string; extra: Record<string, string> }[] = [
  { k: 'cita', titulo: 'Recordatorio de cita', extra: { fecha: 'lunes, 16 de noviembre', hora: '10:00' } },
  { k: 'control', titulo: 'Aviso de control', extra: {} },
  { k: 'saldo', titulo: 'Saldo pendiente', extra: { saldo: '150' } },
]

function Plantillas() {
  const { form, setForm, boton } = useFormConfig()
  const ejemplo = { nombre: 'María' }
  return (
    <Seccion icono={<MessageCircle size={20} />} titulo="Mensajes de WhatsApp"
      sub="Se abren listos en WhatsApp Business; solo tocas Enviar. Puedes usar: {nombre} {consultorio} {dentista} {horario} {direccion} {telefono} {fecha} {hora} {saldo}">
      <div className="space-y-4">
        {PLANTILLAS.map(({ k, titulo, extra }) => (
          <div key={k}>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="label mb-0">{titulo}</span>
              <button className="text-xs text-slate-500 hover:text-teal-700"
                onClick={() => setForm({ ...form, plantillas: { ...form.plantillas, [k]: CONFIG_INICIAL.plantillas[k] } })}>Restablecer</button>
            </div>
            <textarea className="input" rows={3} aria-label={titulo} value={form.plantillas[k]}
              onChange={(e) => setForm({ ...form, plantillas: { ...form.plantillas, [k]: e.target.value } })} />
            <p className="mt-1.5 rounded-xl rounded-tl-sm bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              {rellenar(form.plantillas[k], { ...varsPlantilla(form), ...ejemplo, ...extra })}
            </p>
          </div>
        ))}
      </div>
      {boton}
    </Seccion>
  )
}

function Respaldo() {
  const input = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const { sesion } = useSync()
  const { ultimo } = useRespaldo()

  async function guardar() {
    const r = await guardarRespaldo()
    if (r !== 'cancelado') setMsg(r === 'compartido' ? 'Copia guardada.' : 'Copia descargada. Súbela a Google Drive o envíatela por correo.')
  }

  async function restaurar(file?: File) {
    if (!file) return
    if (!(await confirmar({ titulo: '¿Restaurar este respaldo?', texto: `Reemplazará todos los datos actuales${sesion ? ', también en la nube y en tus otros dispositivos' : ''}.`, si: 'Restaurar', peligro: true }))) return
    try {
      await importarRespaldo(JSON.parse(await file.text()))
      setMsg('Datos restaurados correctamente.')
    } catch (e) {
      setMsg(`Error: ${(e as Error).message}`)
    }
  }

  return (
    <Seccion icono={<ShieldCheck size={20} />} titulo="Respaldo de datos"
      sub={sesion
        ? 'Tus datos ya están en la nube. Además, una copia semanal en Google Drive te protege por si algo falla. La sala de espera te lo recuerda cada 7 días.'
        : 'Sin cuenta, los datos se guardan solo en este dispositivo. Guarda una copia cada semana en Google Drive: la sala de espera te lo recuerda.'}>
      <p className="mb-3 text-sm text-slate-600">Última copia en este dispositivo: <b>{ultimo ? `${fechaCorta(ultimo)} ${hora(ultimo)}` : 'nunca'}</b></p>
      <div className="flex flex-wrap gap-2">
        <button className="btn-primary" onClick={guardar}><Download size={18} /> Guardar copia en Drive</button>
        <button className="btn-soft" onClick={() => input.current?.click()}><Upload size={18} /> Restaurar</button>
        <input ref={input} type="file" accept="application/json,text/plain,.json,.txt" hidden onChange={(e) => { restaurar(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {msg && <p className="mt-3 text-sm font-medium text-teal-700">{msg}</p>}
      <p className="mt-3 text-xs text-slate-500">En el celular se abre el menú de compartir: elige <b>Drive</b> y la carpeta. La copia incluye pacientes, historial, citas, caja e inventario. Las fotos completas quedan en la nube (en la copia van sus miniaturas).</p>
    </Seccion>
  )
}

/** Modo claro, oscuro o automático (según el celular). Se guarda en este dispositivo. */
function Apariencia() {
  const [tema, setTema] = useState(() => { try { return localStorage.getItem('tema') ?? 'auto' } catch { return 'auto' } })
  function elegir(t: string) {
    setTema(t)
    try { t === 'auto' ? localStorage.removeItem('tema') : localStorage.setItem('tema', t) } catch { /* sin almacenamiento */ }
    if (t === 'auto') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = t === 'claro' ? 'light' : 'dark'
  }
  return (
    <div className="mt-5 border-t border-slate-100 pt-4">
      <span className="label">Apariencia</span>
      <div className="grid grid-cols-3 rounded-xl bg-slate-100 p-1" role="radiogroup" aria-label="Apariencia">
        {([['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']] as const).map(([k, l]) => (
          <button key={k} role="radio" aria-checked={tema === k} onClick={() => elegir(k)}
            className={`rounded-lg py-2 text-sm font-semibold ${tema === k ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600'}`}>{l}</button>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-slate-500">Automático sigue el modo del celular.</p>
    </div>
  )
}
