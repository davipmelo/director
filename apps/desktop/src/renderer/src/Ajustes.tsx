// Preferências: Geral (aparência e atualizações), Minha conta, Equipe, Clientes, Tipos, Modelos e discos ignorados.
import { useEffect, useState, type ReactNode } from 'react'
import type { Cliente, Modelo } from '@director/core'
import { supabase } from './supabase'
import { escrever, useConsulta } from './dados'
import { useSessao } from './Sessao'
import { motion } from 'motion/react'
import { Botao, Camada, Campo, Mensagem, Modal, Seletor } from './ui'
import { MOLA, troca } from './movimento'
import { classeInput } from './Projetos'
import { useHistorico } from './historico'
import { EditorTipos } from './Tipos'
import { Avatar } from './ui'
import { Equipe } from './Equipe'
import { useTema, type ModoTema } from './tema'
import { useSincronizacao } from './sincronizacao'
import type { Atualizacao } from './Atualizacao'
import { AtivarDuasEtapas } from './duasEtapas'

type Aba = 'geral' | 'conta' | 'equipe' | 'clientes' | 'tipos' | 'modelos' | 'discos'

const ABAS: { id: Aba; nome: string }[] = [
  { id: 'geral', nome: 'Geral' },
  { id: 'conta', nome: 'Minha conta' },
  { id: 'equipe', nome: 'Equipe' },
  { id: 'clientes', nome: 'Clientes' },
  { id: 'tipos', nome: 'Tipos de trabalho' },
  { id: 'modelos', nome: 'Modelos de etapas' },
  { id: 'discos', nome: 'Discos ignorados' }
]

/** Janela de preferências (⌘,): conta, aparência, equipe, clientes, tipos, modelos e discos ignorados. */
export function Preferencias({ aoFechar, atualizacao }: { aoFechar: () => void; atualizacao: Atualizacao }) {
  const [aba, setAba] = useState<Aba>('geral')
  return (
    <Camada
      aoFechar={aoFechar}
      z="z-40"
      escFechaDigitando={false}
      painel="flex h-full max-h-[760px] w-full max-w-5xl overflow-hidden rounded-xl border border-borda bg-fundo shadow-2xl"
    >
      <>
        <nav className="flex w-52 shrink-0 flex-col gap-0.5 border-r border-borda bg-lateral p-3">
          <div className="mb-2 px-2 pt-1 text-[15px] font-semibold">Preferências</div>
          {ABAS.map((a) => (
            <button
              key={a.id}
              onClick={() => setAba(a.id)}
              className={`relative rounded-md px-2.5 py-1.5 text-left ${aba === a.id ? 'text-texto' : 'text-suave hover:bg-elevado/60 hover:text-texto'}`}
            >
              {aba === a.id && <motion.span layoutId="prefs-aba" className="absolute inset-0 rounded-md bg-elevado" transition={MOLA.rapida} />}
              <span className="relative">{a.nome}</span>
            </button>
          ))}
          <div className="flex-1" />
          <button onClick={aoFechar} className="rounded-md px-2.5 py-1.5 text-left text-apagado hover:text-texto">
            Fechar <span className="text-[11px]">esc</span>
          </button>
        </nav>
        <div className="min-w-0 flex-1 overflow-auto">
          <motion.div key={aba} {...troca} className="mx-auto max-w-3xl p-8">
            {aba === 'conta' && <MinhaConta />}
            {aba === 'geral' && <Geral atualizacao={atualizacao} />}
            {aba === 'equipe' && <Equipe />}
            {aba === 'clientes' && <Clientes />}
            {aba === 'tipos' && (
              <Cartao titulo="Tipos de trabalho">
                <p className="mb-3 text-[12px] text-suave">Os tipos aparecem nos projetos e nos filtros. Renomear aqui muda em todos os projetos.</p>
                <EditorTipos />
              </Cartao>
            )}
            {aba === 'modelos' && <Modelos />}
            {aba === 'discos' && <DiscosIgnorados />}
          </motion.div>
        </div>
      </>
    </Camada>
  )
}

