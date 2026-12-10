import { test, expect, modal, iniciarSesion } from './ayuda'

test('avisos al celular: se activan y se envían al llamar una ficha', async ({ page: den, nube }) => {
  await iniciarSesion(den)
  await den.goto('/ajustes/qr')
  await den.getByRole('button', { name: 'Activar turnos por QR' }).click()

  // Sin la función creada en Supabase, explica qué falta
  nube.funcionAvisos = false
  await den.getByRole('button', { name: 'Activar avisos' }).click()
  await expect(den.getByRole('alert')).toHaveText(/Todavía no está creada la función «avisos»/)

  nube.funcionAvisos = true
  await den.getByRole('button', { name: 'Activar avisos' }).click()
  await expect(den.getByText(/Activos\. Al llamar una ficha/)).toBeVisible()
  expect(nube.llamadasAvisos).toEqual([{ accion: 'activar' }])

  // Llamar fichas avisa a los pacientes (la 1 y luego la 2 por «No vino»)
  await den.goto('/')
  await den.getByRole('button', { name: /Llamar ficha 1/ }).click()
  await modal(den).getByRole('button', { name: /No vino: llamar la ficha 2/ }).click()
  await expect.poll(() => nube.llamadasAvisos.slice(1).map((l) => l.numero)).toEqual([1, 2])
  expect(nube.llamadasAvisos[1]).toMatchObject({ fecha: expect.stringMatching(/^\d{4}-\d\d-\d\d$/), origen: 'http://localhost:4173' })
})

test('sin avisos activos no se llama a la función', async ({ page: den, nube }) => {
  await iniciarSesion(den)
  await den.goto('/')
  await den.getByRole('button', { name: /Llamar ficha 1/ }).click()
  await modal(den).getByRole('button', { name: 'Atender sin nombre' }).click()
  await den.waitForTimeout(500)
  expect(nube.llamadasAvisos).toEqual([])
})

test('el paciente ve el botón de avisos y la página sigue funcionando', async ({ page: den, otroDispositivo }) => {
  await iniciarSesion(den)
  await den.goto('/ajustes/qr')
  await den.getByRole('button', { name: 'Activar turnos por QR' }).click()
  const enlace = await den.locator('p.font-mono').innerText()
  await den.waitForTimeout(1000)

  const pac = await otroDispositivo()
  await pac.context().grantPermissions(['notifications'])
  await pac.goto(enlace)
  await pac.getByLabel(/Número de su ficha/).fill('2')
  await pac.getByLabel(/Su nombre y apellido/).fill('Luis')
  await pac.getByRole('button', { name: 'Registrar mi ficha' }).click()
  await pac.getByRole('button', { name: 'Avisarme cuando me toque' }).click()
  await expect(pac.getByText(/Le avisaremos/)).toBeVisible()
  await expect(pac.getByText('Falta 1 ficha')).toBeVisible()
})
