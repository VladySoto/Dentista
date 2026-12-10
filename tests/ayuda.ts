import { test as base, expect, type BrowserContext, type Page } from '@playwright/test'
import { NubeFalsa } from './nube-falsa'

export { expect }

const SUPABASE = /^(https|wss):\/\/[a-z0-9]+\.supabase\.co\//

// Prepara un «dispositivo»: la nube es falsa, se salta el asistente de bienvenida
// y se anotan los errores de la página (la prueba falla si hubo alguno).
async function preparar(ctx: BrowserContext, nube: NubeFalsa, errores: string[]) {
  await ctx.route(SUPABASE, nube.responder)
  await ctx.routeWebSocket(SUPABASE, () => {}) // tiempo real: sin conexión al servidor real
  await ctx.addInitScript(() => {
    setInterval(() => {
      if (location.pathname === '/bienvenida')
        [...document.querySelectorAll('button')].find((x) => x.textContent === 'Ahora no')?.click()
    }, 120)
  })
  ctx.on('weberror', (e) => errores.push(e.error().message))
  ctx.on('dialog', (d) => {
    errores.push('Ventana nativa inesperada: ' + d.message())
    d.dismiss()
  })
}

type Fixtures = {
  nube: NubeFalsa
  errores: string[]
  /** Abre otro dispositivo (otro celular, la PC, el celular de un paciente…) */
  otroDispositivo: () => Promise<Page>
}

export const test = base.extend<Fixtures>({
  nube: async ({}, use) => use(new NubeFalsa()),
  errores: async ({}, use) => {
    const errores: string[] = []
    await use(errores)
    expect(errores, 'errores en la página').toEqual([])
  },
  context: async ({ context, nube, errores }, use) => {
    await preparar(context, nube, errores)
    await use(context)
  },
  otroDispositivo: async ({ browser, nube, errores }, use, info) => {
    const abiertos: BrowserContext[] = []
    await use(async () => {
      const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL } = info.project.use
      const ctx = await browser.newContext({ viewport, userAgent, deviceScaleFactor, isMobile, hasTouch, baseURL })
      abiertos.push(ctx)
      await preparar(ctx, nube, errores)
      return ctx.newPage()
    })
    for (const c of abiertos) await c.close()
  },
})

/** Ventana de la app que está abierta encima (formularios, paneles). */
export const modal = (p: Page) => p.locator('.fixed.inset-0').last()

export async function nuevoPaciente(p: Page, nombre: string) {
  await p.goto('/pacientes')
  await p.getByRole('button', { name: 'Nuevo paciente' }).first().click()
  await p.getByLabel('Nombre completo *').fill(nombre)
  await p.getByRole('button', { name: 'Registrar paciente' }).click()
  await p.waitForURL(/pacientes\/\d+/)
}

export async function iniciarSesion(p: Page) {
  await p.goto('/ajustes/nube')
  await p.getByLabel('Correo').fill('dentista@ejemplo.com')
  await p.getByLabel('Contraseña').fill('secreta123')
  await p.locator('form button.btn-primary').click()
  await expect(p.getByText(/Todo guardado en la nube/)).toBeVisible()
}

/** Texto visible de un elemento, con los espacios normalizados. */
export async function texto(p: Page, selector = 'main') {
  return (await p.locator(selector).first().innerText()).replace(/\s+/g, ' ')
}

/** Espera a que la app haya creado su base local. */
async function baseLista(p: Page) {
  await expect
    .poll(() => p.evaluate(async () => (await indexedDB.databases()).some((d) => d.name === 'consultorio-dental' && (d.version ?? 0) > 1)))
    .toBe(true)
}

/** Escribe filas directo en la base local (para preparar datos rápido). */
export async function sembrar(p: Page, datos: Record<string, object[]>) {
  await baseLista(p)
  await p.evaluate(
    (datos) =>
      new Promise<void>((ok) => {
        const q = indexedDB.open('consultorio-dental')
        q.onsuccess = () => {
          const tx = q.result.transaction(Object.keys(datos), 'readwrite')
          for (const [tabla, filas] of Object.entries(datos)) for (const f of filas) tx.objectStore(tabla).put(f)
          tx.oncomplete = () => ok()
        }
      }),
    datos,
  )
  await p.reload()
}

/** Lee una tabla completa de la base local. */
export async function leer(p: Page, tabla: string): Promise<any[]> {
  await baseLista(p)
  return p.evaluate(
    (tabla) =>
      new Promise((ok) => {
        const q = indexedDB.open('consultorio-dental')
        q.onsuccess = () => {
          const r = q.result.transaction(tabla).objectStore(tabla).getAll()
          r.onsuccess = () => ok(r.result)
        }
      }),
    tabla,
  )
}