/** Aba Geral: versão do app, atualizações e aparência. */
function Geral({ atualizacao }: { atualizacao: Atualizacao }) {
  const [versao, setVersao] = useState('')
  useEffect(() => {
    window.director.versao().then(setVersao)
  }, [])
  const { estado } = atualizacao
  const verificando = estado.tipo === 'verificando'
  return (
    <>
      <Cartao titulo="Atualizações">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <div className="font-medium">Director {versao}</div>
            <div className="text-[12px] text-suave">
              {estado.tipo === 'disponivel'
                ? 'Há uma versão nova. Veja o aviso no topo da janela.'
                : verificando
                  ? 'Procurando versão nova…'
                  : 'O app confere sozinho toda vez que abre.'}
            </div>
            {atualizacao.aviso && <div className="mt-1 text-[12px] text-destaque">{atualizacao.aviso}</div>}
          </div>
          <Botao onClick={atualizacao.verificar} desabilitado={verificando}>
            {verificando ? 'Verificando…' : 'Verificar atualizações'}
          </Botao>
        </div>
      </Cartao>
      <div className="h-6" />
      <Aparencia />
    </>
  )
}

function Aparencia() {
  const [modo, setModo] = useTema()
  const opcoes: { id: ModoTema; nome: string; dica: string }[] = [
    { id: 'escuro', nome: 'Escuro', dica: 'Sempre escuro' },
    { id: 'claro', nome: 'Claro', dica: 'Sempre claro' },
    { id: 'sistema', nome: 'Igual ao Mac', dica: 'Segue o modo do sistema' }
  ]
  return (
    <Cartao titulo="Aparência">
      <div className="grid grid-cols-3 gap-3">
        {opcoes.map((o) => (
          <button
            key={o.id}
            onClick={() => setModo(o.id)}
            className={`rounded-lg border p-3 text-left transition ${modo === o.id ? 'border-destaque bg-destaque/10' : 'border-borda hover:bg-elevado'}`}
          >
            <div
              className={`mb-3 h-16 rounded-md border border-borda ${
                o.id === 'escuro' ? 'bg-[#17181b]' : o.id === 'claro' ? 'bg-[#f3f3f5]' : 'bg-gradient-to-r from-[#17181b] from-50% to-[#f3f3f5] to-50%'
              }`}
            />
            <div className="font-medium">{o.nome}</div>
            <div className="text-[12px] text-apagado">{o.dica}</div>
          </button>
        ))}
      </div>
      <p className="mt-3 text-[12px] text-apagado">Fica guardado só neste computador.</p>
    </Cartao>
  )
}

function DiscosIgnorados() {
  const s = useSincronizacao()
  return (
    <Cartao titulo="Discos marcados como “não é da produtora”">
      <p className="mb-3 text-[12px] text-suave">
        Estes discos foram conectados neste Mac e marcados para o Director não oferecer o registro. Nada foi escrito neles.
      </p>
      {s.ignoradosComNome.length === 0 && <div className="text-suave">Nenhum.</div>}
      <div className="divide-y divide-borda/60 overflow-hidden rounded-md border border-borda empty:hidden">
        {s.ignoradosComNome.map((x) => (
          <div key={x.uuid} className="flex items-center gap-3 px-3 py-2">
            <span className="flex-1">{x.nome}</span>
            <Botao onClick={() => s.deixarDeIgnorar(x.uuid)}>Voltar a mostrar</Botao>
          </div>
        ))}
      </div>
    </Cartao>
  )
}

function Cartao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="mb-6 overflow-hidden rounded-lg border border-borda bg-painel">
      <div className="flex min-h-11 items-center gap-2 border-b border-borda bg-elevado/40 px-4 py-2">
        <h2 className="font-semibold">{titulo}</h2>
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
    if (senha.length < 10) return setMsg({ tipo: 'erro', texto: 'A senha precisa ter pelo menos 10 caracteres.' })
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
      <Cartao titulo="Foto">
        <FotoPerfil aoMudar={(m) => setMsg(m)} />
      </Cartao>
      <Cartao titulo="Seu nome">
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
      <Cartao titulo="Trocar senha">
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
          Use pelo menos 10 caracteres. Se um membro esquecer a senha, um admin pode definir uma senha temporária na
          tela Equipe.
        </p>
      </Cartao>
      <Cartao titulo="Verificação em duas etapas">
        <DuasEtapas aoMudar={setMsg} />
      </Cartao>
    </>
  )
}

