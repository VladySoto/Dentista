import ReactDOM from 'react-dom/client'
import './index.css'

const raiz = ReactDOM.createRoot(document.getElementById('root')!)

// Los pacientes que escanean el QR (/t/...) solo descargan su página, no la app del dentista
if (location.pathname.startsWith('/t/')) import('./entrada-paciente').then((m) => m.montar(raiz))
else import('./entrada-app').then((m) => m.montar(raiz))
