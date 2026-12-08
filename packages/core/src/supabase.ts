// Endereço e chave pública do projeto Supabase.
// A chave "publishable" é pública por natureza: a proteção dos dados está nas
// regras de permissão (RLS) do banco. A chave secreta NUNCA entra aqui.
export const SUPABASE_URL = 'https://ulkkfklpkvwooxczzrya.supabase.co'
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable__Q0cHOx2Ff4JK9xGnr62OA_N1Q6Ipnq'

export type Papel = 'admin' | 'membro'

export type Profile = {
  id: string
  nome: string
  email: string
  papel: Papel
  ativo: boolean
  criado_em: string
  foto: string | null
}

export type Convite = {
  email: string
  papel: Papel
  convidado_por: string | null
  criado_em: string
  usado_em: string | null
}

/** Traduz os erros do Supabase para mensagens claras em português. */
export function traduzirErro(mensagem: string): string {
  const m = mensagem.toLowerCase()
  if (m.includes('database error saving new user') || m.includes('director_sem_convite'))
    return 'Este e-mail ainda não foi convidado. Peça a um admin para te convidar.'
  if (m.includes('invalid login credentials')) return 'E-mail ou senha incorretos.'
  if (m.includes('user already registered')) return 'Já existe uma conta com este e-mail. Use "Entrar".'
  if (m.includes('email not confirmed'))
    return 'E-mail ainda não confirmado. Avise o admin: a confirmação de e-mail deveria estar desligada.'
  if (m.includes('password should be at least') || m.includes('weak password'))
    return 'Senha fraca. Use pelo menos 8 caracteres, misturando letras e números.'
  if (m.includes('unable to validate email') || m.includes('invalid format'))
    return 'E-mail inválido.'
  if (m.includes('duplicate key') && m.includes('convites')) return 'Este e-mail já foi convidado.'
  if (m.includes('failed to fetch') || m.includes('network'))
    return 'Sem conexão com o servidor. Confira a internet.'
  if (m.includes('rate limit')) return 'Muitas tentativas seguidas. Espere um pouco e tente de novo.'
  return mensagem
}
