import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { traduzirErro, type Convite, type Papel, type Profile } from '@director/core'
import { supabase } from './supabase'
import { copiar } from './menuContexto'
import { useSessao } from './Sessao'
import { Avatar, Botao, Campo, Mensagem, Modal, Secao, Selo, Seletor } from './ui'

/** Tela Equipe: todos veem quem está na equipe; admin convida, muda papéis e desativa. */
export function Equipe() {
  const { perfil } = useSessao()
  const ehAdmin = perfil?.papel === 'admin'
  const [pessoas, setPessoas] = useState<Profile[]>([])
  const [convites, setConvites] = useState<Convite[]>([])
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  const [senhaPara, setSenhaPara] = useState<Profile | null>(null)
  const [comDuasEtapas, setComDuasEtapas] = useState<Set<string>>(new Set())

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('profiles').select('*').order('nome')
    if (error) setErro(traduzirErro(error.message))
    else setPessoas(data as Profile[])
    const v = await supabase.rpc('pessoas_com_duas_etapas')
    if (!v.error) setComDuasEtapas(new Set((v.data as string[]) ?? []))
    if (ehAdmin) {
      const r = await supabase.from('convites').select('*').is('usado_em', null).order('criado_em')
      if (!r.error) setConvites(r.data as Convite[])
    }
  }, [ehAdmin])

  useEffect(() => {
    carregar()
  }, [carregar])

  async function executar(acao: () => PromiseLike<{ error: { message: string } | null }>, sucesso: string) {
    setErro(null)
    setOk(null)
    const { error } = await acao()
    if (error) setErro(traduzirErro(error.message))
    else {
      setOk(sucesso)
      carregar()
    }
  }

  const ativos = pessoas.filter((p) => p.ativo)
  const inativos = pessoas.filter((p) => !p.ativo)

  return (
    <div className="w-full">
      {ehAdmin && <FormConvite aoConvidar={(email, papel) =>
        executar(
          () => supabase.from('convites').insert({ email, papel }),
          `Convite registrado. Passe para ${email} o código que aparece em "Convites pendentes" (vale 7 dias).`
        )
      } />}

      {erro && <div className="mb-4"><Mensagem tipo="erro">{erro}</Mensagem></div>}
      {ok && <div className="mb-4"><Mensagem tipo="ok">{ok}</Mensagem></div>}

      <Secao titulo="Equipe" detalhe={ativos.length}>
        {ativos.map((p) => (
          <LinhaPessoa key={p.id} pessoa={p} souEu={p.id === perfil?.id} ehAdmin={ehAdmin} duasEtapas={comDuasEtapas.has(p.id)}>
            <Botao
              onClick={() =>
                executar(
                  () => supabase.rpc('definir_papel', { pessoa: p.id, novo_papel: p.papel === 'admin' ? 'membro' : 'admin' }),
                  p.papel === 'admin' ? `${p.nome} agora é membro.` : `${p.nome} agora é admin.`
                )
              }
            >
              {p.papel === 'admin' ? 'Tornar membro' : 'Tornar admin'}
            </Botao>
            {p.papel === 'membro' && <Botao onClick={() => setSenhaPara(p)}>Senha temporária</Botao>}
            {comDuasEtapas.has(p.id) && (
              <Botao
                onClick={() => {
                  if (
                    confirm(
                      `Tirar a verificação em duas etapas de ${p.nome}? Use só se a pessoa perdeu o celular. ${
                        p.papel === 'admin' ? 'Ela vai precisar ligar de novo para entrar.' : 'Ela pode ligar de novo em Ajustes.'
                      }`
                    )
                  )
                    executar(() => supabase.rpc('remover_duas_etapas', { pessoa: p.id }), `Verificação de ${p.nome} retirada.`)
                }}
              >
                Tirar verificação
              </Botao>
            )}
            <Botao
              perigo
              onClick={() => {
                if (confirm(`Desativar ${p.nome}? A pessoa perde o acesso, mas o histórico dela é mantido.`))
                  executar(() => supabase.rpc('definir_ativo', { pessoa: p.id, novo_ativo: false }), `${p.nome} foi desativado.`)
              }}
            >
              Desativar
            </Botao>
          </LinhaPessoa>
        ))}
      </Secao>

      {ehAdmin && convites.length > 0 && (
        <Secao titulo="Convites pendentes" detalhe={convites.length}>
          {convites.map((c) => (
            <div key={c.email} className="flex items-center gap-3 px-4 py-3">
              <Avatar nome={c.email} />
              <div className="min-w-0 flex-1">
                <div className="truncate">{c.email}</div>
                <div className="text-[12px] text-apagado">
                  {new Date(c.expira_em) > new Date()
                    ? `Código vale até ${new Date(c.expira_em).toLocaleDateString('pt-BR')}`
                    : 'Código vencido: gere um novo'}
                </div>
              </div>
              {new Date(c.expira_em) > new Date() && (
                <button
                  title="Copiar o código"
                  onClick={() => {
                    copiar(c.codigo)
                    setOk(`Código de ${c.email} copiado. Mande para a pessoa por mensagem.`)
                  }}
                  className="rounded-md bg-elevado px-2 py-1 font-mono text-[13px] tracking-widest hover:bg-destaque/20"
                >
                  {c.codigo}
                </button>
              )}
              <Botao onClick={() => executar(() => supabase.rpc('renovar_convite', { p_email: c.email }), 'Código novo gerado (vale 7 dias). O antigo deixou de valer.')}>
                Novo código
              </Botao>
              <Selo cor={c.papel === 'admin' ? 'destaque' : 'neutro'}>{c.papel}</Selo>
              <Botao
                perigo
                onClick={() =>
                  executar(() => supabase.from('convites').delete().eq('email', c.email), 'Convite cancelado.')
                }
              >
                Cancelar
              </Botao>
            </div>
          ))}
        </Secao>
      )}

      {senhaPara && (
        <ModalSenha
          pessoa={senhaPara}
          aoFechar={() => setSenhaPara(null)}
          aoDefinir={async (senha) => {
            const nome = senhaPara.nome
            setSenhaPara(null)
            await executar(
              () => supabase.rpc('definir_senha_temporaria', { pessoa: senhaPara.id, senha }),
              `Senha temporária de ${nome} definida. Passe a senha para a pessoa e peça para ela trocar em Ajustes › Minha conta.`
            )
          }}
        />
      )}

      {ehAdmin && inativos.length > 0 && (
        <Secao titulo="Desativados" detalhe={inativos.length}>
          {inativos.map((p) => (
            <LinhaPessoa key={p.id} pessoa={p} souEu={false} ehAdmin>
              <Botao
                onClick={() =>
                  executar(() => supabase.rpc('definir_ativo', { pessoa: p.id, novo_ativo: true }), `${p.nome} foi reativado.`)
                }
              >
                Reativar
              </Botao>
            </LinhaPessoa>
          ))}
        </Secao>
      )}
    </div>
  )
}

