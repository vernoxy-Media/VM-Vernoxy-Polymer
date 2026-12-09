import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { disableNumberWheel } from './lib/disableNumberWheel.ts'

disableNumberWheel() // the mouse wheel and Up / Down keys never change a number box, anywhere in the website

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
