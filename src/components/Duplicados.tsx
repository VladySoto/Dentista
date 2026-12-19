import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Merge, Users } from 'lucide-react'
import { useState } from 'react'
import { db, type Paciente } from '../lib/db'
import { avisar, confirmar } from '../lib/dialogo'
import { buscarDuplicados, noSonDuplicados, unirPacientes, type ParDuplicado } from '../lib/duplicados'
import { fechaCorta } from '../lib/format'
import { Modal } from './ui'

/** Aviso en la lista de pacientes cuando hay posibles repetidos, y la pantalla para unirlos. */
export default function Duplicados() {
  const pares = useLiveQuery(buscarDuplicados, []) ?? []
  const [abierto, setAbierto] = useState(false)
  if (!pares.length && !abierto) return null
  return (
    <>
      {pares.length > 0 && (
        <button onClick={() => setAbierto(true)} className="mb-4 flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-left text-sm text-amber-900">
          <Users size={20} className="shrink-0 text-amber-600" />
          <span className="flex-1"><b>{pares.length === 1 ? '1 posible paciente repetido' : `${pares.length} posibles pacientes repetidos`}</b><br />Revisa y únelos para tener un solo historial.</span>
          <span className="btn bg-amber-700 min-h-11 px-3 text-sm text-white">Revisar</span>
        </button>
      )}
      <Modal abierto={abierto} onCerrar={() => setAbierto(false)} titulo="Pacientes repetidos">
        {pares.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500"><Check className="mx-auto mb-2 text-emerald-600" />No quedan pacientes repetidos.</p>
        ) : (
          <div className="space-y-4">
            {pares.map((par) => <Par key={`${par.a.id}-${par.b.id}`} par={par} />)}
          </div>
        )}
      </Modal>
    </>
  )
}

function Par({ par }: { par: ParDuplicado }) {
  const conteo = useLiveQuery(async () => ({
    a: await db.consultas.where('pacienteId').equals(par.a.id!).count(),
    b: await db.consultas.where('pacienteId').equals(par.b.id!).count(),
  }), [par.a.id, par.b.id])
  // Por defecto se conserva el que tiene más historial (o el más antiguo)
  const sugerido = conteo && conteo.b > conteo.a ? par.b.id! : conteo && conteo.a > conteo.b ? par.a.id! : (par.a.creado <= par.b.creado ? par.a.id! : par.b.id!)
  const [queda, setQueda] = useState<number | null>(null)
  const elegido = queda ?? sugerido
  const [ocupado, setOcupado] = useState(false)

  async function unir() {
    const conservar = elegido === par.a.id ? par.a : par.b
    const otro = elegido === par.a.id ? par.b : par.a
    if (!(await confirmar({
      titulo: `¿Unir en “${conservar.nombre}”?`,
      texto: `Las consultas, pagos, citas, fotos y recetas de “${otro.nombre}” pasan a “${conservar.nombre}”, y “${otro.nombre}” se elimina. No se puede deshacer.`,
      si: 'Unir pacientes', peligro: true,
    }))) return
    setOcupado(true)
    try {
      await unirPacientes(conservar.id!, otro.id!)
      avisar(`Pacientes unidos en “${conservar.nombre}”`)
    } catch (e) {
      avisar((e as Error).message)
      setOcupado(false)
    }
  }

  const opcion = (p: Paciente, consultas?: number) => (
    <label key={p.id} className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 ${elegido === p.id ? 'border-teal-600 bg-teal-50' : 'border-slate-200'}`}>
      <input type="radio" className="mt-1 h-4 w-4 accent-teal-700" checked={elegido === p.id} onChange={() => setQueda(p.id!)} />
      <span className="min-w-0 text-sm">
        <span className="block font-semibold">{p.nombre}</span>
        <span className="block text-slate-500">{[p.documento && `CI ${p.documento}`, p.telefono].filter(Boolean).join(' · ') || 'Sin carnet ni teléfono'}</span>
        <span className="block text-xs text-slate-500">{consultas ?? '…'} consulta(s) · registrado {fechaCorta(p.creado)}</span>
      </span>
    </label>
  )

  return (
    <div className="rounded-2xl border border-slate-200 p-3">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-amber-700">{par.razon}</p>
      <p className="mb-2 text-sm text-slate-600">¿Cuál conservar?</p>
      <div className="space-y-2">{opcion(par.a, conteo?.a)}{opcion(par.b, conteo?.b)}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-primary flex-1" disabled={ocupado} onClick={unir}><Merge size={17} /> Unir</button>
        <button className="btn-ghost flex-1" disabled={ocupado} onClick={() => noSonDuplicados(par.a.id!, par.b.id!)}>No son la misma persona</button>
      </div>
    </div>
  )
}
