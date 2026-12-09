// Janela principal: barra da esquerda (navegar) e o meio, que ocupa todo o resto.
import { useEffect } from 'react'
import { FaixaAtualizacao, useAtualizacao } from './Atualizacao'
import { useSessao } from './Sessao'
import { ContaDesativada, Login } from './Login'
import { ProvedorEquipe } from './dados'
import { ProvedorSincronizacao } from './sincronizacao'
import { ProvedorHistorico } from './historico'
import { ProvedorNavegacao, useNavegacao } from './navegacao'
import { ProvedorProjetos } from './Projetos'
import { Lateral } from './Lateral'
import { Centro } from './Centro'
import { ProvedorMovimento } from './movimento'
import { Preferencias } from './Ajustes'
import { ProvedorMenuContexto } from './menuContexto'

export function App() {
  const { carregando, sessao, perfil } = useSessao()
  if (carregando) return <div className="arrastavel h-full" />
  if (!sessao) return <Login />
  if (!perfil || !perfil.ativo) return <ContaDesativada />
  return (
    <ProvedorMovimento>
    <ProvedorEquipe>
      <ProvedorHistorico>
        <ProvedorSincronizacao>
          <ProvedorProjetos>
            <ProvedorNavegacao>
              <ProvedorMenuContexto>
                <Principal />
              </ProvedorMenuContexto>
            </ProvedorNavegacao>
          </ProvedorProjetos>
        </ProvedorSincronizacao>
      </ProvedorHistorico>
    </ProvedorEquipe>
    </ProvedorMovimento>
  )
}

function Principal() {
  const n = useNavegacao()
  const atualizacao = useAtualizacao()
  // Atalhos: ⌘1 Início, ⌘2 Projetos, ⌘3 Discos, ⌘, abre as preferências.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      const fontes = [{ t: 'comigo' }, { t: 'todos' }, { t: 'discos' }] as const
      const i = Number(e.key) - 1
      if (i >= 0 && i < fontes.length) {
        e.preventDefault()
        n.irPara(fontes[i])
      } else if (e.key === ',') {
        e.preventDefault()
        n.setPrefsAbertas(true)
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [n])

  return (
    <div className="flex h-full">
      <Lateral />
      <main className="flex min-w-0 flex-1 flex-col">
        <Centro
          faixas={
            <>
              <FaixaAtualizacao atualizacao={atualizacao} />
            </>
          }
        />
      </main>
      {n.prefsAbertas && <Preferencias aoFechar={() => n.setPrefsAbertas(false)} atualizacao={atualizacao} />}
    </div>
  )
}
