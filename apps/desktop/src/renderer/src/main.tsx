import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ProvedorSessao } from './Sessao'
import './styles.css'
import { iniciarTema } from './tema'

iniciarTema()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ProvedorSessao>
      <App />
    </ProvedorSessao>
  </StrictMode>
)
