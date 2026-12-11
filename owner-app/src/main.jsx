import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@/fonts.css'
import '@fontsource/oswald/latin-500.css'
import '@fontsource/oswald/latin-600.css'
import '@fontsource/oswald/latin-ext-500.css'
import '@fontsource/oswald/latin-ext-600.css'
import '@/styles.css'
import { applyTheme } from '@/theme'
import OwnerApp from './OwnerApp'

applyTheme()
createRoot(document.getElementById('root')).render(<BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}><OwnerApp /></BrowserRouter>)
