import type { Route } from '@playwright/test'

// Imita a Supabase (inicio de sesión, tabla «registros» y las funciones del QR)
// para que las pruebas no dependan de internet ni toquen los datos reales.

type Fila = { tabla: string; id: string; data: any; borrado: boolean; actualizado: string }

export const USUARIO = '11111111-1111-1111-1111-111111111111'

const H = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': 'content-range',
}

export class NubeFalsa {
  filas = new Map<string, Fila>()
  /** true = simula que no hay internet */
  caida = false
  /** Función «avisos»: false = todavía no se creó en Supabase */
  funcionAvisos = true
  llamadasAvisos: any[] = []
  suscripciones: any[] = []
  private reloj = 0

  private ts() {
    return new Date(Date.UTC(2026, 10, 24, 12) + ++this.reloj).toISOString()
  }
  vivos(tabla: string) {
    return [...this.filas.values()].filter((f) => f.tabla === tabla && !f.borrado)
  }
  private cfg() {
    return this.vivos('config')[0]?.data ?? {}
  }
  private minutos(m?: string) {
    const cfg = this.cfg()
    return (cfg.motivos || []).find((x: any) => x.nombre.toLowerCase() === (m || '').toLowerCase())?.minutos ?? cfg.minutosPorDefecto ?? 20
  }
  private ultimo(fecha: string) {
    return Math.max(0, ...this.vivos('turnos').filter((t) => t.data.fecha === fecha && t.data.numero > 0 && t.data.estado !== 'espera').map((t) => t.data.numero))
  }

  private rpc: Record<string, (a: any) => any> = {
    info_consultorio: () => {
      const c = this.cfg()
      return { consultorio: c.consultorio, horario: c.horario, motivos: (c.motivos || []).map((m: any) => m.nombre) }
    },
    tomar_turno: (a) => {
      if (!(a.p_ficha >= 1)) throw new Error('Escriba el número de su ficha.')
      const ex = this.vivos('turnos').find((t) => t.data.fecha === a.p_fecha && t.data.numero === a.p_ficha)
      if (ex) {
        if ((ex.data.nombreLlegada || '').toLowerCase() === a.p_nombre.toLowerCase()) return { turno: ex.id, numero: a.p_ficha, repetido: true }
        if (ex.data.estado !== 'espera') throw new Error(`La ficha ${a.p_ficha} ya fue llamada. Avise en el consultorio.`)
        throw new Error(`La ficha ${a.p_ficha} ya está registrada a otro nombre. Revise el número de su ficha.`)
      }
      if (a.p_ficha <= this.ultimo(a.p_fecha)) throw new Error(`La ficha ${a.p_ficha} ya fue llamada. Avise en el consultorio.`)
      const id = Date.now() * 1000 + Math.floor(Math.random() * 1000)
      this.filas.set(`turnos/${id}`, {
        tabla: 'turnos', id: String(id), borrado: false, actualizado: this.ts(),
        data: { id, fecha: a.p_fecha, numero: a.p_ficha, motivo: a.p_motivo || undefined, estado: 'espera', llegada: Date.now(), origen: 'qr', nombreLlegada: a.p_nombre },
      })
      return { turno: String(id), numero: a.p_ficha, repetido: false }
    },
    clave_push: () => (this.funcionAvisos ? 'BCLAVEPUBLICADEPRUEBA' : null),
    guardar_aviso: (a) => {
      this.suscripciones.push(a)
      return null
    },
    mi_turno: ({ p_turno }) => {
      const t = this.filas.get(`turnos/${p_turno}`)
      if (!t || t.borrado) return { estado: 'cancelado' }
      const f = t.data.fecha, n = t.data.numero, u = this.ultimo(f)
      const at = this.vivos('turnos').filter((x) => x.data.fecha === f && x.data.estado === 'atencion')
      const actual = at.length ? Math.max(...at.map((x) => x.data.numero)) : null
      if (t.data.estado === 'espera' && n <= u) return { numero: n, estado: 'pasado', atendiendo: actual, ultimo: u }
      let esp = 0
      for (const x of at) esp = Math.max(esp, Math.max(3, this.minutos(x.data.motivo) - (Date.now() - x.data.inicio) / 60000))
      const medio = this.vivos('turnos').filter((x) => x.data.fecha === f && x.data.numero > u && x.data.numero < n)
      const reg = medio.filter((x) => x.data.estado === 'espera')
      const antes = Math.max(0, n - u - 1 - (medio.length - reg.length))
      esp += reg.reduce((s, x) => s + this.minutos(x.data.motivo), 0) + Math.max(0, antes - reg.length) * (this.cfg().minutosPorDefecto ?? 20)
      return { numero: n, estado: t.data.estado, antes, atendiendo: actual, ultimo: u, espera_min: Math.round(esp), duracion_min: this.minutos(t.data.motivo) }
    },
  }

  responder = async (route: Route) => {
    const req = route.request()
    const url = new URL(req.url())
    const m = req.method()
    const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: H, body: JSON.stringify(body) })
    if (this.caida) return route.abort('internetdisconnected')
    if (m === 'OPTIONS') return json({})
    if (url.pathname === '/auth/v1/token') {
      const n = Math.floor(Date.now() / 1000)
      return json({
        access_token: 'tok', token_type: 'bearer', expires_in: 3600, expires_at: n + 3600, refresh_token: 'r',
        user: { id: USUARIO, aud: 'authenticated', role: 'authenticated', email: 'dentista@ejemplo.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' },
      })
    }
    if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: H, body: '' })
    if (url.pathname === '/functions/v1/avisos') {
      if (!this.funcionAvisos) return json({ code: 'NOT_FOUND', message: 'Requested function was not found' }, 404)
      if (!(req.headers()['authorization'] || '').includes('tok')) return json({ error: 'Inicie sesión en la app.' }, 401)
      this.llamadasAvisos.push(JSON.parse(req.postData() || '{}'))
      return json({ ok: true, enviados: 0 })
    }
    if (url.pathname.startsWith('/rest/v1/rpc/')) {
      const fn = this.rpc[url.pathname.split('/').pop()!]
      try {
        return json(fn(JSON.parse(req.postData() || '{}')))
      } catch (e: any) {
        return json({ message: e.message, code: 'P0001' }, 400)
      }
    }
    if (url.pathname === '/rest/v1/registros') {
      if (m === 'HEAD' || (req.headers()['prefer'] || '').includes('count'))
        return route.fulfill({ status: 200, headers: { ...H, 'content-range': `*/${this.filas.size}` }, body: '' })
      if (m === 'GET') {
        const gt = (url.searchParams.get('actualizado') || 'gt.').slice(3)
        const lim = Number(url.searchParams.get('limit') || 1000)
        return json([...this.filas.values()].filter((f) => f.actualizado > gt).sort((a, b) => a.actualizado.localeCompare(b.actualizado)).slice(0, lim))
      }
      if (m === 'POST') {
        for (const f of JSON.parse(req.postData() || '[]'))
          this.filas.set(`${f.tabla}/${f.id}`, { tabla: f.tabla, id: f.id, data: f.data, borrado: f.borrado, actualizado: this.ts() })
        return json([], 201)
      }
    }
    return json({})
  }
}
