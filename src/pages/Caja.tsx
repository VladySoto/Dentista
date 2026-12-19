import { useLiveQuery } from 'dexie-react-hooks'
import { Banknote, CalendarClock, MessageCircle, PhoneCall, Plus, Receipt, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import GastoForm from '../components/GastoForm'
import { Avatar, Encabezado, Modal } from '../components/ui'
import { avisoWhatsApp, calcularSaldo, cobrosSinNombre, db, hoy, METODOS, varsPlantilla, type MetodoPago, type Consulta, type Gasto, type Pago, type Paciente } from '../lib/db'
import { dinero, fechaCorta, hora } from '../lib/format'
import { useConfig } from '../lib/useConfig'
import { planesActivos } from '../lib/planes'

type Periodo = 'hoy' | 'mes'
type Pestana = 'dinero' | 'deudas' | 'controles'

function rango(periodo: Periodo) {
  const d = new Date()
  const inicio = periodo === 'hoy' ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : new Date(d.getFullYear(), d.getMonth(), 1)
  const fin = periodo === 'hoy' ? new Date(inicio.getTime() + 86400000) : new Date(d.getFullYear(), d.getMonth() + 1, 1)
  return [inicio.getTime(), fin.getTime()] as const
}

function agrupar<T extends { pacienteId: number }>(filas: T[]) {
  const m = new Map<number, T[]>()
  for (const f of filas) m.set(f.pacienteId, [...(m.get(f.pacienteId) ?? []), f])
  return m
}

export default function Caja() {
  const config = useConfig()
  const [periodo, setPeriodo] = useState<Periodo>('hoy')
  const [gasto, setGasto] = useState<Gasto | 'nuevo' | null>(null)
  // La pestaña va en la dirección, así "atrás" y los enlaces llevan a la misma pestaña
  const [params, setParams] = useSearchParams()
  const pestana = (['dinero', 'deudas', 'controles'].includes(params.get('ver') ?? '') ? params.get('ver') : 'dinero') as Pestana
  const verPestana = (k: Pestana) => setParams(k === 'dinero' ? {} : { ver: k }, { replace: true })

  const datos = useLiveQuery(async () => {
    const [ini, fin] = rango(periodo)
    const [consultas, pagos, pacientes] = await Promise.all([db.consultas.toArray(), db.pagos.toArray(), db.pacientes.toArray()])
    const porId = new Map(pacientes.map((p) => [p.id!, p]))

    const movimientos = [
      ...consultas.filter((c) => c.fecha >= ini && c.fecha < fin && (c.pagado ?? 0) > 0)
        .map((c) => ({ fecha: c.fecha, pacienteId: c.pacienteId, concepto: c.tratamiento || c.motivo, monto: c.pagado!, metodo: c.metodoPago ?? 'efectivo' as MetodoPago })),
      ...pagos.filter((p) => p.fecha >= ini && p.fecha < fin)
        .map((p) => ({ fecha: p.fecha, pacienteId: p.pacienteId as number | undefined, concepto: `Abono${p.nota ? ` · ${p.nota}` : ''}`, monto: p.monto, metodo: p.metodo ?? 'efectivo' as MetodoPago })),
      ...(await cobrosSinNombre(ini, fin)).map((t) => ({
        fecha: t.fin ?? t.llegada, pacienteId: undefined, concepto: `Turno ${t.numero} sin nombre${t.cobro!.concepto ? ` · ${t.cobro!.concepto}` : ''}`,
        monto: t.cobro!.pagado, metodo: t.cobro!.metodo ?? 'efectivo' as MetodoPago,
      })),
    ].sort((a, b) => b.fecha - a.fecha)
    const atenciones = consultas.filter((c) => c.fecha >= ini && c.fecha < fin).length

    const cPorPac = agrupar<Consulta>(consultas)
    const pPorPac = agrupar<Pago>(pagos)
    const deudores = [...cPorPac.entries()]
      .map(([id, cs]) => ({
        p: porId.get(id), saldo: calcularSaldo(cs, pPorPac.get(id) ?? []),
        atrasadas: planesActivos(cs, pPorPac.get(id) ?? []).reduce((n, x) => n + x.e.atrasadas.length, 0),
      }))
      .filter((d): d is { p: Paciente; saldo: number; atrasadas: number } => !!d.p && d.saldo > 0)
      .sort((a, b) => b.saldo - a.saldo)

    // Controles: según la última consulta de cada paciente, que vencen en los próximos 14 días o ya vencieron
    const limite = new Date(); limite.setDate(limite.getDate() + 14)
    const controles = [...cPorPac.entries()]
      .map(([id, cs]) => ({ p: porId.get(id), ultima: cs.reduce((a, b) => (b.fecha > a.fecha ? b : a)) }))
      .filter((x): x is { p: Paciente; ultima: Consulta } => !!x.p && !!x.ultima.proximoControl && x.ultima.proximoControl <= hoy(limite))
      .sort((a, b) => a.ultima.proximoControl!.localeCompare(b.ultima.proximoControl!))

    const gastos = (await db.gastos.where('fecha').between(ini, fin).toArray()).sort((a, b) => b.fecha - a.fecha)

    return { movimientos, atenciones, deudores, controles, porId, gastos }
  }, [periodo])

  if (!datos) return null
  const total = datos.movimientos.reduce((s, m) => s + m.monto, 0)
  const porMetodo = datos.movimientos.reduce<Partial<Record<MetodoPago, number>>>((a, m) => ({ ...a, [m.metodo]: (a[m.metodo] ?? 0) + m.monto }), {})
  const porCobrar = datos.deudores.reduce((s, d) => s + d.saldo, 0)
  const totalGastos = datos.gastos.reduce((s, g) => s + g.monto, 0)
  const ganancia = total - totalGastos
  const vencidos = datos.controles.filter((x) => x.ultima.proximoControl! < hoy())
  const proximos = datos.controles.filter((x) => x.ultima.proximoControl! >= hoy())

  return (
    <>
      <Encabezado titulo="Caja" sub="Ingresos, gastos, deudas y controles"
        accion={<button className="btn-soft" onClick={() => setGasto('nuevo')}><Plus size={18} /> Gasto</button>} />

      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl bg-slate-200/60 p-1" role="tablist" aria-label="Secciones de caja">
        {([['dinero', 'Dinero', null], ['deudas', 'Deudas', datos.deudores.length], ['controles', 'Controles', datos.controles.length]] as const).map(([k, l, n]) => (
          <button key={k} role="tab" aria-selected={pestana === k} onClick={() => verPestana(k)}
            className={`flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-1 text-sm font-semibold transition ${pestana === k ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600'}`}>
            {l}{n ? <span className={`rounded-full px-1.5 text-xs leading-5 ${k === 'deudas' ? 'bg-rose-100 text-rose-800' : 'bg-sky-100 text-sky-800'}`}>{n}</span> : null}
          </button>
        ))}
      </div>

      {pestana === 'dinero' && (<>
      <div className="mb-4 grid grid-cols-2 rounded-xl border border-slate-200 bg-white p-1" aria-label="Periodo">
        {([['hoy', 'Hoy'], ['mes', 'Este mes']] as const).map(([k, l]) => (
          <button key={k} onClick={() => setPeriodo(k)}
            className={`min-h-11 rounded-lg text-sm font-semibold transition ${periodo === k ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600'}`}>{l}</button>
        ))}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3">
        <div className="tema-claro card col-span-2 border-transparent bg-gradient-to-br from-teal-700 to-cyan-800 p-5 text-white">
          <p className="text-sm text-teal-50">Cobrado {periodo === 'hoy' ? 'hoy' : 'este mes'}</p>
          <p className="text-3xl font-bold">Bs {dinero(total)}</p>
          <p className="mt-1 text-sm text-teal-50">{datos.atenciones === 0 ? 'Ninguna consulta registrada' : `${datos.atenciones} consulta${datos.atenciones === 1 ? '' : 's'} registrada${datos.atenciones === 1 ? '' : 's'}`}</p>
          {Object.keys(porMetodo).length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(Object.entries(porMetodo) as [MetodoPago, number][]).map(([k, v]) => (
                <span key={k} className="chip bg-white/15 text-white">{METODOS[k]} · Bs {dinero(v)}</span>
              ))}
            </div>
          )}
        </div>
        <div className="card p-4">
          <TrendingDown size={18} className="mb-1 text-orange-500" />
          <p className="text-xl font-bold">Bs {dinero(totalGastos)}</p>
          <p className="text-xs text-slate-500">Gastos {periodo === 'hoy' ? 'de hoy' : 'del mes'}</p>
        </div>
        <div className={`card p-4 ${ganancia < 0 ? 'border-rose-200 bg-rose-50' : ''}`}>
          {ganancia < 0 ? <TrendingDown size={18} className="mb-1 text-rose-500" /> : <TrendingUp size={18} className="mb-1 text-emerald-600" />}
          <p className={`text-xl font-bold ${ganancia < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{ganancia < 0 ? '−' : ''}Bs {dinero(Math.abs(ganancia))}</p>
          <p className="text-xs text-slate-500">Ganancia (cobrado − gastos)</p>
        </div>
        <button className="card p-4 text-left hover:bg-slate-50" onClick={() => verPestana('deudas')}>
          <Wallet size={18} className="mb-1 text-rose-500" />
          <p className="text-xl font-bold">Bs {dinero(porCobrar)}</p>
          <p className="text-xs text-slate-600">Por cobrar (total) ›</p>
        </button>
        <button className="card p-4 text-left hover:bg-slate-50" onClick={() => verPestana('controles')}>
          <CalendarClock size={18} className="mb-1 text-sky-500" />
          <p className="text-xl font-bold">{datos.controles.length}</p>
          <p className="text-xs text-slate-600">Controles por avisar ›</p>
        </button>
      </div>

      <Seccion titulo="Movimientos" icono={<Receipt size={16} />}>
        {datos.movimientos.length === 0 ? <p className="p-4 text-sm text-slate-500">Sin cobros en este periodo.</p> :
          datos.movimientos.map((m, i) => (
            <Link key={i} to={m.pacienteId ? `/pacientes/${m.pacienteId}` : '/'} className="flex items-center gap-3 p-3 hover:bg-slate-50">
              <span className="w-14 shrink-0 text-xs text-slate-500">{periodo === 'hoy' ? hora(m.fecha) : fechaCorta(m.fecha).replace(/ \d{4}$/, '')}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{m.pacienteId ? datos.porId.get(m.pacienteId)?.nombre : 'Sin nombre'}</p>
                <p className="truncate text-xs text-slate-500">{m.concepto}</p>
              </div>
              <span className="font-semibold text-emerald-700">+{dinero(m.monto)}</span>
            </Link>
          ))}
      </Seccion>

      <Seccion titulo="Gastos" icono={<TrendingDown size={16} />}>
        {datos.gastos.length === 0 ? (
          <div className="flex items-center justify-between gap-3 p-4">
            <p className="text-sm text-slate-500">Sin gastos en este periodo.</p>
            <button className="btn-soft min-h-11 px-3 text-sm" onClick={() => setGasto('nuevo')}><Plus size={15} /> Agregar gasto</button>
          </div>
        ) : datos.gastos.map((g) => (
          <button key={g.id} onClick={() => setGasto(g)} className="flex w-full items-center gap-3 p-3 text-left hover:bg-slate-50">
            <span className="w-14 shrink-0 text-xs text-slate-500">{fechaCorta(g.fecha).replace(/ \d{4}$/, '')}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{g.categoria}</p>
              {g.descripcion && <p className="truncate text-xs text-slate-500">{g.descripcion}</p>}
            </div>
            <span className="font-semibold text-orange-700">−{dinero(g.monto)}</span>
          </button>
        ))}
      </Seccion>

      </>)}

      {pestana === 'deudas' && (<>
        <div className="card mb-4 flex items-center gap-3 p-4">
          <Wallet size={22} className="text-rose-600" />
          <div><p className="text-xl font-bold">Bs {dinero(porCobrar)}</p><p className="text-sm text-slate-600">Le deben en total {datos.deudores.length} paciente{datos.deudores.length === 1 ? '' : 's'}</p></div>
        </div>
      <Seccion titulo="Pacientes que deben" icono={<Banknote size={16} />}>
        {datos.deudores.length === 0 ? <p className="p-4 text-sm text-slate-500">Nadie tiene deudas.</p> :
          datos.deudores.map(({ p, saldo, atrasadas }) => (
            <Fila key={p.id} p={p} detalle={`Debe Bs ${dinero(saldo)}${atrasadas ? ` · ${atrasadas} cuota${atrasadas === 1 ? '' : 's'} atrasada${atrasadas === 1 ? '' : 's'}` : ''}`} detalleCls="text-rose-600 font-semibold"
              wa={avisoWhatsApp(p, config.plantillas.saldo, { ...varsPlantilla(config, p), saldo: dinero(saldo) })} />
          ))}
      </Seccion>

      </>)}

      {pestana === 'controles' && (<>
        <Seccion titulo={`Para llamar (ya venció) · ${vencidos.length}`} icono={<PhoneCall size={16} />}>
          {vencidos.length === 0 ? <p className="p-4 text-sm text-slate-500">Nadie con el control vencido.</p> :
            vencidos.map(({ p, ultima }) => (
              <Fila key={p.id} p={p} detalle={`Venció el ${fechaCorta(ultima.proximoControl!)}`} detalleCls="text-rose-700 font-semibold"
                wa={avisoWhatsApp(p, config.plantillas.control, varsPlantilla(config, p))} />
            ))}
        </Seccion>
        <Seccion titulo={`Próximos 14 días · ${proximos.length}`} icono={<CalendarClock size={16} />}>
          {proximos.length === 0 ? <p className="p-4 text-sm text-slate-500">No hay controles próximos. Al guardar una consulta puede marcar “Recordar control”.</p> :
            proximos.map(({ p, ultima }) => (
              <Fila key={p.id} p={p} detalle={`Toca el ${fechaCorta(ultima.proximoControl!)}`}
                wa={avisoWhatsApp(p, config.plantillas.control, varsPlantilla(config, p))} />
            ))}
        </Seccion>
      </>)}
      <Modal abierto={!!gasto} onCerrar={() => setGasto(null)} titulo={gasto === 'nuevo' ? 'Nuevo gasto' : 'Editar gasto'}>
        {gasto && <GastoForm key={gasto === 'nuevo' ? 'nuevo' : gasto.id} inicial={gasto === 'nuevo' ? undefined : gasto} onListo={() => setGasto(null)} />}
      </Modal>
    </>
  )
}

function Seccion({ titulo, icono, children }: { titulo: string; icono: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="mb-6">
      <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">{icono}{titulo}</h2>
      <div className="card divide-y divide-slate-100 overflow-hidden">{children}</div>
    </section>
  )
}

function Fila({ p, detalle, detalleCls = '', wa }: { p: Paciente; detalle: string; detalleCls?: string; wa: string | null }) {
  return (
    <div className="flex items-center gap-3 p-3">
      <Link to={`/pacientes/${p.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
        <Avatar nombre={p.nombre} size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{p.nombre}</p>
          <p className={`truncate text-xs text-slate-500 ${detalleCls}`}>{detalle}</p>
        </div>
      </Link>
      {wa ? <a href={wa} target="_blank" rel="noreferrer" className="btn-soft min-h-11 px-3 text-sm"><MessageCircle size={15} /> Avisar</a>
        : <span className="text-xs text-slate-500">Sin teléfono</span>}
    </div>
  )
}
