// Verificação em duas etapas: além da senha, um código de 6 números que muda a cada
// 30 segundos, gerado no celular (app Senhas do iPhone, Google Authenticator, 1Password…).
// Obrigatória para admins; opcional para os outros.

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { traduzirErro } from '@director/core'
import { supabase } from './supabase'
import { useSessao } from './Sessao'
import { Botao, Mensagem } from './ui'

/** Campo para o código de 6 números. */
function CampoCodigo({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  return (
    <input
      value={valor}
      onChange={(e) => aoMudar(e.target.value.replace(/\D/g, '').slice(0, 6))}
      autoFocus
      inputMode="numeric"
      autoComplete="one-time-code"
      placeholder="000000"
      spellCheck={false}
      className="w-full rounded-md border border-borda bg-fundo px-3 py-2 text-center text-[20px] tracking-[0.4em] tabular-nums outline-none select-text placeholder:text-apagado/50 focus:border-destaque/70"
    />
  )
}

/** Tela inteira (sem janela), com o mesmo visual do login. */
function TelaCheia({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <div className="arrastavel h-12 shrink-0" />
      <div className="flex flex-1 items-center justify-center overflow-y-auto p-8">
        <div className="w-full max-w-sm">
          <div className="mb-6 text-center">
            <div className="text-[22px] font-semibold tracking-tight">Director</div>
            <div className="mt-1 text-suave">{titulo}</div>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

/** Depois da senha: pede o código do celular. */
export function PedirCodigo() {
  const { sair, recarregarNivel } = useSessao()
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setEnviando(true)
    const { data } = await supabase.auth.mfa.listFactors()
    const fator = data?.totp[0]
    if (!fator) {
      setEnviando(false)
      return setErro('Não achamos a sua verificação. Saia e entre de novo.')
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo })
    setEnviando(false)
    if (error) {
      setErro(traduzirErro(error.message))
      setCodigo('')
    } else await recarregarNivel()
  }

  return (
    <TelaCheia titulo="Digite o código do seu celular">
      <form onSubmit={enviar} className="flex flex-col gap-3">
        <CampoCodigo valor={codigo} aoMudar={setCodigo} />
        {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
        <Botao tipo="submit" principal desabilitado={enviando || codigo.length !== 6} className="py-2">
          {enviando ? 'Conferindo…' : 'Entrar'}
        </Botao>
      </form>
      <p className="mt-5 text-center text-[12px] text-apagado">
        Perdeu o celular? Peça a um admin para tirar a sua verificação na tela Equipe.
      </p>
      <div className="mt-3 text-center">
        <button className="text-suave hover:text-texto" onClick={sair}>
          Sair
        </button>
      </div>
    </TelaCheia>
  )
}

/**
 * Passo a passo para ligar a verificação: mostra o QR code, a pessoa lê com o celular
 * e digita o primeiro código.
 */
export function AtivarDuasEtapas({ aoConcluir }: { aoConcluir: () => void }) {
  const { recarregarNivel } = useSessao()
  const [fator, setFator] = useState<{ id: string; qr: string; segredo: string } | null>(null)
  const [codigo, setCodigo] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [verSegredo, setVerSegredo] = useState(false)
  const iniciou = useRef(false)

  useEffect(() => {
    if (iniciou.current) return
    iniciou.current = true
    ;(async () => {
      // Tentativas anteriores que não foram até o fim atrapalham: apaga antes.
      const lista = await supabase.auth.mfa.listFactors()
      for (const f of lista.data?.all ?? []) {
        if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id })
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        issuer: 'Director',
        friendlyName: `Director ${new Date().toISOString().slice(0, 16)}`
      })
      if (error || !data) setErro(traduzirErro(error?.message ?? 'Não deu para começar.'))
      else setFator({ id: data.id, qr: data.totp.qr_code, segredo: data.totp.secret })
    })()
  }, [])

  async function confirmar(e: FormEvent) {
    e.preventDefault()
    if (!fator) return
    setErro(null)
    setEnviando(true)
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fator.id, code: codigo })
    setEnviando(false)
    if (error) {
      setErro(traduzirErro(error.message))
      setCodigo('')
      return
    }
    await recarregarNivel()
    aoConcluir()
  }

  return (
    <form onSubmit={confirmar} className="flex flex-col gap-3">
      <ol className="list-decimal space-y-1 pl-5 text-suave">
        <li>
          No celular, abra o app de códigos (no iPhone: app <b className="font-medium text-texto">Senhas</b> ou a câmera; ou Google
          Authenticator, 1Password…).
        </li>
        <li>Leia o QR code abaixo.</li>
        <li>Digite o código de 6 números que aparecer.</li>
      </ol>
      <div className="flex justify-center py-2">
        {fator ? (
          <img src={fator.qr} alt="QR code da verificação" className="h-44 w-44 rounded-lg bg-white p-2" />
        ) : (
          <div className="flex h-44 w-44 items-center justify-center rounded-lg bg-elevado text-apagado">Gerando…</div>
        )}
      </div>
      {fator && (
        <div className="text-center text-[12px] text-apagado">
          {verSegredo ? (
            <span className="font-mono text-suave select-text">{fator.segredo}</span>
          ) : (
            <button type="button" className="hover:text-texto" onClick={() => setVerSegredo(true)}>
              Não consegue ler? Mostrar o código para digitar
            </button>
          )}
        </div>
      )}
      <CampoCodigo valor={codigo} aoMudar={setCodigo} />
      {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
      <Botao tipo="submit" principal desabilitado={!fator || enviando || codigo.length !== 6} className="py-2">
        {enviando ? 'Conferindo…' : 'Ativar verificação'}
      </Botao>
    </form>
  )
}

/** Admin sem verificação: precisa ligar antes de usar o app. */
export function AdminAtivarDuasEtapas() {
  const { sair } = useSessao()
  return (
    <TelaCheia titulo="Admins precisam da verificação em duas etapas">
      <p className="mb-5 text-center text-[13px] text-suave">
        Como admin, você tem acesso a tudo. Para proteger a produtora, além da senha o Director vai pedir um código do seu
        celular. Leva um minuto.
      </p>
      <AtivarDuasEtapas aoConcluir={() => {}} />
      <div className="mt-4 text-center">
        <button className="text-suave hover:text-texto" onClick={sair}>
          Sair
        </button>
      </div>
    </TelaCheia>
  )
}
