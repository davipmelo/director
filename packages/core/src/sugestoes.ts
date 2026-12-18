// Sugestões para "Vincular em lote": para cada pasta sem vínculo de um disco, qual
// projeto ela provavelmente é. Só sugere: nada é gravado sem a pessoa confirmar.
//
// Pistas usadas (cada uma soma pontos):
//   · data no nome da pasta × data de gravação do projeto (vários formatos de data);
//   · palavras do nome do projeto que aparecem no nome da pasta;
//   · palavras do cliente que aparecem na pasta ou nas pastas acima dela;
//   · a nota "Onde estava, segundo o Monday" citando este disco (ex.: "SSD #07" → SSD-07).

export type ProjetoParaSugestao = {
  id: string
  nome: string
  cliente: string
  gravacao_inicio: string | null
  /** Discos citados para este projeto (ex.: textos do Monday "SSD #07 / KINGSTON"). */
  discosCitados?: { tipo: 'SSD' | 'HD'; numero: number }[]
}

export type PastaParaSugestao = { caminho_relativo: string; nome: string }

export type Candidato = { projetoId: string; pontos: number; motivos: string[] }
export type Certeza = 'alta' | 'media' | 'baixa'
export type Sugestao = { caminho_relativo: string; candidatos: Candidato[]; certeza: Certeza | null }

const PALAVRAS_VAZIAS = new Set(
  'de da do das dos e a o as os em no na nos nas com para por um uma the and of to video videos foto fotos projeto projetos job jobs cliente clientes material bruto brutos edicao final finalizados arquivos backup ltda me eireli sa'.split(
    ' '
  )
)

