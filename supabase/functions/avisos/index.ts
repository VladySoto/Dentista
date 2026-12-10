// Función «avisos» de Supabase (Edge Function).
// La app del dentista la llama cuando llama una ficha. Envía un aviso al celular
// del paciente con esa ficha («¡Es su turno!») y a los que están por llegar
// («Ya casi es su turno»), aunque hayan cerrado la página.
// No necesita configurar nada: las claves de los avisos se crean solas.

import webpush from 'npm:web-push@3.6.7'
import { createClient } from 'npm:@supabase/supabase-js@2.45.4'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
})

async function claves() {
  const { data } = await admin.from('push_claves').select('publica, privada').eq('id', 1).maybeSingle()
  if (data) return data
  const nuevas = webpush.generateVAPIDKeys()
  await admin.from('push_claves').upsert({ id: 1, publica: nuevas.publicKey, privada: nuevas.privateKey }, { onConflict: 'id', ignoreDuplicates: true })
  const { data: guardadas, error } = await admin.from('push_claves').select('publica, privada').eq('id', 1).single()
  if (error) throw new Error('Falta ejecutar el archivo 06-avisos.sql en Supabase.')
  return guardadas
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    // Solo el dentista (con su sesión iniciada) puede enviar avisos, y solo a sus pacientes
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: { user } } = await admin.auth.getUser(token)
    if (!user) return json({ error: 'Inicie sesión en la app.' }, 401)

    const k = await claves()
    const cuerpo = await req.json().catch(() => ({}))
    if (cuerpo.accion === 'activar') return json({ ok: true })

    const fecha = String(cuerpo.fecha ?? '')
    const numero = Number(cuerpo.numero)
    if (!fecha || !(numero >= 1)) return json({ error: 'Datos incompletos.' }, 400)

    // Quién envía los avisos: la dirección de la app (debe ser https)
    const origen = String(cuerpo.origen ?? '')
    webpush.setVapidDetails(/^https:\/\/[^/]+$/.test(origen) ? origen : 'mailto:avisos@consultorio.app', k.publica, k.privada)
    const { data: subs } = await admin
      .from('avisos_push')
      .select('turno, numero, suscripcion, avisado_cerca')
      .eq('user_id', user.id)
      .eq('fecha', fecha)
      .gte('numero', numero)
      .lte('numero', numero + 2)

    let enviados = 0
    for (const s of subs ?? []) {
      const esSuTurno = s.numero === numero
      if (!esSuTurno && s.avisado_cerca) continue
      const faltan = s.numero - numero - 1
      const aviso = esSuTurno
        ? { titulo: `¡Es su turno! Ficha ${numero}`, texto: 'Pase al consultorio.' }
        : { titulo: `Ya casi es su turno (ficha ${s.numero})`, texto: faltan <= 0 ? 'Usted es el siguiente. Acérquese al consultorio.' : faltan === 1 ? 'Falta 1 ficha. Acérquese al consultorio.' : `Faltan ${faltan} fichas. Acérquese al consultorio.` }
      try {
        await webpush.sendNotification(s.suscripcion, JSON.stringify(aviso), { TTL: 600, urgency: 'high' })
        enviados++
        if (esSuTurno) await admin.from('avisos_push').delete().eq('turno', s.turno)
        else await admin.from('avisos_push').update({ avisado_cerca: true }).eq('turno', s.turno)
      } catch (e) {
        const codigo = (e as { statusCode?: number }).statusCode
        if (codigo === 404 || codigo === 410) await admin.from('avisos_push').delete().eq('turno', s.turno) // ya no existe
      }
    }
    return json({ ok: true, enviados })
  } catch (e) {
    return json({ error: (e as Error).message }, 500)
  }
})
