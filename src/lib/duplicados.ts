/**
 * Pacientes repetidos: detecta posibles duplicados y los une en uno solo.
 */
import { db, type Paciente } from './db'
import { normalizar } from './format'

export type ParDuplicado = { a: Paciente; b: Paciente; razon: string }

const nombreClave = (n: string) => normalizar(n).replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim()
const telClave = (t?: string) => (t ?? '').replace(/\D/g, '').slice(-8)
const ciClave = (c?: string) => (c ?? '').replace(/[^0-9a-z]/gi, '').toLowerCase()

/** Distancia de edición (cuántas letras hay que cambiar para pasar de una palabra a otra). */
function distancia(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

const claveDescarte = (x: number, y: number) => `${Math.min(x, y)}-${Math.max(x, y)}`

/** Pares que probablemente son la misma persona (sin los que el dentista ya marcó como distintos). */
export async function buscarDuplicados(): Promise<ParDuplicado[]> {
  const pacientes = await db.pacientes.toArray()
  const descartados = new Set<string>(JSON.parse((await db.meta.get('noDuplicados'))?.valor ?? '[]'))
  const pares: ParDuplicado[] = []
  for (let i = 0; i < pacientes.length; i++) {
    for (let j = i + 1; j < pacientes.length; j++) {
      const a = pacientes[i], b = pacientes[j]
      if (descartados.has(claveDescarte(a.id!, b.id!))) continue
      const ca = ciClave(a.documento), cb = ciClave(b.documento)
      // Carnets distintos = personas distintas
      if (ca && cb && ca !== cb) continue
      const na = nombreClave(a.nombre), nb = nombreClave(b.nombre)
      let razon = ''
      if (ca && ca === cb) razon = 'Mismo carnet'
      else if (na === nb) razon = 'Mismo nombre'
      else if (telClave(a.telefono).length >= 7 && telClave(a.telefono) === telClave(b.telefono) && na.split(' ')[0] === nb.split(' ')[0]) razon = 'Mismo teléfono y nombre parecido'
      else if (na.length >= 8 && nb.length >= 8 && na.split(' ')[0] === nb.split(' ')[0] && distancia(na, nb) <= 2) razon = 'Nombre casi igual'
      if (razon) pares.push({ a, b, razon })
    }
  }
  return pares
}

/** Marca un par como "no son la misma persona" para no volver a sugerirlo. */
export async function noSonDuplicados(a: number, b: number) {
  const lista: string[] = JSON.parse((await db.meta.get('noDuplicados'))?.valor ?? '[]')
  lista.push(claveDescarte(a, b))
  await db.meta.put({ clave: 'noDuplicados', valor: JSON.stringify(lista) })
}

const TABLAS_DEL_PACIENTE = ['consultas', 'pagos', 'citas', 'turnos', 'documentos', 'archivos'] as const

/**
 * Une `otroId` dentro de `quedaId`: todo su historial pasa al que queda, se completan los datos
 * vacíos del que queda con los del otro, y el otro se elimina.
 */
export async function unirPacientes(quedaId: number, otroId: number) {
  await db.transaction('rw', [db.pacientes, db.odontogramas, ...TABLAS_DEL_PACIENTE.map((t) => db[t])], async () => {
    const queda = await db.pacientes.get(quedaId)
    const otro = await db.pacientes.get(otroId)
    if (!queda || !otro) throw new Error('No se encontró uno de los pacientes.')

    for (const t of TABLAS_DEL_PACIENTE) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (db[t] as any).where('pacienteId').equals(otroId).modify({ pacienteId: quedaId })
    }
    // Odontograma por día: si los dos tienen el mismo día, se conserva el del que queda
    const diasQueda = new Set((await db.odontogramas.where('pacienteId').equals(quedaId).toArray()).map((o) => o.fecha))
    for (const o of await db.odontogramas.where('pacienteId').equals(otroId).toArray()) {
      if (diasQueda.has(o.fecha)) await db.odontogramas.delete(o.id!)
      else await db.odontogramas.update(o.id!, { pacienteId: quedaId })
    }

    // Datos: se completan los vacíos; alergias, enfermedades, medicamentos y notas se suman
    const unido: Paciente = { ...queda }
    const campos = ['documento', 'telefono', 'fechaNacimiento', 'sexo', 'direccion', 'contactoNombre', 'contactoParentesco', 'contactoTelefono', 'denticion'] as const
    for (const c of campos) if (!unido[c] && otro[c]) (unido as unknown as Record<string, unknown>)[c] = otro[c]
    for (const c of ['alergias', 'enfermedades', 'medicamentos', 'notas'] as const) {
      const partes = [queda[c], otro[c]].map((x) => x?.trim()).filter((x): x is string => !!x)
      const unicas = partes.filter((x, i) => partes.findIndex((y) => normalizar(y) === normalizar(x)) === i)
      if (unicas.length) unido[c] = unicas.join('; ')
    }
    unido.dientes = { ...(otro.dientes ?? {}), ...(queda.dientes ?? {}) }
    unido.caras = { ...(otro.caras ?? {}), ...(queda.caras ?? {}) }
    unido.creado = Math.min(queda.creado, otro.creado)
    await db.pacientes.put(unido)
    await db.pacientes.delete(otroId)
  })
}