export function normalizarTexto(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

export function palavras(s: string): string[] {
  return normalizarTexto(s)
    .split(' ')
    .filter((p) => p && !PALAVRAS_VAZIAS.has(p) && (p.length >= 3 || /^\d{2,}$/.test(p)))
}

const valida = (a: number, m: number, d: number) => a >= 1990 && a <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31
const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** Datas escritas no nome de uma pasta: 2026_12_16, 2026-12-16, 16_12_2026, 16.12.26… */
export function datasNoNome(nome: string): string[] {
  const achadas = new Set<string>()
  for (const m of nome.matchAll(/(?<!\d)(\d{4})[._\- ](\d{1,2})[._\- ](\d{1,2})(?!\d)/g)) {
    const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
    if (valida(a, mes, d)) achadas.add(iso(a, mes, d))
  }
  for (const m of nome.matchAll(/(?<!\d)(\d{1,2})[._\- ](\d{1,2})[._\- ](\d{4}|\d{2})(?!\d)/g)) {
    const a = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
    const [d, mes] = [Number(m[1]), Number(m[2])]
    if (valida(a, mes, d)) achadas.add(iso(a, mes, d))
  }
  for (const m of nome.matchAll(/(?<!\d)(20\d{2})(\d{2})(\d{2})(?!\d)/g)) {
    const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
    if (valida(a, mes, d)) achadas.add(iso(a, mes, d))
  }
  return [...achadas]
}

const diasEntre = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000

/** "SSD-07" → { SSD, 7 }; "HD 3" → { HD, 3 }. */
export function identificarDisco(nome: string): { tipo: 'SSD' | 'HD'; numero: number } | null {
  const m = normalizarTexto(nome).match(/\b(ssd|hd|hdd)\s*(\d{1,3})\b/)
  return m ? { tipo: m[1] === 'ssd' ? 'SSD' : 'HD', numero: Number(m[2]) } : null
}

/** Discos citados num texto do Monday ("SSD #07 / KINGSTON, SSD #04 / SANDISK"). */
export function discosNoTexto(texto: string, tipoPadrao: 'SSD' | 'HD'): { tipo: 'SSD' | 'HD'; numero: number }[] {
  return texto
    .split(',')
    .map((parte) => {
      const m = parte.match(/#\s*(\d{1,3})/) ?? parte.match(/(?<![\d.])(\d{1,3})(?![\d.])/)
      if (!m) return null
      const tipo: 'SSD' | 'HD' = /ssd/i.test(parte) ? 'SSD' : /\bhd/i.test(parte) ? 'HD' : tipoPadrao
      return { tipo, numero: Number(m[1]) }
    })
    .filter((x): x is { tipo: 'SSD' | 'HD'; numero: number } => !!x)
}

export function sugerirVinculos(
  pastas: PastaParaSugestao[],
  projetos: ProjetoParaSugestao[],
  nomeDisco: string
): Sugestao[] {
  const disco = identificarDisco(nomeDisco)
  const prep = projetos.map((p) => ({
    p,
    nomeP: [...new Set(palavras(p.nome))],
    clienteP: [...new Set(palavras(p.cliente))],
    citado: !!disco && (p.discosCitados ?? []).some((d) => d.tipo === disco.tipo && d.numero === disco.numero)
  }))

  return pastas.map((pasta) => {
    const doNome = new Set(palavras(pasta.nome))
    const doCaminho = new Set(palavras(pasta.caminho_relativo))
    const datas = datasNoNome(pasta.nome)
    const candidatos: Candidato[] = []
    for (const { p, nomeP, clienteP, citado } of prep) {
      let pontos = 0
      const motivos: string[] = []
      if (nomeP.length) {
        const achadas = nomeP.filter((w) => doNome.has(w))
        const fracao = achadas.length / nomeP.length
        if (achadas.length) {
          pontos += 0.4 * fracao + (achadas.length >= 2 ? 0.05 : 0)
          motivos.push(`nome (${achadas.length}/${nomeP.length} palavras)`)
        }
      }
      if (clienteP.length) {
        const achadas = clienteP.filter((w) => doCaminho.has(w))
        if (achadas.length) {
          pontos += 0.25 * (achadas.length / clienteP.length)
          motivos.push('cliente')
        }
      }
      if (datas.length && p.gravacao_inicio) {
        const menor = Math.min(...datas.map((d) => diasEntre(d, p.gravacao_inicio!)))
        if (menor < 1) (pontos += 0.4), motivos.push('mesma data')
        else if (menor <= 3) (pontos += 0.3), motivos.push('data próxima')
        else if (menor <= 31) pontos += 0.08
        else if (menor > 60) pontos -= 0.25
      }
      if (citado && pontos > 0) (pontos += 0.15), motivos.push('Monday citava este disco')
      if (pontos >= 0.25) candidatos.push({ projetoId: p.id, pontos: Math.min(1, pontos), motivos })
    }
    candidatos.sort((a, b) => b.pontos - a.pontos)
    const [primeiro, segundo] = candidatos
    let certeza: Certeza | null = null
    if (primeiro) {
      const folga = primeiro.pontos - (segundo?.pontos ?? 0)
      certeza = primeiro.pontos >= 0.7 && folga >= 0.15 ? 'alta' : primeiro.pontos >= 0.45 ? 'media' : 'baixa'
    }
    return { caminho_relativo: pasta.caminho_relativo, candidatos: candidatos.slice(0, 3), certeza }
  })
}

/**
 * Tira da lista as pastas "de agrupar" (ex.: a pasta do cliente) quando uma pasta dentro
 * dela tem sugestão igual ou melhor para o mesmo projeto.
 */
export function semPastasDeAgrupar(sugestoes: Sugestao[]): Sugestao[] {
  return sugestoes.filter((s) => {
    const melhor = s.candidatos[0]
    if (!melhor) return true
    return !sugestoes.some(
      (outra) =>
        outra !== s &&
        outra.caminho_relativo.startsWith(s.caminho_relativo + '/') &&
        outra.candidatos[0]?.projetoId === melhor.projetoId &&
        outra.candidatos[0].pontos >= melhor.pontos - 0.05
    )
  })
}
