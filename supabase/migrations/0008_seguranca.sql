-- =====================================================================
-- 0008: revisão de segurança (Director 0.3.0)
-- Rode no SQL Editor do Supabase depois da 0007. Pode rodar mais de uma vez.
--
--   1. Convite com código: para criar a conta é preciso o e-mail convidado E o
--      código que o admin passa para a pessoa. O convite vale 7 dias.
--   2. Verificação em duas etapas: funções de admin só valem depois do código do
--      celular; quem ativou a verificação só acessa os dados depois do código.
--   3. Funções fechadas para quem não fez login.
--   4. "Quem fez" é sempre preenchido pelo banco, não pelo app.
--   5. Senha temporária não vale para admins; conta desativada não apaga comentários.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Convite com código
-- ---------------------------------------------------------------------
-- Código de 8 caracteres, sem letras e números que se confundem (0/O, 1/I/L).
create or replace function public.gerar_codigo_convite()
returns text language plpgsql volatile set search_path = '' as $$
declare
  alfabeto constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(8);
  codigo text := '';
begin
  for i in 0..7 loop
    codigo := codigo || substr(alfabeto, 1 + (get_byte(bytes, i) % length(alfabeto)), 1);
  end loop;
  return codigo;
end;
$$;
-- Só gera um código aleatório; quem convida precisa poder usar (é o valor padrão da coluna).
revoke execute on function public.gerar_codigo_convite from public, anon;
grant execute on function public.gerar_codigo_convite to authenticated;

alter table public.convites add column if not exists codigo text not null default public.gerar_codigo_convite();
alter table public.convites add column if not exists expira_em timestamptz not null default now() + interval '7 days';
-- Quem convidou é sempre quem está logado.
alter table public.convites alter column convidado_por set default auth.uid();

create or replace function public.verificar_convite()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Mesma mensagem para "sem convite", "código errado" e "convite vencido":
  -- assim ninguém descobre quais e-mails foram convidados.
  if not exists (
    select 1 from public.convites
     where email = lower(new.email)
       and usado_em is null
       and expira_em > now()
       and codigo = upper(trim(coalesce(new.raw_user_meta_data ->> 'codigo', '')))
  ) then
    raise exception 'DIRECTOR_SEM_CONVITE';
  end if;
  return new;
end;
$$;

-- O código não fica guardado no cadastro da pessoa.
create or replace function public.criar_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, nome, papel)
  select
    new.id,
    lower(new.email),
    coalesce(
      nullif(new.raw_user_meta_data ->> 'nome', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(new.email, '@', 1)
    ),
    c.papel
  from public.convites c
  where c.email = lower(new.email);

  update public.convites set usado_em = now() where email = lower(new.email);
  update auth.users set raw_user_meta_data = raw_user_meta_data - 'codigo' where id = new.id;
  return new;
end;
$$;

-- Admin gera um código novo (e mais 7 dias) para um convite pendente.
create or replace function public.renovar_convite(p_email text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  novo text := public.gerar_codigo_convite();
begin
  if not public.eh_admin() then raise exception 'Só admin pode renovar convites.'; end if;
  update public.convites
     set codigo = novo, expira_em = now() + interval '7 days'
   where email = lower(p_email) and usado_em is null;
  if not found then raise exception 'Convite não encontrado.'; end if;
  return novo;
end;
$$;

-- Ninguém escolhe o próprio código ou a validade ao convidar.
revoke insert on public.convites from authenticated;
grant insert (email, papel) on public.convites to authenticated;

-- ---------------------------------------------------------------------
-- 2. Verificação em duas etapas (código do celular)
-- ---------------------------------------------------------------------
-- A sessão está no nível certo? Quem ativou a verificação precisa ter digitado o código.
create or replace function public.nivel_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
      or not exists (
        select 1 from auth.mfa_factors
         where user_id = auth.uid() and status = 'verified'
      );
$$;

create or replace function public.eh_ativo()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and ativo)
     and public.nivel_ok();
$$;

-- Admin só age como admin depois do código do celular.
create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and ativo and papel = 'admin')
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

