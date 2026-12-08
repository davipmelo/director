// Tela Ajustes: Minha conta, Clientes e Modelos de etapas.
import { useEffect, useState, type ReactNode } from 'react'
import type { Cliente, Modelo } from '@director/core'
import { supabase } from './supabase'
import { escrever, useConsulta } from './dados'
import { useSessao } from './Sessao'
import { Botao, Campo, Mensagem, Modal, Seletor } from './ui'
import { classeInput } from './Projetos'

type Aba = 'conta' | 'clientes' | 'modelos'

const ABAS: { id: Aba; nome: string; cor: string }[] = [
  { id: 'conta', nome: 'Minha conta', cor: 'bg-sky-400' },
  { id: 'clientes', nome: 'Clientes', cor: 'bg-violet-400' },
  { id: 'modelos', nome: 'Modelos de etapas', cor: 'bg-emerald-400' }
]

export function Ajustes() {
  const [aba, setAba] = useState<Aba>('conta')
  return (
    <div className="mx-auto w-full max-w-3xl p-8">
      <div className="mb-6 flex gap-1 rounded-lg border border-borda bg-painel p-1">
        {ABAS.map((a) => (
          <button
            key={a.id}
            onClick={() => setAba(a.id)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-md px-3 py-1.5 font-medium transition ${
              aba === a.id ? 'bg-elevado text-texto' : 'text-suave hover:text-texto'
            }`}
          >
            <span className={`h-2 w-2 rounded-full ${a.cor} ${aba === a.id ? '' : 'opacity-40'}`} />
            {a.nome}
          </button>
        ))}
      </div>
      {aba === 'conta' && <MinhaConta />}
      {aba === 'clientes' && <Clientes />}
      {aba === 'modelos' && <Modelos />}
    </div>
  )
}

function Cartao({ titulo, cor, children }: { titulo: string; cor: string; children: ReactNode }) {
  return (
    <section className="mb-6 overflow-hidden rounded-lg border border-borda bg-painel">
      <div className="flex items-center gap-2 border-b border-borda bg-elevado/40 px-4 py-2.5">
        <span className={`h-3 w-1 rounded-full ${cor}`} />
        <h2 className="font-medium">{titulo}</h2>
      </div>
      <div className="p-4">{children}</div>
    </section>
  )
}

// ---------------------------------------------------------------------
// Minha conta
// ---------------------------------------------------------------------
function MinhaConta() {
  const { perfil, recarregarPerfil } = useSessao()
  const [nome, setNome] = useState(perfil!.nome)
  const [senha, setSenha] = useState('')
  const [senha2, setSenha2] = useState('')
  const [msg, setMsg] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null)

  async function salvarNome() {
    const erro = await escrever(supabase.rpc('definir_meu_nome', { novo_nome: nome }))
    if (erro) setMsg({ tipo: 'erro', texto: erro })
    else {
      setMsg({ tipo: 'ok', texto: 'Nome atualizado.' })
      recarregarPerfil()
    }
  }

  async function trocarSenha() {
    if (senha.length < 8) return setMsg({ tipo: 'erro', texto: 'A senha precisa ter pelo menos 8 caracteres.' })
    if (senha !== senha2) return setMsg({ tipo: 'erro', texto: 'As duas senhas não são iguais.' })
    const { error } = await supabase.auth.updateUser({ password: senha })
    if (error) setMsg({ tipo: 'erro', texto: 'Não deu para trocar a senha. Tente outra.' })
    else {
      setMsg({ tipo: 'ok', texto: 'Senha trocada. Você continua conectado.' })
      setSenha('')
      setSenha2('')
    }
  }

  return (
    <>
      {msg && <div className="mb-4"><Mensagem tipo={msg.tipo}>{msg.texto}</Mensagem></div>}
      <Cartao titulo="Seu nome" cor="bg-sky-400">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Campo valor={nome} aoMudar={setNome} />
          </div>
          <Botao principal desabilitado={!nome.trim() || nome.trim() === perfil!.nome} onClick={salvarNome}>
            Salvar
          </Botao>
        </div>
        <p className="mt-2 text-[12px] text-apagado">{perfil!.email}</p>
      </Cartao>
      <Cartao titulo="Trocar senha" cor="bg-sky-400">
        <div className="grid grid-cols-2 gap-2">
          <Campo tipo="password" rotulo="Nova senha" valor={senha} aoMudar={setSenha} autoComplete="new-password" />
          <Campo tipo="password" rotulo="Repita a nova senha" valor={senha2} aoMudar={setSenha2} autoComplete="new-password" />
        </div>
        <div className="mt-3 flex justify-end">
          <Botao principal desabilitado={!senha || !senha2} onClick={trocarSenha}>
            Trocar senha
          </Botao>
        </div>
        <p className="mt-2 text-[12px] text-apagado">
          Se alguém esquecer a senha, um admin pode definir uma senha temporária na tela Equipe.
        </p>
      </Cartao>
    </>
  )
}

// ---------------------------------------------------------------------
// Clientes
// ---------------------------------------------------------------------
type ClienteComContagem = Cliente & { projetos: { count: number }[] }

function Clientes() {
  const { perfil } = useSessao()
  const ehAdmin = perfil?.papel === 'admin'
  const { dados, recarregar } = useConsulta<ClienteComContagem[]>(
    () => supabase.from('clientes').select('id,nome,projetos(count)').order('nome'),
    [],
    ['clientes', 'projetos']
  )
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [juntando, setJuntando] = useState<ClienteComContagem | null>(null)

  const clientes = (dados ?? []).filter((c) => c.nome.toLowerCase().includes(busca.toLowerCase()))
  const qtd = (c: ClienteComContagem) => c.projetos[0]?.count ?? 0

  async function renomear(id: string) {
    const e = await escrever(supabase.from('clientes').update({ nome: texto.trim() }).eq('id', id))
    setErro(e && e.includes('duplicate') ? 'Já existe um cliente com esse nome. Use "Juntar" para unir os dois.' : e)
    if (!e) setEditando(null)
    recarregar()
  }

  async function excluir(c: ClienteComContagem) {
    if (!confirm(`Excluir o cliente "${c.nome}"?`)) return
    setErro(await escrever(supabase.from('clientes').delete().eq('id', c.id)))
    recarregar()
  }

  return (
    <Cartao titulo={`Clientes (${dados?.length ?? 0})`} cor="bg-violet-400">
      {erro && <div className="mb-3"><Mensagem tipo="erro">{erro}</Mensagem></div>}
      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar cliente…"
        className={`${classeInput} mb-3`}
      />
      <div className="divide-y divide-borda/60 overflow-hidden rounded-md border border-borda">
        {clientes.map((c) => (
          <div key={c.id} className="group flex items-center gap-3 px-3 py-2">
            {editando === c.id ? (
              <>
                <input
                  autoFocus
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && texto.trim()) renomear(c.id)
                    if (e.key === 'Escape') setEditando(null)
                  }}
                  className={`${classeInput.replace('w-full ', '')} min-w-0 flex-1`}
                />
                <Botao principal desabilitado={!texto.trim()} onClick={() => renomear(c.id)}>
                  Salvar
                </Botao>
                <Botao onClick={() => setEditando(null)}>Cancelar</Botao>
              </>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate">{c.nome}</span>
                <span className="text-[12px] text-apagado">
                  {qtd(c)} {qtd(c) === 1 ? 'projeto' : 'projetos'}
                </span>
                <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
                  <Botao
                    onClick={() => {
                      setEditando(c.id)
                      setTexto(c.nome)
                      setErro(null)
                    }}
                  >
                    Renomear
                  </Botao>
                  {ehAdmin && <Botao onClick={() => setJuntando(c)}>Juntar…</Botao>}
                  {ehAdmin && qtd(c) === 0 && (
                    <Botao perigo onClick={() => excluir(c)}>
                      Excluir
                    </Botao>
                  )}
                </div>
              </>
            )}
          </div>
        ))}
        {clientes.length === 0 && <div className="p-3 text-suave">Nenhum cliente.</div>}
      </div>
      <p className="mt-2 text-[12px] text-apagado">
        “Juntar” serve para clientes duplicados (ex.: “Mosc. Shoes” e “Moscardini Shoes”): os projetos passam para um só e o
        outro some. Só dá para excluir cliente sem projetos.
      </p>
      {juntando && (
        <ModalJuntar
          remover={juntando}
          outros={(dados ?? []).filter((c) => c.id !== juntando.id)}
          aoFechar={() => setJuntando(null)}
          aoJuntar={async (manter) => {
            const e = await escrever(supabase.rpc('juntar_clientes', { manter, remover: juntando.id }))
            setErro(e)
            setJuntando(null)
            recarregar()
          }}
        />
      )}
    </Cartao>
  )
}

function ModalJuntar({
  remover,
  outros,
  aoFechar,
  aoJuntar
}: {
  remover: ClienteComContagem
  outros: ClienteComContagem[]
  aoFechar: () => void
  aoJuntar: (manter: string) => void
}) {
  const [manter, setManter] = useState<string | null>(null)
  const alvo = outros.find((o) => o.id === manter)
  return (
    <Modal titulo={`Juntar “${remover.nome}” com outro cliente`} aoFechar={aoFechar}>
      <div className="flex flex-col gap-3">
        <Seletor<string>
          valor={manter}
          opcoes={outros.map((o) => ({ id: o.id, nome: o.nome }))}
          aoMudar={setManter}
          vazio="Escolha o cliente que vai ficar…"
          className="w-full py-1.5"
        />
        {alvo && (
          <Mensagem tipo="aviso">
            Os {remover.projetos[0]?.count ?? 0} projetos de “{remover.nome}” passam para “{alvo.nome}”, e “{remover.nome}”
            deixa de existir. Isso não pode ser desfeito.
          </Mensagem>
        )}
        <div className="flex justify-end gap-2">
          <Botao onClick={aoFechar}>Cancelar</Botao>
          <Botao principal desabilitado={!manter} onClick={() => manter && aoJuntar(manter)}>
            Juntar
          </Botao>
        </div>
      </div>
    </Modal>
  )
}

// ---------------------------------------------------------------------
// Modelos de etapas
// ---------------------------------------------------------------------
type EtapaModelo = Modelo['etapas'][number]

const AUTOMATICAS = [
  { id: 'backup_bruto' as const, nome: 'Marca sozinha: backup do bruto' },
  { id: 'arquivamento' as const, nome: 'Marca sozinha: arquivamento' }
]

function Modelos() {
  const { perfil } = useSessao()
  const ehAdmin = perfil?.papel === 'admin'
  const { dados, recarregar } = useConsulta<Modelo[]>(
    () => supabase.from('modelos').select('*').order('nome'),
    [],
    ['modelos']
  )
  const [aberto, setAberto] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  async function novo() {
    const { data, error } = await supabase
      .from('modelos')
      .insert({ nome: `Novo modelo ${(dados?.length ?? 0) + 1}`, etapas: [] })
      .select('id')
      .single()
    if (error) setErro(error.message)
    else {
      setAberto(data.id)
      recarregar()
    }
  }

  return (
    <Cartao titulo="Modelos de etapas" cor="bg-emerald-400">
      <p className="mb-3 text-[12px] text-suave">
        Ao criar um projeto, você escolhe um modelo e as etapas dele entram prontas. Mudar um modelo não altera projetos que
        já existem.
        {!ehAdmin && ' Só admins podem editar os modelos.'}
      </p>
      {erro && <div className="mb-3"><Mensagem tipo="erro">{erro}</Mensagem></div>}
      <div className="flex flex-col gap-2">
        {(dados ?? []).map((m) => (
          <EditorModelo
            key={m.id}
            modelo={m}
            aberto={aberto === m.id}
            alternar={() => setAberto(aberto === m.id ? null : m.id)}
            podeEditar={ehAdmin}
            aoSalvar={recarregar}
          />
        ))}
      </div>
      {ehAdmin && (
        <div className="mt-3">
          <Botao onClick={novo}>+ Novo modelo</Botao>
        </div>
      )}
    </Cartao>
  )
}

function EditorModelo({
  modelo,
  aberto,
  alternar,
  podeEditar,
  aoSalvar
}: {
  modelo: Modelo
  aberto: boolean
  alternar: () => void
  podeEditar: boolean
  aoSalvar: () => void
}) {
  const [nome, setNome] = useState(modelo.nome)
  const [etapas, setEtapas] = useState<EtapaModelo[]>(modelo.etapas)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => {
    setNome(modelo.nome)
    setEtapas(modelo.etapas)
  }, [modelo])

  const mudou = nome !== modelo.nome || JSON.stringify(etapas) !== JSON.stringify(modelo.etapas)
  const mudar = (i: number, e: Partial<EtapaModelo>) => setEtapas(etapas.map((x, j) => (j === i ? { ...x, ...e } : x)))
  const mover = (i: number, d: -1 | 1) => {
    const n = [...etapas]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    setEtapas(n)
  }

  async function salvar() {
    const limpas = etapas.filter((e) => e.nome.trim()).map((e) => ({ nome: e.nome.trim(), automatica: e.automatica ?? null }))
    const e = await escrever(supabase.from('modelos').update({ nome: nome.trim(), etapas: limpas }).eq('id', modelo.id))
    setErro(e && e.includes('duplicate') ? 'Já existe um modelo com esse nome.' : e)
    if (!e) aoSalvar()
  }

  async function excluir() {
    if (!confirm(`Excluir o modelo "${modelo.nome}"? Projetos que já usaram este modelo não mudam.`)) return
    setErro(await escrever(supabase.from('modelos').delete().eq('id', modelo.id)))
    aoSalvar()
  }

  return (
    <div className={`overflow-hidden rounded-md border ${aberto ? 'border-emerald-500/30' : 'border-borda'}`}>
      <button onClick={alternar} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-elevado/50">
        <span className="text-apagado">{aberto ? '▾' : '▸'}</span>
        <span className="flex-1 font-medium">{modelo.nome}</span>
        <span className="text-[12px] text-apagado">{modelo.etapas.length} etapas</span>
      </button>
      {aberto && (
        <div className="border-t border-borda bg-fundo/50 p-3">
          {erro && <div className="mb-2"><Mensagem tipo="erro">{erro}</Mensagem></div>}
          {podeEditar && (
            <input value={nome} onChange={(e) => setNome(e.target.value)} className={`${classeInput} mb-3 font-medium`} />
          )}
          <ol className="flex flex-col gap-1.5">
            {etapas.map((e, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-5 text-right text-[12px] text-apagado">{i + 1}.</span>
                {podeEditar ? (
                  <>
                    <input
                      value={e.nome}
                      onChange={(ev) => mudar(i, { nome: ev.target.value })}
                      className={`${classeInput.replace('w-full ', '')} min-w-0 flex-1`}
                    />
                    <Seletor
                      valor={e.automatica ?? null}
                      opcoes={AUTOMATICAS}
                      vazio="Manual"
                      aoMudar={(v) => mudar(i, { automatica: v })}
                      className="text-[12px]"
                    />
                    <button disabled={i === 0} onClick={() => mover(i, -1)} className="px-1 text-suave hover:text-texto disabled:opacity-30" title="Subir">↑</button>
                    <button disabled={i === etapas.length - 1} onClick={() => mover(i, 1)} className="px-1 text-suave hover:text-texto disabled:opacity-30" title="Descer">↓</button>
                    <button onClick={() => setEtapas(etapas.filter((_, j) => j !== i))} className="px-1 text-red-300/70 hover:text-red-300" title="Tirar">✕</button>
                  </>
                ) : (
                  <span className="flex-1">
                    {e.nome}
                    {e.automatica && <span className="ml-2 text-[11px] text-emerald-300">automática</span>}
                  </span>
                )}
              </li>
            ))}
          </ol>
          {podeEditar && (
            <div className="mt-3 flex items-center gap-2">
              <Botao onClick={() => setEtapas([...etapas, { nome: '', automatica: null }])}>+ Etapa</Botao>
              <Botao perigo onClick={excluir}>
                Excluir modelo
              </Botao>
              <div className="flex-1" />
              {mudou && (
                <Botao
                  onClick={() => {
                    setNome(modelo.nome)
                    setEtapas(modelo.etapas)
                  }}
                >
                  Desfazer
                </Botao>
              )}
              <Botao principal desabilitado={!mudou || !nome.trim()} onClick={salvar}>
                Salvar modelo
              </Botao>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
