import { hoy, type Consulta, type Pago } from './db'

export interface Cuota { n: number; vence: string; monto: number; pagada: boolean; parcial: number }

/** Suma meses a una fecha YYYY-MM-DD sin saltar de mes (31 ene + 1 mes = 28/29 feb). */
export function mesesDespues(fecha: string, meses: number) {
  const [a, m, d] = fecha.split('-').map(Number)
  const ultimo = new Date(a, m - 1 + meses + 1, 0).getDate()
  return hoy(new Date(a, m - 1 + meses, Math.min(d, ultimo)))
}

/** Estado de un plan de pagos: cuotas, cuánto se pagó y qué está atrasado. */
export function estadoPlan(c: Consulta, pagos: Pago[], hoyStr = hoy()) {
  const plan = c.plan!
  const total = c.costo ?? 0
  const adelanto = c.pagado ?? 0
  const abonado = pagos.filter((p) => p.consultaId === c.id).reduce((s, p) => s + p.monto, 0)
  const resto = Math.max(0, total - adelanto)
  const base = Math.floor((resto / plan.cuotas) * 100) / 100
  let disponible = abonado
  const cuotas: Cuota[] = Array.from({ length: plan.cuotas }, (_, i) => {
    // La última cuota se lleva los centavos que sobran del redondeo
    const monto = i === plan.cuotas - 1 ? Math.round((resto - base * (plan.cuotas - 1)) * 100) / 100 : base
    const cubre = Math.min(monto, Math.max(0, disponible))
    disponible -= cubre
    return { n: i + 1, vence: mesesDespues(plan.primera, i), monto, pagada: cubre >= monto - 0.005, parcial: cubre }
  })
  const pagado = Math.min(total, adelanto + abonado)
  const siguiente = cuotas.find((q) => !q.pagada)
  const atrasadas = cuotas.filter((q) => !q.pagada && q.vence < hoyStr)
  return {
    total, adelanto, pagado, saldo: Math.max(0, total - pagado), cuotas, siguiente, atrasadas,
    /** Lo que falta de la cuota que toca (descuenta lo ya abonado a ella). */
    porCobrar: siguiente ? Math.round((siguiente.monto - siguiente.parcial) * 100) / 100 : 0,
    atrasado: Math.round(atrasadas.reduce((s, q) => s + q.monto - q.parcial, 0) * 100) / 100,
  }
}

/** Planes con saldo de un paciente (los terminados no se muestran). */
export function planesActivos(consultas: Consulta[], pagos: Pago[]) {
  return consultas.filter((c) => c.plan && c.plan.cuotas > 0)
    .map((c) => ({ c, e: estadoPlan(c, pagos) }))
    .filter((x) => x.e.saldo > 0)
    .sort((a, b) => a.c.fecha - b.c.fecha)
}
