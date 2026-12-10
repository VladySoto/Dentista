import { test, expect, modal, nuevoPaciente, texto } from './ayuda'

test('la sala llama las fichas de papel en orden', async ({ page: p }) => {
  await nuevoPaciente(p, 'Juan Pérez')
  await p.goto('/')

  // Ficha 1: se atiende sin nombre y se cobra una limpieza
  await p.getByRole('button', { name: /Llamar ficha 1/ }).click()
  await modal(p).getByRole('button', { name: 'Atender sin nombre' }).click()
  await p.getByRole('button', { name: 'Terminar', exact: true }).click()
  await modal(p).getByRole('button', { name: /^Limpieza/ }).click()
  await modal(p).getByRole('button', { name: /Terminar y llamar ficha 2/ }).click()

  // Ficha 2: no vino
  await expect(p.getByRole('heading', { name: '¿Quién tiene la ficha 2?' })).toBeVisible()
  await modal(p).getByRole('button', { name: /No vino: llamar la ficha 3/ }).click()

  // Ficha 3: paciente nuevo en un toque
  await modal(p).getByPlaceholder('Nombre o carnet…').fill('Rosa Condori')
  await modal(p).getByRole('button', { name: 'Crear «Rosa Condori» y atender' }).click()
  await p.waitForURL(/pacientes\/\d+/)
  await expect(p.locator('h1')).toHaveText('Rosa Condori')

  // Mientras tanto se anota a Juan con la ficha 6
  await p.goto('/')
  await p.getByRole('button', { name: /Anotar paciente/ }).click()
  await modal(p).getByPlaceholder(/Nombre, CI/).fill('Juan')
  await modal(p).getByRole('button', { name: /Juan Pérez/ }).click()
  await modal(p).getByLabel(/Número de su ficha/).fill('6')
  await modal(p).getByRole('button', { name: 'Control' }).click()
  await modal(p).getByRole('button', { name: 'Anotar' }).click()
  await expect(p.getByText('Juan Pérez')).toBeVisible()

  // Rosa termina: guardar y llamar la ficha 4
  await p.locator('section', { hasText: 'En atención' }).getByRole('button', { name: 'Abrir ficha' }).click()
  await p.waitForURL(/pacientes\/\d+/)
  await p.getByRole('button', { name: 'Terminar consulta' }).click()
  await modal(p).getByRole('button', { name: /^Resina/ }).click()
  await modal(p).getByRole('button', { name: /Guardar y llamar ficha 4/ }).click()
  await expect(p.getByRole('heading', { name: '¿Quién tiene la ficha 4?' })).toBeVisible()
  await modal(p).getByRole('button', { name: 'Atender sin nombre' }).click()

  await expect.poll(() => texto(p)).toMatch(/Ficha 4 Última llamada/i)
  await expect.poll(() => texto(p)).toMatch(/Ficha 6 Juan Pérez/i) // sigue esperando con su número
  await expect.poll(() => texto(p)).toMatch(/Atendidos hoy.*Sin nombre.*Rosa Condori/i)
})

test('reiniciar la sala se puede deshacer', async ({ page: p }) => {
  await p.goto('/')
  await p.getByRole('button', { name: /Llamar ficha 1/ }).click()
  await modal(p).getByRole('button', { name: 'Atender sin nombre' }).click()
  await expect.poll(() => texto(p)).toMatch(/Ficha 1 Última llamada/i)

  await p.getByRole('button', { name: /Reiniciar/ }).first().click()
  await modal(p).getByRole('button', { name: /Reiniciar/ }).last().click()
  await expect(p.getByRole('button', { name: /Llamar ficha 1/ })).toBeVisible()

  await p.getByRole('button', { name: 'Deshacer' }).click()
  await expect.poll(() => texto(p)).toMatch(/Ficha 1 Última llamada/i) // vuelve todo como estaba
})
