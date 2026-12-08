-- =====================================================================
-- Director · Fase 3: discos, cópias e etapas automáticas
-- + senha temporária (admin) e juntar clientes duplicados
-- Rodar uma vez no Supabase: SQL Editor → New query → colar tudo → Run.
-- =====================================================================

create type public.tipo_disco as enum ('HD', 'SSD');
create type public.status_disco as enum ('ativo', 'inativo', 'defeito');
create type public.papel_copia as enum ('trabalho', 'arquivo');
create type public.estado_copia as enum ('bruto', 'completo');

-- ---------------------------------------------------------------------
-- Discos
-- ---------------------------------------------------------------------
create table public.discos (
  id                uuid primary key default gen_random_uuid(),
  nome              text not null,
  tipo              public.tipo_disco not null,
  marca             text not null default '',
  finalidade        text not null default '',
  dono_id           uuid references public.profiles (id) on delete set null,
  status            public.status_disco not null default 'ativo',
  formatacao        text not null default '',
  capacidade_bytes  bigint,
  livre_bytes       bigint,
  volume_uuid       text,
  ultimo_scan_em    timestamptz,
  ultimo_scan_por   uuid references public.profiles (id) on delete set null,
  observacoes       text not null default '',
  criado_em         timestamptz not null default now()
);
create unique index discos_nome_unico on public.discos (lower(nome));

-- ---------------------------------------------------------------------
-- Cópias: cada pasta de projeto encontrada num disco
-- ---------------------------------------------------------------------
create table public.copias (
  id                uuid primary key default gen_random_uuid(),
  projeto_id        uuid not null references public.projetos (id) on delete cascade,
  disco_id          uuid not null references public.discos (id) on delete cascade,
  caminho_relativo  text not null,
  papel             public.papel_copia not null,
  estado            public.estado_copia not null default 'bruto',
  parcial           boolean not null default false,
  tamanho_bytes     bigint,
  qtd_arquivos      int,
  presente          boolean not null default true,
  visto_em          timestamptz not null default now(),
  verificado_em     timestamptz,
  verificado_por    uuid references public.profiles (id) on delete set null,
  criado_em         timestamptz not null default now(),
  unique (disco_id, caminho_relativo)
);
create index on public.copias (projeto_id);

-- ---------------------------------------------------------------------
-- Etapas automáticas
--   Backup do bruto: cópia num SSD e num HD com o mesmo tamanho e
--                    a mesma quantidade de arquivos.
--   Arquivamento:    cópia de arquivo marcada como completa e, se ainda
--                    existir cópia de trabalho, igual a ela.
-- Só marca como feito; nunca desmarca sozinho.
-- ---------------------------------------------------------------------
create or replace function public.avaliar_automaticas(p uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  bruto_ok boolean;
  arquivo_ok boolean;
begin
  select exists (
    select 1
    from public.copias a
    join public.discos da on da.id = a.disco_id
    join public.copias b on b.projeto_id = a.projeto_id
    join public.discos db on db.id = b.disco_id
    where a.projeto_id = p
      and a.presente and b.presente and not a.parcial and not b.parcial
      and da.tipo = 'SSD' and db.tipo = 'HD'
      and a.tamanho_bytes is not null and a.qtd_arquivos > 0
      and a.tamanho_bytes = b.tamanho_bytes and a.qtd_arquivos = b.qtd_arquivos
  ) into bruto_ok;

  select exists (
    select 1 from public.copias a
    where a.projeto_id = p and a.presente and not a.parcial
      and a.papel = 'arquivo' and a.estado = 'completo' and a.tamanho_bytes is not null
      and not exists (
        select 1 from public.copias t
        where t.projeto_id = p and t.presente and not t.parcial and t.papel = 'trabalho'
          and (t.tamanho_bytes is distinct from a.tamanho_bytes or t.qtd_arquivos is distinct from a.qtd_arquivos)
      )
  ) into arquivo_ok;

  if bruto_ok then
    update public.etapas set status = 'feito'
    where projeto_id = p and automatica = 'backup_bruto' and status <> 'feito';
  end if;
  if arquivo_ok then
    update public.etapas set status = 'feito'
    where projeto_id = p and automatica = 'arquivamento' and status <> 'feito';
  end if;
end;
$$;
revoke execute on function public.avaliar_automaticas from public, anon, authenticated;

create or replace function public.trg_copias()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  nome_disco text;
begin
  select nome into nome_disco from public.discos where id = new.disco_id;
  if tg_op = 'INSERT' then
    perform public.registrar_evento(new.projeto_id, 'vinculou a pasta no disco ' || nome_disco);
  elsif new.presente is distinct from old.presente then
    perform public.registrar_evento(new.projeto_id,
      case when new.presente then 'reencontrou o projeto no disco ' || nome_disco
           else 'não encontrou mais o projeto no disco ' || nome_disco end);
  elsif new.estado is distinct from old.estado then
    perform public.registrar_evento(new.projeto_id,
      'marcou a cópia do disco ' || nome_disco || ' como ' ||
      case when new.estado = 'completo' then 'completa' else 'só bruto' end);
  end if;
  perform public.avaliar_automaticas(new.projeto_id);
  return new;
end;
$$;
create trigger director_copias after insert or update on public.copias
  for each row execute function public.trg_copias();

-- ---------------------------------------------------------------------
-- Admin: senha temporária e juntar clientes
-- ---------------------------------------------------------------------
create or replace function public.definir_senha_temporaria(pessoa uuid, senha text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só admin pode definir senhas.'; end if;
  if length(senha) < 8 then raise exception 'A senha precisa ter pelo menos 8 caracteres.'; end if;
  update auth.users
     set encrypted_password = extensions.crypt(senha, extensions.gen_salt('bf')),
         updated_at = now()
   where id = pessoa;
end;
$$;

create or replace function public.juntar_clientes(manter uuid, remover uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_admin() then raise exception 'Só admin pode juntar clientes.'; end if;
  if manter = remover then return; end if;
  update public.projetos set cliente_id = manter where cliente_id = remover;
  delete from public.clientes where id = remover;
end;
$$;
revoke execute on function public.definir_senha_temporaria, public.juntar_clientes from anon;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
alter table public.discos enable row level security;
alter table public.copias enable row level security;
revoke all on public.discos, public.copias from anon;

create policy "ativos veem discos" on public.discos for select to authenticated using (public.eh_ativo());
create policy "ativos registram discos" on public.discos for insert to authenticated with check (public.eh_ativo());
create policy "ativos editam discos" on public.discos for update to authenticated using (public.eh_ativo());
create policy "admin exclui discos" on public.discos for delete to authenticated using (public.eh_admin());

create policy "ativos copias" on public.copias for all to authenticated
  using (public.eh_ativo()) with check (public.eh_ativo());

alter publication supabase_realtime add table public.discos, public.copias;
