import { test, expect, leer, modal, nuevoPaciente, sembrar } from './ayuda'

const dia = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const mesesAtras = (m: number) => { const d = new Date(); d.setMonth(d.getMonth() - m); d.setDate(Math.min(d.getDate(), 28)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

test('un tratamiento se paga en cuotas y se cobra cuota por cuota', async ({ page: p }) => {
  await nuevoPaciente(p, 'Carla Ticona')
  await p.getByRole('button', { name: 'Plan de pagos' }).click()
  const m = modal(p)
  await m.getByLabel('Tratamiento').fill('Ortodoncia')
  await m.getByLabel('Precio total (Bs)').fill('3000')
  await m.getByLabel('Adelanto hoy (Bs)').fill('600')
  await m.getByRole('button', { name: '6', exact: true }).click()
  await expect(m.getByText(/6 cuotas de Bs 400/)).toBeVisible()
  await m.getByRole('button', { name: 'Crear plan de pagos' }).click()

  const plan = p.getByRole('region', { name: 'Plan de pagos: Ortodoncia' })
  await expect(plan).toContainText(/Pagó Bs 600 de Bs 3[.,]?000/)
  await expect(plan).toContainText('Cuota 1 de 6: Bs 400')
  await expect(p.getByText(/Saldo pendiente: Bs 2[.,]?400/)).toBeVisible()

  await plan.getByRole('button', { name: 'Cobrar Bs 400' }).click()
  await expect(modal(p).getByLabel('Nota (opcional)')).toHaveValue('Cuota 1 de 6 · Ortodoncia')
  await modal(p).getByRole('button', { name: 'Guardar pago' }).click()
  await expect(plan).toContainText('Cuota 2 de 6: Bs 400')
  await expect(p.getByText(/Saldo pendiente: Bs 2[.,]?000/)).toBeVisible()

  const [pago] = await leer(p, 'pagos')
  const [consulta] = await leer(p, 'consultas')
  expect(pago).toMatchObject({ monto: 400, consultaId: consulta.id })
  expect(consulta).toMatchObject({ costo: 3000, pagado: 600, plan: { cuotas: 6 } })

  await plan.getByRole('button', { name: 'Ver todas las cuotas' }).click()
  await expect(plan.getByRole('listitem')).toHaveCount(7) // adelanto + 6 cuotas
})

test('las cuotas atrasadas y el resumen del día avisan al empezar', async ({ page: p }) => {
  await p.goto('/')
  await sembrar(p, {
    meta: [{ clave: 'asistente', valor: 'visto' }],
    config: [{ id: 'general', consultorio: 'Consultorio Dental', dentista: 'Dra. Flores', telefono: '', direccion: '', horario: '', mesesControl: 6, plantillas: { cita: '{nombre}', control: '{nombre}', saldo: '{nombre}' } }],
    pacientes: [{ id: 1, nombre: 'Ana Quispe', telefono: '71111111', creado: Date.now() }],
    consultas: [{ id: 1, pacienteId: 1, fecha: Date.now() - 100 * 86400000, motivo: 'Plan de pagos', tratamiento: 'Prótesis', costo: 1200, pagado: 0, plan: { cuotas: 4, primera: mesesAtras(3) } }],
    citas: [{ id: 1, pacienteId: 1, fecha: dia(0), hora: '16:00', estado: 'pendiente' }],
  })
  // La primera cuota fue hace 3 meses (día 28 como máximo): del 29 al 31 también venció la de este mes
  const atrasadas = new Date().getDate() > 28 ? 4 : 3
  await p.reload()
  const resumen = p.getByRole('region', { name: 'Resumen del día' })
  await expect(resumen).toContainText('Dra. Flores')
  await expect(resumen).toContainText('1 cita hoy · la primera a las 16:00')
  await expect(resumen).toContainText('1 paciente con cuotas atrasadas')

  await resumen.getByRole('link', { name: /cuotas atrasadas/ }).click()
  await expect(p).toHaveURL(/caja\?ver=deudas/)
  await expect(p.getByText(new RegExp(`Debe Bs 1[.,]?200 · ${atrasadas} cuotas atrasadas`))).toBeVisible()

  await p.goto('/pacientes/1')
  const plan = p.getByRole('region', { name: 'Plan de pagos: Prótesis' })
  await expect(plan).toContainText(atrasadas === 3 ? '3 cuotas atrasadas: Bs 900' : '4 cuotas atrasadas: Bs 1200')
  await expect(plan.getByRole('link', { name: 'Recordar cuota' })).toHaveAttribute('href', /wa\.me\/\d+\?text=.*cuota/)

  await p.goto('/')
  await resumen.getByRole('button', { name: 'Ocultar el resumen hasta mañana' }).click()
  await expect(resumen).toHaveCount(0)
  await p.reload()
  await expect(p.getByRole('button', { name: /Llamar ficha 1/ })).toBeVisible()
  await expect(resumen).toHaveCount(0)
})
