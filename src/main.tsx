import ReactDOM from 'react-dom/client'
import './tema.css'
import './index.css'

// Modo claro/oscuro elegido en Ajustes (si no, sigue al sistema)
try {
  const tema = localStorage.getItem('tema')
  if (tema === 'claro' || tema === 'oscuro') document.documentElement.dataset.theme = tema === 'claro' ? 'light' : 'dark'
} catch { /* sin almacenamiento: automático */ }

const raiz = ReactDOM.createRoot(document.getElementById('root')!)

// Los pacientes que escanean el QR (/t/...) solo descargan su página, no la app del dentista
if (location.pathname.startsWith('/t/')) import('./entrada-paciente').then((m) => m.montar(raiz))
else import('./entrada-app').then((m) => m.montar(raiz))