function FormConvite({ aoConvidar }: { aoConvidar: (email: string, papel: Papel) => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [papel, setPapel] = useState<Papel>('membro')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    await aoConvidar(email.trim().toLowerCase(), papel)
    setEnviando(false)
    setEmail('')
    setPapel('membro')
  }

  return (
    <form onSubmit={enviar} className="mb-6 rounded-lg border border-borda bg-painel p-4">
      <div className="mb-3 font-medium">Convidar pessoa</div>
      <div className="flex gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="email@exemplo.com"
          spellCheck={false}
          className="min-w-0 flex-1 rounded-md border border-borda bg-fundo px-3 py-1.5 outline-none select-text placeholder:text-apagado focus:border-destaque/70"
        />
        <Seletor<Papel>
          valor={papel}
          opcoes={[
            { id: 'membro', nome: 'Membro' },
            { id: 'admin', nome: 'Admin' }
          ]}
          aoMudar={(v) => v && setPapel(v)}
          className="w-28 py-1.5"
        />
        <Botao tipo="submit" principal desabilitado={enviando || !email.includes('@')}>
          Convidar
        </Botao>
      </div>
      <p className="mt-2 text-[12px] text-apagado">
        O Director não manda e-mail: depois de convidar, passe para a pessoa o código que aparece em "Convites pendentes".
        Ela baixa o app, clica em "Criar conta" e usa este e-mail e o código. O código vale 7 dias.
      </p>
    </form>
  )
}

function LinhaPessoa({
  pessoa,
  souEu,
  ehAdmin,
  duasEtapas = false,
  children
}: {
  pessoa: Profile
  souEu: boolean
  ehAdmin: boolean
  duasEtapas?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="group flex items-center gap-3 px-4 py-3">
      <Avatar nome={pessoa.nome} foto={pessoa.foto} tamanho={28} />
      <div className="min-w-0 flex-1">
        <div className="truncate">
          {pessoa.nome}
          {souEu && <span className="ml-1.5 text-apagado">(você)</span>}
        </div>
        <div className="truncate text-[12px] text-apagado">{pessoa.email}</div>
      </div>
      {duasEtapas && (
        <span title="Verificação em duas etapas ligada" className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[11px] text-emerald-300">
          2 etapas
        </span>
      )}
      <Selo cor={pessoa.papel === 'admin' ? 'destaque' : 'neutro'}>{pessoa.papel}</Selo>
      {ehAdmin && !souEu && <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">{children}</div>}
    </div>
  )
}

function ModalSenha({
  pessoa,
  aoFechar,
  aoDefinir
}: {
  pessoa: Profile
  aoFechar: () => void
  aoDefinir: (senha: string) => void
}) {
  const [senha, setSenha] = useState('')
  return (
    <Modal titulo={`Senha temporária para ${pessoa.nome}`} aoFechar={aoFechar}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          if (senha.length >= 10) aoDefinir(senha)
        }}
      >
        <p className="text-suave">
          Use quando a pessoa esquecer a senha. Ela entra com esta senha e depois troca em Ajustes › Minha conta.
        </p>
        <Campo rotulo="Nova senha (mínimo 10 caracteres)" valor={senha} aoMudar={setSenha} autoFocus autoComplete="off" />
        <div className="flex justify-end gap-2">
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao tipo="submit" principal desabilitado={senha.length < 10}>
            Definir senha
          </Botao>
        </div>
      </form>
    </Modal>
  )
}
