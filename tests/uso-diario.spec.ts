import { test, expect, iniciarSesion, modal, nuevoPaciente, sembrar } from './ayuda'

const dia = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

test('el celular avisa claro si algo no se guardó en la nube y deja reintentar', async ({ page: p, nube }) => {
  await p.goto('/')
  await expect(p.getByRole('link', { name: 'Nube: Sin nube' })).toBeVisible()
  await iniciarSesion(p)
  await p.goto('/')
  await expect(p.getByRole('link', { name: 'Nube: Guardado' })).toBeVisible()

  nube.caida = true
  await nuevoPaciente(p, 'Rosa Condori')
  await expect(p.getByRole('alert').filter({ hasText: 'No se pudo guardar en la nube' })).toBeVisible()
  await expect(p.getByRole('link', { name: 'Nube: No se guardó' })).toBeVisible()

  nube.caida = false
  await p.getByRole('button', { name: 'Reintentar' }).click()
  await expect(p.getByRole('link', { name: 'Nube: Guardado' })).toBeVisible()
  await expect(p.getByText('No se pudo guardar en la nube')).toHaveCount(0)
  expect(nube.vivos('pacientes').map((f) => f.data.nombre)).toEqual(['Rosa Condori'])
})

test('se recuerda a todos los de mañana uno tras otro', async ({ page: p, context }) => {
  await context.route(/wa\.me/, (r) => r.fulfill({ body: 'WhatsApp' }))
  await p.goto('/citas')
  await sembrar(p, {
    meta: [{ clave: 'asistente', valor: 'visto' }],
    pacientes: [
      { id: 1, nombre: 'Ana Quispe', telefono: '71111111', creado: Date.now() },
      { id: 2, nombre: 'Luis Mamani', telefono: '72222222', creado: Date.now() },
      { id: 3, nombre: 'Pedro Choque', creado: Date.now() },
    ],
    citas: [
      { id: 1, pacienteId: 1, fecha: dia(1), hora: '09:00', estado: 'pendiente' },
      { id: 2, pacienteId: 2, fecha: dia(1), hora: '10:00', estado: 'pendiente' },
      { id: 3, pacienteId: 3, fecha: dia(1), hora: '11:00', estado: 'pendiente' },
      { id: 4, pacienteId: 2, fecha: dia(2), hora: '09:00', estado: 'pendiente' },
    ],
  })
  await p.getByRole('button', { name: /Recordar a todos los de mañana/ }).click()
  const m = modal(p)
  await expect(m.getByText('Sin teléfono')).toBeVisible()

  const enviar = m.getByRole('link', { name: /^Enviar a / })
  await expect(enviar).toHaveText(/Ana Quispe/)
  expect(await enviar.getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\d+\?text=/)
  const [w1] = await Promise.all([context.waitForEvent('page'), enviar.click()])
  await w1.close()
  await expect(enviar).toHaveText(/Luis Mamani/)
  const [w2] = await Promise.all([context.waitForEvent('page'), enviar.click()])
  await w2.close()
  await expect(m.getByText('Ya se avisó a todos los que tienen WhatsApp.')).toBeVisible()
  await expect(m.getByRole('link', { name: 'Enviado' })).toHaveCount(2)

  // Si sale de la pantalla y vuelve, no se repite
  await p.goto('/pacientes'); await p.goto('/citas')
  await expect(p.getByRole('button', { name: /3 citas · 2 avisados/ })).toBeVisible()
})

test('la caja separa dinero, deudas y controles vencidos', async ({ page: p }) => {
  await p.goto('/caja')
  const ahora = Date.now()
  await sembrar(p, {
    meta: [{ clave: 'asistente', valor: 'visto' }],
    pacientes: [
      { id: 1, nombre: 'Ana Quispe', telefono: '71111111', creado: ahora },
      { id: 2, nombre: 'Luis Mamani', telefono: '72222222', creado: ahora },
    ],
    consultas: [
      { id: 1, pacienteId: 1, fecha: ahora - 60000, motivo: 'Dolor', costo: 300, pagado: 100, proximoControl: dia(-3) },
      { id: 2, pacienteId: 2, fecha: ahora - 120000, motivo: 'Limpieza', costo: 120, pagado: 120, proximoControl: dia(5) },
    ],
  })
  await expect(p.getByText('Cobrado hoy')).toBeVisible()
  await expect(p.getByText('Bs 220', { exact: true }).first()).toBeVisible()
  await expect(p.getByText('2 consultas registradas')).toBeVisible()

  await p.getByRole('tab', { name: /Deudas/ }).click()
  await expect(p).toHaveURL(/ver=deudas/)
  await expect(p.getByText('Debe Bs 200')).toBeVisible()
  await expect(p.getByText('Luis Mamani')).toHaveCount(0)

  await p.getByRole('tab', { name: /Controles/ }).click()
  const llamar = p.locator('section').filter({ hasText: 'Para llamar' })
  await expect(llamar.getByText('Ana Quispe')).toBeVisible()
  await expect(p.locator('section').filter({ hasText: 'Próximos 14 días' }).getByText('Luis Mamani')).toBeVisible()
})
