import { Cloud, CloudOff, LogOut, RefreshCw, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { cerrarSesion, crearCuenta, iniciarSesion, sincronizar, useSync } from '../lib/sync'
import { Campo } from './ui'
import { borrarDispositivo } from '../lib/bloqueo'
import { confirmar } from '../lib/dialogo'

export default function CuentaNube() {
  const s = useSync()
  const [modo, setModo] = useState<'entrar' | 'crear'>('entrar')
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; texto: string } | null>(null)
  const [cargando, setCargando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setCargando(true); setMsg(null)
    try {
      if (modo === 'entrar') await iniciarSesion(email.trim(), clave)
      else {
        const { requiereConfirmar } = await crearCuenta(email.trim(), clave)
        if (requiereConfirmar) setMsg({ ok: true, texto: 'Cuenta creada. Te enviamos un correo: ábrelo y toca el enlace para confirmar. Luego vuelve aquí e inicia sesión.' })
      }
    } catch (err) {
      setMsg({ ok: false, texto: (err as Error).message })
    } finally {
      setCargando(false)
    }
  }

  if (s.sesion) {
    const textoEstado = {
      apagado: 'Desconectado',
      sincronizando: 'Sincronizando…',
      ok: `Todo guardado en la nube${s.ultimo ? ` · ${new Date(s.ultimo).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' })}` : ''}`,
      'sin-conexion': 'Sin internet: los cambios se guardan aquí y se subirán solos',
      error: `No se pudo sincronizar${s.error ? `: ${s.error}` : ''}`,
    }[s.estado]
    return (
      <div className="space-y-3">
        <div className={`flex items-start gap-3 rounded-xl p-3 text-sm ${s.estado === 'error' ? 'bg-rose-50 text-rose-800' : s.estado === 'sin-conexion' ? 'bg-amber-50 text-amber-900' : 'bg-emerald-50 text-emerald-900'}`}>
          {s.estado === 'sin-conexion' || s.estado === 'error' ? <CloudOff size={20} className="shrink-0" /> : <Cloud size={20} className="shrink-0" />}
          <div className="min-w-0">
            <p className="font-semibold">{textoEstado}</p>
            <p className="truncate text-xs opacity-80">{s.sesion.user.email}{s.pendientes > 0 && ` · ${s.pendientes} cambio(s) por subir`}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn-soft" onClick={() => sincronizar()} disabled={s.estado === 'sincronizando'}>
            <RefreshCw size={17} className={s.estado === 'sincronizando' ? 'animate-spin' : ''} /> Sincronizar ahora
          </button>
          <button className="btn-ghost" onClick={async () => (await confirmar({ titulo: '¿Cerrar sesión en este dispositivo?', texto: 'Los datos se quedan guardados aquí y en la nube.', si: 'Cerrar sesión' })) && cerrarSesion()}>
            <LogOut size={17} /> Cerrar sesión
          </button>
        </div>
        <div className="border-t border-slate-100 pt-3">
          <button className="btn-ghost min-h-11 px-3 text-sm text-rose-600" onClick={async () => {
            const pendientes = s.pendientes > 0
            const ok = await confirmar({
              titulo: '¿Cerrar sesión y borrar los datos de este dispositivo?',
              texto: pendientes
                ? `⚠️ Hay ${s.pendientes} cambio(s) que todavía no se subieron a la nube y se perderán. Conéctate a internet y toca “Sincronizar ahora” antes, si puedes.`
                : 'Todo está guardado en la nube: podrás verlo de nuevo al iniciar sesión en cualquier dispositivo. Úsalo si el celular no es tuyo, se va a cambiar o se lo vas a dar a otra persona.',
              si: 'Cerrar sesión y borrar', peligro: true,
            })
            if (!ok) return
            try { await cerrarSesion() } catch { /* sin internet: igual se borra la sesión de este dispositivo */ }
            await borrarDispositivo()
          }}>
            <Trash2 size={15} /> Cerrar sesión y borrar los datos de este dispositivo
          </button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={enviar} className="space-y-3">
      <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1">
        {([['entrar', 'Iniciar sesión'], ['crear', 'Crear cuenta']] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => { setModo(k); setMsg(null) }}
            className={`rounded-lg py-2 text-sm font-semibold ${modo === k ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600'}`}>{l}</button>
        ))}
      </div>
      <Campo label="Correo"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Campo>
      <Campo label="Contraseña">
        <input className="input" type="password" autoComplete={modo === 'crear' ? 'new-password' : 'current-password'} required minLength={6} value={clave} onChange={(e) => setClave(e.target.value)} />
      </Campo>
      {msg && <p className={`rounded-xl p-3 text-sm ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>{msg.texto}</p>}
      <button className="btn-primary w-full" disabled={cargando}>{cargando ? 'Un momento…' : modo === 'entrar' ? 'Iniciar sesión' : 'Crear cuenta'}</button>
    </form>
  )
}

/** Pequeño indicador de estado para la barra de navegación. */
export function IndicadorNube() {
  const s = useSync()
  if (!s.sesion) return <span title="Sin cuenta: datos solo en este dispositivo" className="h-2 w-2 rounded-full bg-slate-300" />
  const color = { apagado: 'bg-slate-300', sincronizando: 'bg-sky-400 animate-pulse', ok: 'bg-emerald-500', 'sin-conexion': 'bg-amber-400', error: 'bg-rose-500' }[s.estado]
  return <span title={s.estado} className={`h-2 w-2 rounded-full ${color}`} />
}

/** Estado de la nube en palabras, para el encabezado del celular. */
export function EstadoNube() {
  const s = useSync()
  const [texto, clase] = !s.sesion
    ? ['Sin nube', 'bg-slate-100 text-slate-700']
    : s.estado === 'error' ? ['No se guardó', 'bg-rose-100 text-rose-800']
    : s.estado === 'sin-conexion' ? ['Sin internet', 'bg-amber-100 text-amber-900']
    : s.estado === 'sincronizando' || s.pendientes > 0 ? ['Guardando…', 'bg-sky-100 text-sky-900']
    : ['Guardado', 'bg-emerald-100 text-emerald-900']
  return (
    <Link to="/ajustes/nube" className="flex min-h-11 shrink-0 items-center" aria-label={`Nube: ${texto}`}>
      <span className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-semibold ${clase}`}>
        {s.sesion && s.estado !== 'error' && s.estado !== 'sin-conexion' ? <Cloud size={15} /> : <CloudOff size={15} />} {texto}
      </span>
    </Link>
  )
}

/** Franja visible cuando hay cambios que no llegaron a la nube. */
export function AvisoNube() {
  const s = useSync()
  if (!s.sesion) return null
  if (s.estado === 'error') return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-rose-900">
      <CloudOff size={22} className="shrink-0" />
      <p className="min-w-0 flex-1 text-sm"><b>No se pudo guardar en la nube.</b> {s.pendientes > 0 && `${s.pendientes} cambio${s.pendientes === 1 ? '' : 's'} siguen solo en este equipo.`}</p>
      <button className="btn-primary min-h-11 bg-rose-700 px-4 hover:bg-rose-800" onClick={() => sincronizar().catch(() => {})}><RefreshCw size={16} /> Reintentar</button>
    </div>
  )
  if (s.estado === 'sin-conexion' && s.pendientes > 0) return (
    <div role="status" className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
      <CloudOff size={22} className="shrink-0" />
      <p className="text-sm"><b>Sin internet.</b> {s.pendientes} cambio{s.pendientes === 1 ? '' : 's'} se guardará{s.pendientes === 1 ? '' : 'n'} en la nube cuando vuelva la conexión.</p>
    </div>
  )
  return null
}
