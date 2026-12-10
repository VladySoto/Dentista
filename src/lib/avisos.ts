import { db, type Turno } from './db'
import { supabase } from './supabase'
import { esRemota } from './sync'

// Avisos «push» al celular del paciente: cuando el dentista llama una ficha, la
// función «avisos» de Supabase avisa al paciente con esa ficha y a los que siguen.

async function mensajeDeError(error: unknown) {
  const ctx = (error as { context?: Response }).context
  const estado = ctx?.status
  if (estado === 404) return 'Todavía no está creada la función «avisos» en Supabase.'
  if (estado === 401) return 'Vuelve a iniciar sesión en la nube e inténtalo de nuevo.'
  try {
    const cuerpo = await ctx?.json()
    if (cuerpo?.error) return String(cuerpo.error)
  } catch { /* sin detalle */ }
  return 'No se pudo conectar con Supabase. Revisa el internet e inténtalo de nuevo.'
}

/** Prueba la función «avisos» y, si responde, deja activados los avisos. Devuelve el error, o null si todo salió bien. */
export async function activarAvisosPush(): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke('avisos', { body: { accion: 'activar' } })
  if (error || !data?.ok) return mensajeDeError(error)
  await db.config.update('general', { avisosPush: true })
  return null
}

export function desactivarAvisosPush() {
  return db.config.update('general', { avisosPush: false })
}

async function avisarLlamado(fecha: string, numero: number) {
  try {
    const cfg = await db.config.get('general')
    if (!cfg?.avisosPush || !cfg.codigoQR) return
    const { data } = await supabase.auth.getSession()
    if (!data.session) return
    await supabase.functions.invoke('avisos', { body: { fecha, numero, origen: location.origin } })
  } catch { /* sin internet: el paciente igual lo ve si tiene la página abierta */ }
}

let iniciado = false
/** Cada vez que una ficha pasa a «en atención» en ESTE dispositivo, avisa a los pacientes. */
export function iniciarAvisos() {
  if (iniciado) return
  iniciado = true
  const llamar = (t: Partial<Turno>) => {
    if (t.estado === 'atencion' && t.fecha && (t.numero ?? 0) > 0) setTimeout(() => avisarLlamado(t.fecha!, t.numero!))
  }
  db.turnos.hook('creating', function (_k, obj, tx) {
    if (!esRemota(tx)) this.onsuccess = () => llamar(obj)
  })
  db.turnos.hook('updating', function (mods, _k, obj, tx) {
    const m = mods as Partial<Turno>
    if (!esRemota(tx) && m.estado === 'atencion' && obj.estado !== 'atencion') this.onsuccess = () => llamar({ ...obj, ...m })
  })
}