/** Liga ou desliga a verificação em duas etapas da própria conta. */
function DuasEtapas({ aoMudar }: { aoMudar: (m: { tipo: 'erro' | 'ok'; texto: string }) => void }) {
  const { perfil, nivel, recarregarNivel } = useSessao()
  const [ativando, setAtivando] = useState(false)
  const ligada = nivel?.atual === 'aal2'
  const ehAdmin = perfil?.papel === 'admin'

  async function desligar() {
    if (!confirm('Desligar a verificação em duas etapas? Sua conta fica protegida só pela senha.')) return
    const { data } = await supabase.auth.mfa.listFactors()
    for (const f of data?.all ?? []) {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id })
      if (error) return aoMudar({ tipo: 'erro', texto: 'Não deu para desligar. Tente de novo.' })
    }
    await supabase.auth.refreshSession()
    await recarregarNivel()
    aoMudar({ tipo: 'ok', texto: 'Verificação em duas etapas desligada.' })
  }

  return (
    <>
      <div className="flex items-center gap-3">
        <span className={`h-2 w-2 rounded-full ${ligada ? 'bg-emerald-400' : 'bg-apagado'}`} />
        <div className="min-w-0 flex-1">
          {ligada ? 'Ligada: ao entrar, o Director pede um código do seu celular.' : 'Desligada: sua conta usa só a senha.'}
        </div>
        {ligada ? (
          !ehAdmin && <Botao onClick={desligar}>Desligar</Botao>
        ) : (
          <Botao principal onClick={() => setAtivando(true)}>
            Ligar
          </Botao>
        )}
      </div>
      <p className="mt-2 text-[12px] text-apagado">
        {ehAdmin
          ? 'Obrigatória para admins.'
          : 'Recomendado: mesmo que alguém descubra a sua senha, não entra sem o seu celular.'}
      </p>
      {ativando && (
        <Modal titulo="Ligar a verificação em duas etapas" aoFechar={() => setAtivando(false)}>
          <AtivarDuasEtapas
            aoConcluir={() => {
              setAtivando(false)
              aoMudar({ tipo: 'ok', texto: 'Verificação em duas etapas ligada.' })
            }}
          />
        </Modal>
      )}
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
  const h = useHistorico()

  const clientes = (dados ?? []).filter((c) => c.nome.toLowerCase().includes(busca.toLowerCase()))
  const qtd = (c: ClienteComContagem) => c.projetos[0]?.count ?? 0

  async function renomear(id: string) {
    const atual = dados?.find((c) => c.id === id)
    const e = await h.editar('clientes', id, { nome: texto.trim() }, `nome do cliente “${atual?.nome ?? ''}”`)
    setErro(e && e.includes('duplicate') ? 'Já existe um cliente com esse nome. Use "Juntar" para unir os dois.' : e)
    if (!e) setEditando(null)
    recarregar()
  }

  async function excluir(c: ClienteComContagem) {
    setErro(await h.apagar('clientes', c.id, `cliente “${c.nome}” excluído`))
    recarregar()
  }

  return (
    <Cartao titulo={`Clientes (${dados?.length ?? 0})`}>
      {erro && <div className="mb-3"><Mensagem tipo="erro">{erro}</Mensagem></div>}
      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="Buscar cliente…"
        className={`${classeInput} mb-3`}
      />
      <div className="divide-y divide-borda/60 overflow-hidden rounded-md border border-borda">
        {clientes.map((c) => (
          <div key={c.id} className="group relative flex min-h-11 items-center gap-3 px-3 py-1.5">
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
                <span className="shrink-0 text-right text-[12px] whitespace-nowrap text-apagado group-hover:invisible">
                  {qtd(c)} {qtd(c) === 1 ? 'projeto' : 'projetos'}
                </span>
                <div className="absolute inset-y-0 right-3 hidden items-center gap-1 group-hover:flex">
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
  const h = useHistorico()

  async function novo() {
    const nome = `Novo modelo ${(dados?.length ?? 0) + 1}`
    let id: string | null = null
    const falha = await h.fazer(`modelo “${nome}” criado`, async (e) => {
      id = (await e.criar<{ id: string }>('modelos', { nome, etapas: [] }))[0].id
    })
    setErro(falha)
    if (id) setAberto(id)
    recarregar()
  }

  return (
    <Cartao titulo="Modelos de etapas">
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
  const h = useHistorico()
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
    const limpas = etapas.filter((e) => e.nome.trim()).map((e) => ({ nome: e.nome.trim() }))
    const e = await h.editar('modelos', modelo.id, { nome: nome.trim(), etapas: limpas }, `modelo “${modelo.nome}”`)
    setErro(e && e.includes('duplicate') ? 'Já existe um modelo com esse nome.' : e)
    if (!e) aoSalvar()
  }

  async function excluir() {
    setErro(await h.apagar('modelos', modelo.id, `modelo “${modelo.nome}” excluído`))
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
                    <button disabled={i === 0} onClick={() => mover(i, -1)} className="px-1 text-suave hover:text-texto disabled:opacity-30" title="Subir">↑</button>
                    <button disabled={i === etapas.length - 1} onClick={() => mover(i, 1)} className="px-1 text-suave hover:text-texto disabled:opacity-30" title="Descer">↓</button>
                    <button onClick={() => setEtapas(etapas.filter((_, j) => j !== i))} className="px-1 text-red-300/70 hover:text-red-300" title="Tirar">✕</button>
                  </>
                ) : (
                  <span className="flex-1">{e.nome}</span>
                )}
              </li>
            ))}
          </ol>
          {podeEditar && (
            <div className="mt-3 flex items-center gap-2">
              <Botao onClick={() => setEtapas([...etapas, { nome: '' }])}>+ Etapa</Botao>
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

/** Escolher, reduzir e salvar a foto de perfil (fica pequena: 256 px, JPEG). */
function FotoPerfil({ aoMudar }: { aoMudar: (m: { tipo: 'erro' | 'ok'; texto: string }) => void }) {
  const { perfil, recarregarPerfil } = useSessao()
  const [salvando, setSalvando] = useState(false)

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return
    setSalvando(true)
    try {
      const imagem = await createImageBitmap(arquivo)
      const lado = Math.min(imagem.width, imagem.height)
      const tela = document.createElement('canvas')
      tela.width = tela.height = 256
      tela.getContext('2d')!.drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, 256, 256)
      const dados = tela.toDataURL('image/jpeg', 0.85)
      await salvar(dados)
    } catch {
      aoMudar({ tipo: 'erro', texto: 'Não deu para abrir essa imagem. Tente um JPG ou PNG.' })
    }
    setSalvando(false)
  }

  async function salvar(foto: string | null) {
    const falha = await escrever(supabase.rpc('definir_minha_foto', { nova_foto: foto }))
    if (falha) aoMudar({ tipo: 'erro', texto: falha })
    else {
      aoMudar({ tipo: 'ok', texto: foto ? 'Foto atualizada.' : 'Foto removida.' })
      recarregarPerfil()
    }
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar nome={perfil!.nome} foto={perfil!.foto} tamanho={64} />
      <label className="cursor-pointer rounded-md border border-borda px-3 py-1.5 font-medium hover:bg-elevado">
        {salvando ? 'Salvando…' : perfil!.foto ? 'Trocar foto' : 'Escolher foto'}
        <input type="file" accept="image/*" className="hidden" onChange={(e) => escolher(e.target.files?.[0])} />
      </label>
      {perfil!.foto && (
        <Botao perigo onClick={() => salvar(null)}>
          Remover
        </Botao>
      )}
    </div>
  )
}
