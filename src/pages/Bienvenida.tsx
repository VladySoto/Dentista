import { ArrowRight, Check, Cloud, Lock, Printer, QrCode, Sparkles, Stethoscope, Building2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AjustesBloqueo from '../components/AjustesBloqueo'
import CuentaNube from '../components/CuentaNube'
import TurnosQR from '../components/TurnosQR'
import { db } from '../lib/db'
import { DatosConsultorio, Tratamientos } from './Ajustes'

export const marcarAsistenteVisto = () => db.meta.put({ clave: 'asistente', valor: 'visto' })

const PASOS: { titulo: string; texto: string; icono: ReactNode; contenido: () => ReactNode }[] = [
  {
    titulo: 'Tu consultorio', icono: <Building2 size={26} />,
    texto: 'El nombre y los datos que aparecen en las recetas, recibos y mensajes.',
    contenido: () => <DatosConsultorio autoGuardar />,
  },
  {
    titulo: 'Tratamientos y precios', icono: <Stethoscope size={26} />,
    texto: 'Son los botones que tocas al anotar una consulta; el precio se suma solo. Corrige los precios de ejemplo.',
    contenido: () => <Tratamientos />,
  },
  {
    titulo: 'Protege la app', icono: <Lock size={26} />,
    texto: 'Con un PIN o tu huella, nadie más puede ver los datos de tus pacientes si toma tu celular.',
    contenido: () => <section className="card p-5"><AjustesBloqueo /></section>,
  },
  {
    titulo: 'Guarda todo en la nube', icono: <Cloud size={26} />,
    texto: 'Así no pierdes nada si se pierde el celular, y puedes usar la app en la PC o la tablet.',
    contenido: () => <section className="card p-5"><CuentaNube /></section>,
  },
  {
    titulo: 'QR para la sala', icono: <QrCode size={26} />,
    texto: 'Los pacientes toman una ficha y, si tienen celular, escanean el QR para ver cuánto les falta.',
    contenido: () => (
      <section className="card space-y-3 p-5">
        <TurnosQR />
        <Link to="/cartel" className="btn-soft"><Printer size={18} /> Ver el cartel para imprimir</Link>
      </section>
    ),
  },
]

/** Asistente de primera vez: 5 pasos, cada uno se puede saltar. */
export default function Bienvenida() {
  const [paso, setPaso] = useState(-1)
  const navigate = useNavigate()
  const terminar = async () => { await marcarAsistenteVisto(); navigate('/') }

  if (paso === -1) return (
    <Pantalla>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <img src="/icon.svg" alt="" className="mb-6 h-20 w-20" />
        <h1 className="text-3xl font-bold">¡Bienvenido!</h1>
        <p className="mt-3 max-w-sm text-slate-600">Dejemos la app lista en 5 pasos cortos. Puedes saltar cualquiera y completarlo después en Ajustes.</p>
      </div>
      <button className="btn-primary w-full py-3.5 text-base" onClick={() => setPaso(0)}>Empezar <ArrowRight size={18} /></button>
      <button className="btn-ghost mt-2 w-full" onClick={terminar}>Ahora no</button>
    </Pantalla>
  )

  if (paso >= PASOS.length) return (
    <Pantalla>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="mb-5 rounded-full bg-emerald-100 p-5 text-emerald-700"><Sparkles size={40} /></div>
        <h1 className="text-3xl font-bold">¡Todo listo!</h1>
        <p className="mt-3 max-w-sm text-slate-600">Cuando llegue el primer paciente, toca <b>“Llamar ficha 1”</b> en la sala de espera.</p>
      </div>
      <button className="btn-primary w-full py-3.5 text-base" onClick={terminar}><Check size={18} /> Ir a la sala de espera</button>
    </Pantalla>
  )

  const p = PASOS[paso]
  return (
    <Pantalla>
      <div className="mb-5 flex items-center gap-1.5" aria-label={`Paso ${paso + 1} de ${PASOS.length}`}>
        {PASOS.map((_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= paso ? 'bg-teal-700' : 'bg-slate-200'}`} />)}
      </div>
      <div className="mb-4 flex items-start gap-3">
        <div className="rounded-2xl bg-teal-50 p-3 text-teal-700">{p.icono}</div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Paso {paso + 1} de {PASOS.length}</p>
          <h1 className="text-2xl font-bold">{p.titulo}</h1>
          <p className="mt-1 text-sm text-slate-600">{p.texto}</p>
        </div>
      </div>
      <div className="flex-1 space-y-4 pb-4">{p.contenido()}</div>
      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur">
        <button className="btn-ghost flex-1" onClick={() => setPaso(paso + 1)}>Saltar</button>
        <button className="btn-primary flex-[2]" onClick={() => setPaso(paso + 1)}>Siguiente <ArrowRight size={18} /></button>
      </div>
    </Pantalla>
  )
}

const Pantalla = ({ children }: { children: ReactNode }) => (
  <div className="mx-auto flex min-h-screen max-w-xl flex-col px-4 pt-8 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
)
