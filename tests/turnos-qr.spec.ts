import { test, expect, modal, iniciarSesion, texto } from './ayuda'

test('el paciente registra su ficha con el QR y ve cuándo le toca', async ({ page: den, otroDispositivo, nube }) => {
  await iniciarSesion(den)
  await den.goto('/ajustes/qr')
  await den.getByRole('button', { name: 'Activar turnos por QR' }).click()
  const enlace = await den.locator('p.font-mono').innerText()
  expect(enlace).toContain('/t/')
  await expect.poll(() => nube.vivos('config')[0]?.data.codigoQR).toBeTruthy()

  // Carlos tiene la ficha de papel 3
  const pac = await otroDispositivo()
  await pac.goto(enlace)
  await pac.getByLabel(/Número de su ficha/).fill('3')
  await pac.getByLabel(/Su nombre y apellido/).fill('Carlos Huanca')
  await pac.getByRole('button', { name: 'Extracción' }).click()
  await pac.getByRole('button', { name: 'Registrar mi ficha' }).click()
  await expect(pac.getByText('Su ficha', { exact: false }).first()).toBeVisible()
  await expect.poll(() => texto(pac, 'body')).toMatch(/Faltan 2 fichas/)

  // Otra persona escribe el mismo número
  const otro = await otroDispositivo()
  await otro.goto(enlace)
  await otro.getByLabel(/Número de su ficha/).fill('3')
  await otro.getByLabel(/Su nombre y apellido/).fill('Pedro')
  await otro.getByRole('button', { name: 'Registrar mi ficha' }).click()
  await expect(otro.getByText(/ya está registrada a otro nombre/)).toBeVisible()

  // El dentista lo ve en la sala; las fichas 1 y 2 no vinieron
  await den.goto('/')
  await den.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect.poll(() => texto(den)).toMatch(/Ficha 3 Carlos Huanca/i)
  await den.getByRole('button', { name: /Llamar ficha 1/ }).click()
  await modal(den).getByRole('button', { name: /No vino: llamar la ficha 2/ }).click()
  await modal(den).getByRole('button', { name: /No vino: llamar la ficha 3/ }).click()

  // El celular de Carlos avisa que es su turno
  await expect
    .poll(async () => {
      await pac.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      return texto(pac, 'body')
    })
    .toContain('¡Es su turno!')

  // Alguien con la ficha 2 llega tarde
  const tarde = await otroDispositivo()
  await tarde.goto(enlace)
  await tarde.getByLabel(/Número de su ficha/).fill('2')
  await tarde.getByLabel(/Su nombre y apellido/).fill('Ana')
  await tarde.getByRole('button', { name: 'Registrar mi ficha' }).click()
  await expect(tarde.getByText(/ya fue llamada/)).toBeVisible()
})
