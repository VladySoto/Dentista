import { test, expect, iniciarSesion, nuevoPaciente } from './ayuda'
import type { Page } from '@playwright/test'

async function pacientes(p: Page) {
  await p.goto('/pacientes')
  await p.waitForTimeout(300)
  return (await p.locator('a[href^="/pacientes/"] p.font-semibold').allInnerTexts()).map((s) => s.trim()).sort()
}
async function sincronizar(p: Page) {
  await p.goto('/ajustes/nube')
  await p.getByRole('button', { name: 'Sincronizar ahora' }).click()
  await expect(p.getByText(/Todo guardado en la nube/)).toBeVisible()
}

test('los datos se comparten entre el celular y la PC', async ({ page: cel, otroDispositivo, nube }) => {
  await nuevoPaciente(cel, 'Ana Quispe')
  await iniciarSesion(cel)
  expect(nube.vivos('pacientes').map((f) => f.data.nombre)).toEqual(['Ana Quispe'])

  const pc = await otroDispositivo()
  await iniciarSesion(pc)
  expect(await pacientes(pc)).toEqual(['Ana Quispe'])

  await nuevoPaciente(pc, 'Luis Mamani')
  await expect.poll(() => nube.vivos('pacientes').length).toBe(2)
  await sincronizar(cel)
  expect(await pacientes(cel)).toEqual(['Ana Quispe', 'Luis Mamani'])

  // Sin internet guarda en el celular y sube al volver
  nube.caida = true
  await nuevoPaciente(cel, 'Rosa Condori')
  await cel.waitForTimeout(500)
  expect(nube.vivos('pacientes').some((f) => f.data.nombre === 'Rosa Condori')).toBe(false)
  nube.caida = false
  await cel.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(() => nube.vivos('pacientes').some((f) => f.data.nombre === 'Rosa Condori')).toBe(true)
})

test('cerrar sesión y borrar deja el dispositivo vacío, pero la nube conserva todo', async ({ page: p, nube }) => {
  await iniciarSesion(p)
  await nuevoPaciente(p, 'Marta Flores')
  await expect.poll(() => nube.vivos('pacientes').length).toBe(1)

  await p.goto('/ajustes/nube')
  await p.getByRole('button', { name: /Cerrar sesión y borrar/ }).click()
  await p.locator('[role=alertdialog] button').last().click()
  await expect(p).toHaveURL(/\/$/)
  expect(await pacientes(p)).toEqual([])
  await p.goto('/ajustes/nube')
  await expect(p.getByLabel('Correo')).toBeVisible()

  await iniciarSesion(p)
  expect(await pacientes(p)).toEqual(['Marta Flores'])
})
