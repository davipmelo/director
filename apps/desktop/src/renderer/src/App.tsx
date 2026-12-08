// Janela principal: barra da esquerda (navegar), meio (projetos) e painel da direita (detalhes).
import { useEffect, useState } from 'react'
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
import { Painel } from './Painel'
import { Preferencias } from './Ajustes'
import { FaixaPastasNovas } from './Discos'

export function App() {
  const { carregando, sessao, perfil } = useSessao()
  if (carregando) return <div className="arrastavel h-full" />
  if (!sessao) return <Login />
  if (!perfil || !perfil.ativo) return <ContaDesativada />
  return (
    <ProvedorEquipe>
      <ProvedorHistorico>
        <ProvedorSincronizacao>
          <ProvedorProjetos>
            <ProvedorNavegacao>
              <Principal />
            </ProvedorNavegacao>
          </ProvedorProjetos>
        </ProvedorSincronizacao>
      </ProvedorHistorico>
    </ProvedorEquipe>
  )
}

function Principal() {
  const n = useNavegacao()
  const atualizacao = useAtualizacao()
  const [versao, setVersao] = useState('')

  useEffect(() => {
    window.director.versao().then(setVersao)
  }, [])

  // Atalhos: ⌘1–4 trocam a lista, ⌘, abre as preferências, ⌘I mostra/esconde o painel da direita.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      const fontes = [{ t: 'todos' }, { t: 'andamento' }, { t: 'comigo' }, { t: 'entregues' }] as const
      const i = Number(e.key) - 1
      if (i >= 0 && i < fontes.length) {
        e.preventDefault()
        n.irPara(fontes[i])
      } else if (e.key === ',') {
        e.preventDefault()
        n.setPrefsAbertas(true)
      } else if (e.key.toLowerCase() === 'i') {
        e.preventDefault()
        n.setPainelAberto(!n.painelAberto)
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [n])

  return (
    <div className="flex h-full">
      <Lateral atualizacao={atualizacao} versao={versao} />
      <main className="flex min-w-0 flex-1 flex-col">
        <Centro
          faixas={
            <>
              <FaixaAtualizacao atualizacao={atualizacao} />
              <FaixaPastasNovas />
            </>
          }
        />
      </main>
      <Painel />
      {n.prefsAbertas && <Preferencias aoFechar={() => n.setPrefsAbertas(false)} />}
    </div>
  )
}
