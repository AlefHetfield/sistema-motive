import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import './index.css'
import './animations.css'
import './theme.css'
import App from './App.jsx'
import { startInterfaceSize } from './utils/interfaceSize'

startInterfaceSize()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
