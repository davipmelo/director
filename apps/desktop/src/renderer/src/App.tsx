import { useEffect, useState, type ReactNode } from 'react'
import {
  IconeAjustes,
  IconeAlertas,
  IconeDiscos,
  IconeEquipe,
  IconeMeuTrabalho,
  IconeProjetos
} from './icones'
import { BotaoVerificar, FaixaAtualizacao, useAtualizacao } from './Atualizacao'
import { useSessao } from './Sessao'
import { ContaDesativada, Login } from './Login'
import { Equipe } from './Equipe'
import { Avatar } from './ui'
import { ProvedorEquipe } from './dados'
import { Projetos } from './Projetos'
import { Projeto } from './Projeto'
import { MeuTrabalho } from './MeuTrabalho'
import { ProvedorSincronizacao } from './sincronizacao'
import { Discos, FaixaPastasNovas } from './Discos'
import { TelaAlertas, useAlertas } from './Alertas'
import { Ajustes } from './Ajustes'
import { ProvedorHistorico } from './historico'
import { useMencoes } from './Mencoes'

type Pagina = 'meu-trabalho' | 'projetos' | 'discos' | 'alertas' | 'equipe' | 'ajustes'

const PAGINAS: {
  id: Pagina
  nome: string
  icone: (p: { className?: string }) => ReactNode
  descricao: string
  fase: string
  cor: string
}[] = [
  {
    id: 'meu-trabalho',
    cor: 'text-sky-400',
    nome: 'Meu trabalho',
    icone: IconeMeuTrabalho,
    descricao:
      'Suas etapas e entregas, ordenadas por prazo, e o que está sem dono para você pegar com "Eu faço".',
    fase: 'Fase 2'
  },
  {
    id: 'projetos',
    cor: 'text-violet-400',
    nome: 'Projetos',
    icone: IconeProjetos,
    descricao: 'Lista de jobs com filtros por cliente, tipo, status e responsável.',
    fase: 'Fase 2'
  },
  {
    id: 'discos',
    cor: 'text-teal-400',
    nome: 'Discos',
    icone: IconeDiscos,
    descricao: 'HDs e SSDs com espaço livre, último uso e os projetos que cada um guarda.',
    fase: 'Fase 3'
  },
  {
    id: 'alertas',
    cor: 'text-red-400',
    nome: 'Alertas',
    icone: IconeAlertas,
    descricao: 'Projetos com cópia única, cópias divergentes e sugestões de limpeza dos SSDs.',
    fase: 'Fase 3'
  },
  {
    id: 'equipe',
    cor: 'text-amber-400',
    nome: 'Equipe',
    icone: IconeEquipe,
    descricao: 'Convites, papéis (admin e membro) e desativação de pessoas.',
    fase: 'Fase 1'
  },
  {
    id: 'ajustes',
    cor: 'text-zinc-400',
    nome: 'Ajustes',
    icone: IconeAjustes,
    descricao: 'Minha conta, clientes e modelos de etapas.',
    fase: 'Fase 3'
  }
]

export function App() {
  const { carregando, sessao, perfil } = useSessao()
  if (carregando) return <div className="arrastavel h-full" />
  if (!sessao) return <Login />
  if (!perfil || !perfil.ativo) return <ContaDesativada />
  return (
    <ProvedorEquipe>
      <ProvedorHistorico>
        <ProvedorSincronizacao>
          <Principal />
        </ProvedorSincronizacao>
      </ProvedorHistorico>
    </ProvedorEquipe>
  )
}