-- Admin tira a verificação de alguém que perdeu o celular (a pessoa ativa de novo depois).
create or replace function public.remover_duas_etapas(pessoa uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só admin pode fazer isso.'; end if;
  if pessoa = auth.uid() then raise exception 'Peça a outro admin para tirar a sua.'; end if;
  delete from auth.mfa_factors where user_id = pessoa;
end;
$$;

-- Quem tem a verificação ligada (para a tela Equipe mostrar).
create or replace function public.pessoas_com_duas_etapas()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select distinct user_id from auth.mfa_factors where status = 'verified' and public.eh_ativo();
$$;

-- ---------------------------------------------------------------------
-- 3. Senha temporária: só para membros (nunca para outro admin)
-- ---------------------------------------------------------------------
create or replace function public.definir_senha_temporaria(pessoa uuid, senha text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só admin pode definir senhas.'; end if;
  if length(senha) < 10 then raise exception 'A senha precisa ter pelo menos 10 caracteres.'; end if;
  if not exists (select 1 from public.profiles where id = pessoa and papel = 'membro') then
    raise exception 'Senha temporária só vale para membros. Um admin que esqueceu a senha usa "Esqueci a senha" no Supabase.';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(senha, extensions.gen_salt('bf')),
         updated_at = now()
   where id = pessoa;
end;
$$;

-- ---------------------------------------------------------------------
-- 4. Funções: fechadas para quem não fez login
--    (antes o "revoke from anon" não valia, porque a permissão vinha de "public")
-- ---------------------------------------------------------------------
revoke execute on function
  public.eh_ativo(), public.eh_admin(), public.nivel_ok(),
  public.definir_papel(uuid, public.papel), public.definir_ativo(uuid, boolean),
  public.definir_meu_nome(text), public.definir_minha_foto(text),
  public.definir_senha_temporaria(uuid, text), public.juntar_clientes(uuid, uuid),
  public.renovar_convite(text), public.remover_duas_etapas(uuid), public.pessoas_com_duas_etapas(),
  public.rotulo_status(text, text)
from public, anon;
grant execute on function
  public.eh_ativo(), public.eh_admin(), public.nivel_ok(),
  public.definir_papel(uuid, public.papel), public.definir_ativo(uuid, boolean),
  public.definir_meu_nome(text), public.definir_minha_foto(text),
  public.definir_senha_temporaria(uuid, text), public.juntar_clientes(uuid, uuid),
  public.renovar_convite(text), public.remover_duas_etapas(uuid), public.pessoas_com_duas_etapas(),
  public.rotulo_status(text, text)
to authenticated;

-- Tabelas e funções criadas no futuro já nascem fechadas para quem não fez login.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- ---------------------------------------------------------------------
-- 5. "Quem fez" sempre preenchido pelo banco
-- ---------------------------------------------------------------------
create or replace function public.trg_autor()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- auth.uid() vazio = SQL Editor ou manutenção: mantém o que veio.
  if auth.uid() is null then return new; end if;
  if tg_table_name in ('clientes', 'projetos') then
    if tg_op = 'INSERT' then new.criado_por := auth.uid();
    else new.criado_por := old.criado_por; end if;
  elsif tg_table_name = 'referencias' then
    if tg_op = 'INSERT' then new.adicionado_por := auth.uid();
    else new.adicionado_por := old.adicionado_por; end if;
  elsif tg_table_name = 'atividades' then
    if tg_op = 'INSERT' and new.tipo = 'comentario' then new.autor_id := auth.uid(); end if;
  elsif tg_table_name = 'copias' then
    if new.verificado_por is not null
       and (tg_op = 'INSERT' or new.verificado_por is distinct from old.verificado_por
            or new.verificado_em is distinct from old.verificado_em) then
      new.verificado_por := auth.uid();
    end if;
  elsif tg_table_name = 'discos' then
    if new.ultimo_scan_por is not null
       and (tg_op = 'INSERT' or new.ultimo_scan_por is distinct from old.ultimo_scan_por
            or new.ultimo_scan_em is distinct from old.ultimo_scan_em) then
      new.ultimo_scan_por := auth.uid();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists director_autor on public.clientes;
drop trigger if exists director_autor on public.projetos;
drop trigger if exists director_autor on public.referencias;
drop trigger if exists director_autor on public.atividades;
drop trigger if exists director_autor on public.copias;
drop trigger if exists director_autor on public.discos;
create trigger director_autor before insert or update on public.clientes for each row execute function public.trg_autor();
create trigger director_autor before insert or update on public.projetos for each row execute function public.trg_autor();
create trigger director_autor before insert or update on public.referencias for each row execute function public.trg_autor();
create trigger director_autor before insert on public.atividades for each row execute function public.trg_autor();
create trigger director_autor before insert or update on public.copias for each row execute function public.trg_autor();
create trigger director_autor before insert or update on public.discos for each row execute function public.trg_autor();

-- ---------------------------------------------------------------------
-- 6. Conta desativada não apaga comentários
-- ---------------------------------------------------------------------
drop policy if exists "apagar comentario" on public.atividades;
create policy "apagar comentario" on public.atividades for delete to authenticated
  using (public.eh_ativo() and tipo = 'comentario' and (autor_id = auth.uid() or public.eh_admin()));
