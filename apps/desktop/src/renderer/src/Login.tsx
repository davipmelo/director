import { useState, type FormEvent } from 'react'
import { traduzirErro } from '@director/core'
import { supabase } from './supabase'
import { useSessao } from './Sessao'
import { Botao, Campo, Mensagem } from './ui'

type Modo = 'entrar' | 'criar'

/** Tela de entrada: "Entrar" ou "Primeiro acesso" (criar conta com e-mail convidado). */
export function Login() {
  const [modo, setModo] = useState<Modo>('entrar')
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [codigo, setCodigo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const ehMac = window.director.plataforma === 'darwin'

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setErro(null)
    setAviso(null)
    setEnviando(true)
    const emailLimpo = email.trim().toLowerCase()
    try {
      if (modo === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email: emailLimpo, password: senha })
        if (error) setErro(traduzirErro(error.message))
      } else {
        if (nome.trim().length < 2) {
          setErro('Escreva o seu nome.')
          return
        }
        if (codigo.trim().length < 8) {
          setErro('Digite o código do convite (8 letras e números) que o admin te passou.')
          return
        }
        if (senha.length < 10) {
          setErro('A senha precisa ter pelo menos 10 caracteres.')
          return
        }
        const { data, error } = await supabase.auth.signUp({
          email: emailLimpo,
          password: senha,
          options: { data: { nome: nome.trim(), codigo: codigo.trim().toUpperCase() } }
        })
        if (error) setErro(traduzirErro(error.message))
        else if (!data.session)
          setAviso('Conta criada, mas falta confirmar o e-mail. Avise o admin: a confirmação deveria estar desligada.')
      }
    } catch (err) {
      setErro(traduzirErro(err instanceof Error ? err.message : String(err)))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className={`arrastavel h-12 shrink-0 ${ehMac ? '' : 'hidden'}`} />
      <div className="flex flex-1 items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="mb-8 text-center">
            <div className="text-[22px] font-semibold tracking-tight">Director</div>
            <div className="mt-1 text-suave">
              {modo === 'entrar' ? 'Entre com a sua conta' : 'Primeiro acesso: crie a sua conta'}
            </div>
          </div>

          <form onSubmit={enviar} className="flex flex-col gap-3">
            {modo === 'criar' && (
              <Campo rotulo="Seu nome" valor={nome} aoMudar={setNome} autoFocus autoComplete="name" />
            )}
            <Campo
              rotulo="E-mail"
              tipo="email"
              valor={email}
              aoMudar={setEmail}
              autoFocus={modo === 'entrar'}
              autoComplete="email"
            />
            {modo === 'criar' && (
              <Campo
                rotulo="Código do convite (o admin te passa)"
                valor={codigo}
                aoMudar={(v) => setCodigo(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
                autoComplete="off"
              />
            )}
            <Campo
              rotulo={modo === 'criar' ? 'Crie uma senha (mín. 10 caracteres)' : 'Senha'}
              tipo="password"
              valor={senha}
              aoMudar={setSenha}
              autoComplete={modo === 'criar' ? 'new-password' : 'current-password'}
            />

            {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
            {aviso && <Mensagem tipo="aviso">{aviso}</Mensagem>}

            <Botao tipo="submit" principal desabilitado={enviando || !email || !senha} className="mt-1 py-2">
              {enviando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
            </Botao>
          </form>

          <div className="mt-6 text-center text-suave">
            {modo === 'entrar' ? (
              <>
                Recebeu um convite?{' '}
                <button className="text-destaque hover:underline" onClick={() => trocar('criar')}>
                  Criar conta
                </button>
              </>
            ) : (
              <>
                Já tem conta?{' '}
                <button className="text-destaque hover:underline" onClick={() => trocar('entrar')}>
                  Entrar
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )

  function trocar(novo: Modo) {
    setModo(novo)
    setErro(null)
    setAviso(null)
  }
}

/** Mostrado quando a pessoa entrou, mas a conta foi desativada por um admin. */
export function ContaDesativada() {
  const { sair, perfil } = useSessao()
  return (
    <div className="flex h-full flex-col">
      <div className="arrastavel h-12 shrink-0" />
      <div className="flex flex-1 items-center justify-center p-8 text-center">
        <div className="max-w-sm">
          <div className="mb-2 text-[16px] font-medium">Conta desativada</div>
          <p className="mb-6 text-suave">
            {perfil
              ? 'Um admin desativou o seu acesso ao Director. Se acha que foi engano, fale com ele.'
              : 'Não encontramos o seu perfil na equipe. Fale com um admin.'}
          </p>
          <Botao onClick={sair}>Sair</Botao>
        </div>
      </div>
    </div>
  )
}