function Principal() {
  const { perfil, sair } = useSessao()
  const [pagina, setPaginaBruta] = useState<Pagina>('meu-trabalho')
  const [projetoAberto, setProjetoAberto] = useState<string | null>(null)
  const [discoAberto, setDiscoAberto] = useState<string | null>(null)
  const setPagina = (p: Pagina) => {
    setPaginaBruta(p)
    setProjetoAberto(null)
    setDiscoAberto(null)
  }
  const abrirDisco = (id: string) => {
    setPaginaBruta('discos')
    setProjetoAberto(null)
    setDiscoAberto(id)
  }
  const abrirProjeto = (id: string) => {
    setPaginaBruta('projetos')
    setProjetoAberto(id)
  }
  const [versao, setVersao] = useState('')
  const atualizacao = useAtualizacao()
  const alertas = useAlertas()
  const mencoes = useMencoes()
  const ehMac = window.director.plataforma === 'darwin'

  useEffect(() => {
    window.director.versao().then(setVersao)
  }, [])

  // Atalhos: ⌘1 a ⌘6 (Ctrl no Windows) trocam de tela.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return
      const indice = Number(e.key) - 1
      if (indice >= 0 && indice < PAGINAS.length) {
        e.preventDefault()
        setPagina(PAGINAS[indice].id)
      }
    }
    window.addEventListener('keydown', aoTeclar)
    return () => window.removeEventListener('keydown', aoTeclar)
  }, [])

  const atual = PAGINAS.find((p) => p.id === pagina)!
  const tecla = ehMac ? '⌘' : 'Ctrl '

  return (
    <div className="flex h-full">
      {/* Barra lateral */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-borda bg-painel">
        <div className={`arrastavel h-12 shrink-0 ${ehMac ? 'pl-20' : 'pl-4'}`} />
        <div className="px-4 pb-4">
          <div className="text-[15px] font-semibold tracking-tight">Director</div>
        </div>

        <nav className="flex flex-col gap-0.5 px-2">
          {PAGINAS.map((p, i) => {
            const ativa = p.id === pagina
            const Icone = p.icone
            return (
              <button
                key={p.id}
                onClick={() => setPagina(p.id)}
                className={`group flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left transition-colors ${
                  ativa ? 'bg-elevado text-texto' : 'text-suave hover:bg-elevado/60 hover:text-texto'
                }`}
              >
                <Icone className={ativa ? 'text-texto' : 'text-apagado group-hover:text-suave'} />
                <span className="flex-1">{p.nome}</span>
                {p.id === 'meu-trabalho' && mencoes.naoLidas.length > 0 && (
                  <span
                    title="Menções a você no mural"
                    className="rounded-full bg-destaque/20 px-1.5 text-[11px] font-medium text-destaque group-hover:hidden"
                  >
                    @{mencoes.naoLidas.length}
                  </span>
                )}
                {p.id === 'alertas' && alertas.total > 0 && (
                  <span className="rounded-full bg-red-500/20 px-1.5 text-[11px] font-medium text-red-300 group-hover:hidden">
                    {alertas.total}
                  </span>
                )}
                <span className="text-[11px] text-apagado opacity-0 group-hover:opacity-100">
                  {tecla}
                  {i + 1}
                </span>
              </button>
            )
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-1 border-t border-borda p-2">
          <div className="flex items-center gap-2.5 px-2.5 py-1.5">
            <Avatar nome={perfil!.nome} foto={perfil!.foto} tamanho={20} />
            <div className="min-w-0 flex-1 truncate">{perfil!.nome}</div>
            <button onClick={sair} className="text-[12px] text-apagado hover:text-texto">
              Sair
            </button>
          </div>
          <BotaoVerificar atualizacao={atualizacao} />
          <div className="px-2.5 pb-1 text-[11px] text-apagado">Versão {versao}</div>
        </div>
      </aside>

      {/* Conteúdo */}
      <main className="flex min-w-0 flex-1 flex-col">
        <header className="arrastavel flex h-12 shrink-0 items-center border-b border-borda px-6">
          <h1 className="text-[14px] font-semibold">{atual.nome}</h1>
        </header>

        <FaixaAtualizacao atualizacao={atualizacao} />
        <FaixaPastasNovas aoAbrirDisco={abrirDisco} />

        <section className="min-h-0 flex-1 overflow-auto">
          {pagina === 'meu-trabalho' && <MeuTrabalho aoAbrirProjeto={abrirProjeto} />}
          {pagina === 'projetos' &&
            (projetoAberto ? (
              <Projeto id={projetoAberto} aoVoltar={() => setProjetoAberto(null)} />
            ) : (
              <Projetos aoAbrir={abrirProjeto} />
            ))}
          {pagina === 'equipe' && <Equipe />}
          {pagina === 'ajustes' && <Ajustes />}
          {pagina === 'discos' && (
            <Discos aberto={discoAberto} aoAbrirDisco={setDiscoAberto} aoAbrirProjeto={abrirProjeto} />
          )}
          {pagina === 'alertas' && <TelaAlertas aoAbrirProjeto={abrirProjeto} aoAbrirDisco={abrirDisco} />}
        </section>
      </main>
    </div>
  )
}
