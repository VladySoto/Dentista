import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ArrowRight, Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../lib/db'
import { normalizar } from '../lib/format'
import { Avatar } from './ui'

/** Atajos a pantallas: se buscan por su nombre y por palabras relacionadas. */
const ATAJOS: { titulo: string; ruta: string; palabras: string }[] = [
  { titulo: 'Sala de espera', ruta: '/', palabras: 'espera fila ficha llamar turno sala' },
  { titulo: 'Citas', ruta: '/citas', palabras: 'citas agenda reservas calendario' },
  { titulo: 'Pacientes', ruta: '/pacientes', palabras: 'pacientes lista nuevo paciente repetidos duplicados' },
  { titulo: 'Caja', ruta: '/caja', palabras: 'caja dinero cobros gastos deudas ganancia controles' },
  { titulo: 'Inventario', ruta: '/inventario', palabras: 'inventario materiales stock compras anestesia guantes' },
  { titulo: 'Reportes', ruta: '/reportes', palabras: 'reportes graficos excel mes contador' },
  { titulo: 'Ajustes → Consultorio', ruta: '/ajustes/consultorio', palabras: 'ajustes consultorio nombre dentista matricula horario direccion' },
  { titulo: 'Ajustes → Atención y precios', ruta: '/ajustes/atencion', palabras: 'precios tratamientos tiempos motivos medicamentos' },
  { titulo: 'Ajustes → QR de la sala', ruta: '/ajustes/qr', palabras: 'qr cartel imprimir turnos pacientes' },
  { titulo: 'Imprimir cartel del QR', ruta: '/cartel', palabras: 'cartel imprimir qr' },
  { titulo: 'Ajustes → Cobros', ruta: '/ajustes/cobros', palabras: 'cobro qr banco pagar' },
  { titulo: 'Ajustes → Mensajes de WhatsApp', ruta: '/ajustes/mensajes', palabras: 'whatsapp mensajes recordatorio plantillas' },
  { titulo: 'Ajustes → Seguridad', ruta: '/ajustes/seguridad', palabras: 'pin huella bloqueo seguridad' },
  { titulo: 'Ajustes → Nube y copias', ruta: '/ajustes/nube', palabras: 'nube cuenta sesion respaldo copia drive restaurar' },
  { titulo: 'Ajustes → App', ruta: '/ajustes/app', palabras: 'instalar version oscuro claro apariencia tema' },
]

export default function BuscadorGlobal({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => { if (abierto) { setQ(''); setSel(0); setTimeout(() => input.current?.focus(), 30) } }, [abierto])

  const t = normalizar(q.trim())
  // La búsqueda tarda un instante: se guarda para qué texto es, así no se muestra (ni se abre con Enter) un resultado viejo
  const encontrados = useLiveQuery(async () => {
    if (t.length < 2) return { t, lista: [] }
    const todos = await db.pacientes.toArray()
    return { t, lista: todos.filter((p) => normalizar(p.nombre).includes(t) || p.documento?.includes(t) || p.telefono?.replace(/\D/g, '').includes(t.replace(/\D/g, '') || '\u0000')).slice(0, 7) }
  }, [t])
  const pacientes = encontrados?.t === t ? encontrados.lista : []
  const atajos = t ? ATAJOS.filter((a) => normalizar(a.titulo + ' ' + a.palabras).includes(t)).slice(0, 5) : ATAJOS.slice(0, 6)
  const resultados = [
    ...pacientes.map((p) => ({ clave: `p${p.id}`, ruta: `/pacientes/${p.id}`, paciente: p })),
    ...atajos.map((a) => ({ clave: a.ruta, ruta: a.ruta, atajo: a })),
  ]

  function ir(ruta: string) { onCerrar(); navigate(ruta) }

  useEffect(() => { setSel(0) }, [q])

  if (!abierto) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-[8vh]" role="dialog" aria-modal="true" aria-label="Buscar">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onCerrar} />
      <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4">
          <Search size={20} className="shrink-0 text-slate-500" />
          <input ref={input} className="w-full bg-transparent py-4 text-base outline-none" placeholder="Paciente (nombre, carnet o teléfono) o pantalla…"
            value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar"
            onKeyDown={(e) => {
              if (e.key === 'Escape') onCerrar()
              else if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, resultados.length - 1)) }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)) }
              else if (e.key === 'Enter' && resultados[sel]) ir(resultados[sel].ruta)
            }} />
          <button className="btn-ghost -mr-2 p-2" onClick={onCerrar} aria-label="Cerrar búsqueda"><X size={20} /></button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {t.length >= 2 && pacientes.length === 0 && atajos.length === 0 && <p className="p-4 text-center text-sm text-slate-500">Sin resultados para “{q}”.</p>}
          {pacientes.length > 0 && <p className="px-2 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Pacientes</p>}
          {resultados.map((r, i) => (
            <div key={r.clave}>
              {'atajo' in r && i === pacientes.length && <p className="px-2 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{t ? 'Pantallas' : 'Ir a'}</p>}
              <button onClick={() => ir(r.ruta)} onMouseEnter={() => setSel(i)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${sel === i ? 'bg-teal-50' : ''}`}>
                {'paciente' in r && r.paciente ? (
                  <>
                    <Avatar nombre={r.paciente.nombre} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 truncate font-medium">{r.paciente.nombre}
                        {r.paciente.alergias && <AlertTriangle size={14} className="shrink-0 text-amber-500" aria-label="Tiene alergias" />}</span>
                      <span className="block truncate text-xs text-slate-500">{[r.paciente.documento && `CI ${r.paciente.documento}`, r.paciente.telefono].filter(Boolean).join(' · ') || 'Sin carnet ni teléfono'}</span>
                    </span>
                  </>
                ) : (
                  <span className="flex-1 text-sm font-medium">{'atajo' in r ? r.atajo?.titulo : ''}</span>
                )}
                <ArrowRight size={16} className="text-slate-500" />
              </button>
            </div>
          ))}
        </div>
        <p className="hidden border-t border-slate-100 px-4 py-2 text-xs text-slate-500 md:block">↑ ↓ para moverte · Enter para abrir · Esc para cerrar · Ctrl+K para abrir desde cualquier lado</p>
      </div>
    </div>
  )
}
