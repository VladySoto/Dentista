import { test, expect } from './ayuda'
import type { Page } from '@playwright/test'

async function teclear(p: Page, pin: string) {
  for (const d of pin) await p.getByRole('button', { name: d, exact: true }).click()
}

test('el PIN protege la app', async ({ page: p }) => {
  await p.goto('/ajustes/seguridad')
  await p.getByRole('button', { name: 'Activar PIN' }).click()
  await p.getByLabel(/Nuevo PIN/).fill('1234')
  await p.getByLabel('Repite el PIN').fill('1234')
  await p.getByRole('button', { name: 'Guardar PIN' }).click()
  await expect(p.getByText(/menos fácil/)).toBeVisible() // 1234 es demasiado fácil

  await p.getByLabel(/Nuevo PIN/).fill('2580')
  await p.getByLabel('Repite el PIN').fill('2580')
  await p.getByRole('button', { name: 'Guardar PIN' }).click()
  await expect(p.getByText(/protegida con un PIN de 4/)).toBeVisible()
  await p.getByLabel(/Bloquear cuando/).selectOption('0')

  await p.reload()
  await expect(p.getByText('Ingresa tu PIN')).toBeVisible()
  await expect(p.getByText('Sala de espera')).toHaveCount(0)
  await teclear(p, '1111')
  await expect(p.getByText(/PIN incorrecto/)).toBeVisible()
  await teclear(p, '2580')
  await expect(p.getByRole('heading', { name: 'Seguridad' })).toBeVisible()

  // Al salir de la app y volver, se bloquea
  const visibilidad = (v: string) =>
    p.evaluate((v) => {
      Object.defineProperty(document, 'visibilityState', { value: v, configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }, v)
  await visibilidad('hidden')
  await visibilidad('visible')
  await expect(p.getByText('Ingresa tu PIN')).toBeVisible()
})
