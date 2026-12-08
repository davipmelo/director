-- =====================================================================
-- Director · Fase 1: equipe, convites e permissões
-- Rodar uma vez no Supabase: SQL Editor → colar tudo → Run.
-- =====================================================================

-- Papéis possíveis
create type public.papel as enum ('admin', 'membro');

-- ---------------------------------------------------------------------
-- Convites: só e-mails desta lista conseguem criar conta.
-- ---------------------------------------------------------------------
create table public.convites (
  email          text primary key check (email = lower(email)),
  papel          public.papel not null default 'membro',
  convidado_por  uuid references auth.users (id) on delete set null default auth.uid(),
  criado_em      timestamptz not null default now(),
  usado_em       timestamptz
);

-- ---------------------------------------------------------------------
-- Perfis: uma linha por pessoa da equipe (criada sozinha no cadastro).
-- ---------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  nome       text not null default '',
  email      text not null,
  papel      public.papel not null default 'membro',
  ativo      boolean not null default true,
  criado_em  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Funções de apoio usadas nas permissões
-- ---------------------------------------------------------------------
create or replace function public.eh_ativo()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and ativo);
$$;

create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and ativo and papel = 'admin');
$$;

-- ---------------------------------------------------------------------
-- Cadastro só por convite (vale para e-mail/senha e para Google)
-- ---------------------------------------------------------------------
create or replace function public.verificar_convite()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.convites where email = lower(new.email)) then
    raise exception 'DIRECTOR_SEM_CONVITE';
  end if;
  return new;
end;
$$;

create trigger director_verificar_convite
  before insert on auth.users
  for each row execute function public.verificar_convite();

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
  return new;
end;
$$;

create trigger director_criar_profile
  after insert on auth.users
  for each row execute function public.criar_profile();

-- ---------------------------------------------------------------------
-- Ações de admin (feitas por funções, para ninguém mudar o próprio papel)
-- ---------------------------------------------------------------------
create or replace function public.definir_papel(pessoa uuid, novo_papel public.papel)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só admin pode mudar papéis.'; end if;
  if pessoa = auth.uid() then raise exception 'Você não pode mudar o seu próprio papel.'; end if;
  update public.profiles set papel = novo_papel where id = pessoa;
end;
$$;

create or replace function public.definir_ativo(pessoa uuid, novo_ativo boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só admin pode desativar pessoas.'; end if;
  if pessoa = auth.uid() then raise exception 'Você não pode desativar a si mesmo.'; end if;
  update public.profiles set ativo = novo_ativo where id = pessoa;
end;
$$;

-- Cada pessoa pode mudar só o próprio nome.
create or replace function public.definir_meu_nome(novo_nome text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_ativo() then raise exception 'Conta desativada.'; end if;
  update public.profiles set nome = trim(novo_nome) where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------
-- Permissões (RLS): o banco recusa o que a pessoa não pode fazer.
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.convites enable row level security;

-- Perfis: qualquer pessoa ativa vê a equipe. A própria pessoa sempre vê
-- o seu perfil (para o app saber se a conta foi desativada).
create policy "ver equipe" on public.profiles
  for select to authenticated
  using (public.eh_ativo() or id = auth.uid());

-- Ninguém escreve direto na tabela de perfis: só pelas funções acima.
revoke insert, update, delete on public.profiles from anon, authenticated;

-- Convites: só admin vê, cria e cancela.
create policy "admin ve convites" on public.convites
  for select to authenticated using (public.eh_admin());
create policy "admin cria convites" on public.convites
  for insert to authenticated with check (public.eh_admin());
create policy "admin cancela convites" on public.convites
  for delete to authenticated using (public.eh_admin() and usado_em is null);
revoke update on public.convites from anon, authenticated;

revoke all on public.convites, public.profiles from anon;
revoke execute on function public.definir_papel, public.definir_ativo, public.definir_meu_nome from anon;
