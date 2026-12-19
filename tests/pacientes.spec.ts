import { test, expect, nuevoPaciente, sembrar, leer } from './ayuda'

test('borrar un tratamiento se puede deshacer', async ({ page: p }) => {
  await p.goto('/ajustes/atencion')
  const sec = p.locator('section', { hasText: 'Tratamientos y precios' })
  const nombres = sec.locator('input[aria-label="Nombre"]')
  await expect(sec.getByRole('button', { name: 'Eliminar Blanqueamiento' })).toBeVisible()
  const antes = await nombres.count()

  await sec.getByRole('button', { name: 'Eliminar Blanqueamiento' }).click()
  await expect(nombres).toHaveCount(antes - 1)
  await p.getByRole('button', { name: 'Deshacer' }).click()
  await expect(nombres).toHaveCount(antes)
  await expect(sec.getByRole('button', { name: 'Eliminar Blanqueamiento' })).toBeVisible()
})

test('eliminar un paciente pide confirmación', async ({ page: p }) => {
  await nuevoPaciente(p, 'Prueba Borrar')
  await p.getByRole('button', { name: 'Datos' }).click()
  await p.getByRole('button', { name: 'Eliminar paciente' }).click()
  await expect(p.getByRole('alertdialog')).toBeVisible()
  await p.getByRole('button', { name: 'Cancelar' }).click()
  await expect(p.locator('h1')).toHaveText('Prueba Borrar')
})

test('detecta y une pacientes repetidos', async ({ page: p }) => {
  await p.goto('/pacientes')
  const ahora = Date.now()
  await sembrar(p, {
    pacientes: [
      { id: 1, nombre: 'Juan Pérez', documento: '1234567', alergias: 'Penicilina', creado: ahora - 9e8 },
      { id: 2, nombre: 'juan perez', telefono: '71234567', alergias: 'Látex', creado: ahora },
      { id: 4, nombre: 'María López', documento: '555', creado: ahora },
      { id: 5, nombre: 'Maria Lopez', documento: '666', creado: ahora }, // otro carnet: no es la misma
      { id: 6, nombre: 'Ana Quispe', creado: ahora },
      { id: 7, nombre: 'Ana Quispe', creado: ahora },
    ],
    consultas: [
      { id: 10, pacienteId: 1, fecha: ahora, motivo: 'Limpieza' },
      { id: 12, pacienteId: 2, fecha: ahora, motivo: 'Resina', costo: 200 },
    ],
    pagos: [{ id: 20, pacienteId: 2, fecha: ahora, monto: 50 }],
  })

  await expect(p.getByText(/posibles pacientes repetidos/)).toBeVisible()
  await p.getByRole('button', { name: /Revisar/ }).click()
  const pares = p.locator('.fixed .rounded-2xl.border')
  await expect(pares).toHaveCount(2)
  await expect(pares.filter({ hasText: 'María López' })).toHaveCount(0)

  await pares.filter({ hasText: 'Ana Quispe' }).getByRole('button', { name: 'No son la misma persona' }).click()
  await expect(pares).toHaveCount(1)
  await pares.first().getByRole('button', { name: 'Unir' }).click()
  await p.getByRole('alertdialog').getByRole('button', { name: 'Unir pacientes' }).click()

  await expect.poll(async () => (await leer(p, 'pacientes')).length).toBe(5)
  const juan = (await leer(p, 'pacientes')).find((x) => x.id === 1)
  expect(juan).toMatchObject({ telefono: '71234567' })
  expect(juan.alergias).toContain('Penicilina')
  expect(juan.alergias).toContain('Látex')
  expect((await leer(p, 'consultas')).map((c) => c.pacienteId)).toEqual([1, 1])
  expect((await leer(p, 'pagos')).map((c) => c.pacienteId)).toEqual([1])
})

test('la búsqueda rápida encuentra pacientes y pantallas', async ({ page: p }) => {
  await p.goto('/caja')
  await sembrar(p, {
    meta: [{ clave: 'asistente', valor: 'visto' }],
    pacientes: [
      { id: 1, nombre: 'Ana Quispe', documento: '4455667', alergias: 'Penicilina', creado: Date.now() },
      { id: 2, nombre: 'Andrés Mamani', telefono: '71234567', creado: Date.now() },
    ],
  })
  const caja = p.getByRole('textbox', { name: 'Buscar' })
  const dialogo = p.getByRole('dialog', { name: 'Buscar' })

  await p.getByRole('button', { name: 'Buscar paciente o pantalla' }).click()
  await caja.fill('7123')
  await expect(dialogo.getByText('Andrés Mamani')).toBeVisible()
  await expect(dialogo.getByText('Ana Quispe')).toHaveCount(0)

  await caja.fill('4455')
  await expect(dialogo.getByText('Ana Quispe')).toBeVisible()
  await p.keyboard.press('Enter')
  await expect(p).toHaveURL(/\/pacientes\/1$/)
  await expect(dialogo).toBeHidden()

  await p.getByRole('button', { name: 'Buscar paciente o pantalla' }).click()
  await expect(dialogo).toBeVisible()
  await caja.fill('precios')
  await expect(dialogo.getByText(/precios/i).first()).toBeVisible()
  console.log('DIAG antes', JSON.stringify(await p.evaluate(() => ({ foco: document.activeElement?.outerHTML.slice(0, 150), valor: (document.activeElement as HTMLInputElement)?.value, url: location.href, botones: [...document.querySelectorAll('[role=dialog] button')].map((b) => b.textContent).join(' | ') }))))
  await p.keyboard.press('Enter')
  await p.waitForTimeout(1500)
  console.log('DIAG despues', JSON.stringify(await p.evaluate(() => ({ url: location.href, dialogo: !!document.querySelector('[role=dialog]'), h1: document.querySelector('h1')?.textContent, main: document.querySelector('main')?.textContent?.slice(0, 200) }))))
  await expect(p).toHaveURL(/\/ajustes\//)
})
