import { useEffect, useRef, useState } from 'react'
import type { EstadoAtualizacao } from '@director/core'
import { IconeAtualizar } from './icones'

export type Atualizacao = {
  estado: EstadoAtualizacao
  aviso: string | null
  verificar: () => void
  dispensada: boolean
  dispensar: () => void
}

/** Acompanha o estado da atualização vindo do processo principal. */
export function useAtualizacao(): Atualizacao {
  const [estado, setEstado] = useState<EstadoAtualizacao>({ tipo: 'ocioso' })
  const [aviso, setAviso] = useState<string | null>(null)
  const [dispensada, setDispensada] = useState(false)
  const temporizador = useRef<number | undefined>(undefined)

  useEffect(() => {
    const mostrarAviso = (texto: string) => {
      setAviso(texto)
      window.clearTimeout(temporizador.current)
      temporizador.current = window.setTimeout(() => setAviso(null), 4000)
    }
    const aplicar = (novo: EstadoAtualizacao) => {
      setEstado(novo)
      // Resultado de uma checagem pedida pela pessoa: sempre dá retorno.
      if (novo.tipo === 'atualizado' && novo.manual) {
        mostrarAviso(`Você está na versão mais recente (${novo.versaoAtual}).`)
      }
      if (novo.tipo === 'erro' && novo.manual) {
        mostrarAviso('Não foi possível verificar agora. Confira a internet e tente de novo.')
      }
      if (novo.tipo === 'disponivel') setDispensada(false)
    }
    window.director.atualizacao.estadoAtual().then(aplicar)
    return window.director.atualizacao.aoMudar(aplicar)
  }, [])

  return {
    estado,
    aviso,
    verificar: () => window.director.atualizacao.verificar(),
    dispensada,
    dispensar: () => setDispensada(true)
  }
}

export function BotaoVerificar({ atualizacao }: { atualizacao: Atualizacao }) {
  const verificando = atualizacao.estado.tipo === 'verificando'
  return (
    <div className="relative">
      {atualizacao.aviso && (
        <div className="absolute bottom-full left-0 right-0 mb-2 rounded-md border border-borda bg-elevado px-3 py-2 text-[12px] leading-snug text-texto shadow-lg">
          {atualizacao.aviso}
        </div>
      )}
      <button
        onClick={atualizacao.verificar}
        disabled={verificando}
        className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-suave transition-colors hover:bg-elevado/60 hover:text-texto disabled:opacity-60"
      >
        <IconeAtualizar className={verificando ? 'animate-spin' : ''} />
        {verificando ? 'Verificando…' : 'Verificar atualizações'}
      </button>
    </div>
  )
}

/** Faixa no topo do conteúdo quando há versão nova. */
export function FaixaAtualizacao({ atualizacao }: { atualizacao: Atualizacao }) {
  const { estado } = atualizacao
  const [verNovidades, setVerNovidades] = useState(false)

  if (estado.tipo === 'disponivel') {
    if (atualizacao.dispensada) return null
    return (
      <Faixa>
        <div className="flex items-center gap-3">
          <Ponto />
          <div className="flex-1">
            <span className="font-medium">Versão {estado.versaoNova} disponível</span>
            <span className="text-suave"> · você está na {estado.versaoAtual}</span>
            {estado.simulacao && <span className="ml-2 text-[11px] text-apagado">(simulação)</span>}
          </div>
          {estado.novidades && (
            <BotaoSecundario onClick={() => setVerNovidades(!verNovidades)}>
              {verNovidades ? 'Esconder novidades' : 'Ver novidades'}
            </BotaoSecundario>
          )}
          {estado.downloadAutomatico ? (
            <span className="text-suave">Baixando…</span>
          ) : (
            <>
              <BotaoSecundario onClick={atualizacao.dispensar}>Agora não</BotaoSecundario>
              <BotaoPrincipal onClick={() => window.director.atualizacao.baixar()}>
                Baixar atualização
              </BotaoPrincipal>
            </>
          )}
        </div>
        {verNovidades && (
          <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-md border border-borda bg-fundo p-3 font-sans text-[12px] leading-relaxed text-suave">
            {estado.novidades}
          </pre>
        )}
      </Faixa>
    )
  }

  if (estado.tipo === 'baixando') {
    return (
      <Faixa>
        <div className="flex items-center gap-3">
          <Ponto />
          <span className="font-medium">Baixando a versão {estado.versaoNova}…</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-elevado">
            <div
              className="h-full rounded-full bg-destaque transition-[width]"
              style={{ width: `${Math.round(estado.progresso * 100)}%` }}
            />
          </div>
          <span className="w-10 text-right tabular-nums text-suave">
            {Math.round(estado.progresso * 100)}%
          </span>
        </div>
      </Faixa>
    )
  }

  if (estado.tipo === 'baixado-mac') {
    return (
      <Faixa>
        <div className="flex items-start gap-3">
          <Ponto />
          <div className="flex-1 leading-relaxed">
            <div className="font-medium">
              Versão {estado.versaoNova} baixada{estado.simulacao ? ' (simulação: nada foi baixado)' : ''}
            </div>
            <ol className="mt-1 list-decimal pl-4 text-suave">
              <li>Feche o Director (botão ao lado).</li>
              <li>Na janela do instalador que abriu, arraste o Director para a pasta Aplicativos e escolha "Substituir".</li>
              <li>Abra o Director de novo.</li>
            </ol>
          </div>
          <BotaoPrincipal onClick={() => window.director.sair()}>Fechar o Director</BotaoPrincipal>
        </div>
      </Faixa>
    )
  }

  if (estado.tipo === 'pronto-windows') {
    return (
      <Faixa>
        <div className="flex items-center gap-3">
          <Ponto />
          <span className="flex-1 font-medium">
            Versão {estado.versaoNova} pronta. Ela será instalada quando o app fechar.
          </span>
          <BotaoPrincipal onClick={() => window.director.atualizacao.instalar()}>
            Reiniciar agora
          </BotaoPrincipal>
        </div>
      </Faixa>
    )
  }

  return null
}

function Faixa({ children }: { children: React.ReactNode }) {
  return <div className="border-b border-borda bg-painel px-6 py-3">{children}</div>
}

function Ponto() {
  return <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-destaque" />
}

function BotaoPrincipal({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="shrink-0 rounded-md bg-destaque px-3 py-1.5 font-medium text-white transition-opacity hover:opacity-90"
    >
      {children}
    </button>
  )
}

function BotaoSecundario({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="shrink-0 rounded-md px-3 py-1.5 text-suave transition-colors hover:bg-elevado hover:text-texto"
    >
      {children}
    </button>
  )
}
