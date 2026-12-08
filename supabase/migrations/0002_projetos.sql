-- =====================================================================
-- Director · Fase 2: projetos, etapas, entregas, referências e mural
-- Rodar uma vez no Supabase: SQL Editor → New query → colar tudo → Run.
-- (Depende do 0001_equipe.sql, que já foi rodado.)
-- =====================================================================

create type public.tipo_trabalho as enum ('foto', 'video', 'live', 'outro');
create type public.status_projeto as enum ('planejamento', 'producao', 'pos', 'entregue', 'arquivado', 'cancelado');
create type public.status_etapa as enum ('a_fazer', 'fazendo', 'feito');
create type public.status_entrega as enum ('em_edicao', 'revisao_interna', 'com_cliente', 'alteracao', 'aprovada');

-- ---------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------
create table public.clientes (
  id          uuid primary key default gen_random_uuid(),
  nome        text not null,
  criado_por  uuid references public.profiles (id) on delete set null default auth.uid(),
  criado_em   timestamptz not null default now()
);
create unique index clientes_nome_unico on public.clientes (lower(nome));

create table public.projetos (
  id               uuid primary key default gen_random_uuid(),
  cliente_id       uuid not null references public.clientes (id) on delete restrict,
  nome             text not null check (length(trim(nome)) > 0),
  tipos            public.tipo_trabalho[] not null default '{}',
  gravacao_inicio  date,
  gravacao_fim     date,
  status           public.status_projeto not null default 'planejamento',
  gestor_id        uuid references public.profiles (id) on delete set null,
  criativo_id      uuid references public.profiles (id) on delete set null,
  acervo           boolean not null default false,
  criado_por       uuid references public.profiles (id) on delete set null default auth.uid(),
  criado_em        timestamptz not null default now(),
  atualizado_em    timestamptz not null default now(),
  check (gravacao_fim is null or gravacao_inicio is null or gravacao_fim >= gravacao_inicio)
);

create table public.etapas (
  id              uuid primary key default gen_random_uuid(),
  projeto_id      uuid not null references public.projetos (id) on delete cascade,
  nome            text not null,
  status          public.status_etapa not null default 'a_fazer',
  responsavel_id  uuid references public.profiles (id) on delete set null,
  automatica      text check (automatica in ('backup_bruto', 'arquivamento')),
  concluida_em    timestamptz,
  ordem           int not null default 0
);
create index on public.etapas (projeto_id);
create index on public.etapas (responsavel_id);

create table public.entregas (
  id                 uuid primary key default gen_random_uuid(),
  projeto_id         uuid not null references public.projetos (id) on delete cascade,
  nome               text not null,
  formato            text not null default '',
  responsavel_id     uuid references public.profiles (id) on delete set null,
  prazo              date,
  status             public.status_entrega not null default 'em_edicao',
  rodadas_alteracao  int not null default 0,
  ordem              int not null default 0
);
create index on public.entregas (projeto_id);
create index on public.entregas (responsavel_id);

create table public.modelos (
  id      uuid primary key default gen_random_uuid(),
  nome    text not null unique,
  etapas  jsonb not null default '[]'  -- lista de { "nome": "...", "automatica": null|"backup_bruto"|"arquivamento" }
);

create table public.referencias (
  id              uuid primary key default gen_random_uuid(),
  projeto_id      uuid not null references public.projetos (id) on delete cascade,
  titulo          text not null default '',
  url             text not null check (url ~* '^https?://'),
  adicionado_por  uuid references public.profiles (id) on delete set null default auth.uid(),
  criado_em       timestamptz not null default now()
);
create index on public.referencias (projeto_id);

create table public.atividades (
  id          uuid primary key default gen_random_uuid(),
  projeto_id  uuid not null references public.projetos (id) on delete cascade,
  autor_id    uuid references public.profiles (id) on delete set null default auth.uid(),
  tipo        text not null check (tipo in ('comentario', 'evento')),
  texto       text not null,
  dados       jsonb not null default '{}',
  criado_em   timestamptz not null default now()
);
create index on public.atividades (projeto_id, criado_em desc);

-- ---------------------------------------------------------------------
-- Modelos iniciais (dá para mudar depois)
-- ---------------------------------------------------------------------
insert into public.modelos (nome, etapas) values
('Vídeo', '[{"nome":"Pré-produção"},{"nome":"Captação"},{"nome":"Backup do bruto","automatica":"backup_bruto"},{"nome":"Organização + Sync"},{"nome":"Decupagem"},{"nome":"Edição"},{"nome":"Color / Finalização"},{"nome":"Arquivamento","automatica":"arquivamento"}]'),
('Foto', '[{"nome":"Pré-produção"},{"nome":"Captação"},{"nome":"Backup do bruto","automatica":"backup_bruto"},{"nome":"Seleção"},{"nome":"Tratamento"},{"nome":"Arquivamento","automatica":"arquivamento"}]'),
('Vídeo + Foto', '[{"nome":"Pré-produção"},{"nome":"Captação"},{"nome":"Backup do bruto","automatica":"backup_bruto"},{"nome":"Organização + Sync"},{"nome":"Decupagem"},{"nome":"Edição"},{"nome":"Color / Finalização"},{"nome":"Seleção de fotos"},{"nome":"Tratamento de fotos"},{"nome":"Arquivamento","automatica":"arquivamento"}]'),
('Live', '[{"nome":"Pré-produção"},{"nome":"Teste técnico"},{"nome":"Transmissão"},{"nome":"Backup da gravação","automatica":"backup_bruto"},{"nome":"Cortes"},{"nome":"Arquivamento","automatica":"arquivamento"}]');

-- ---------------------------------------------------------------------
-- Automações: data de atualização, rodadas de alteração e mural
-- ---------------------------------------------------------------------
create or replace function public.registrar_evento(p_projeto uuid, p_texto text, p_dados jsonb default '{}')
returns void language sql security definer set search_path = '' as $$
  insert into public.atividades (projeto_id, autor_id, tipo, texto, dados)
  values (p_projeto, auth.uid(), 'evento', p_texto, p_dados);
$$;
revoke execute on function public.registrar_evento from public, anon, authenticated;

create or replace function public.rotulo_status(tabela text, valor text)
returns text language sql immutable set search_path = '' as $$
  select case tabela
    when 'projeto' then case valor
      when 'planejamento' then 'Planejamento' when 'producao' then 'Em produção' when 'pos' then 'Em pós'
      when 'entregue' then 'Entregue' when 'arquivado' then 'Arquivado' when 'cancelado' then 'Cancelado' end
    when 'entrega' then case valor
      when 'em_edicao' then 'Em edição' when 'revisao_interna' then 'Revisão interna' when 'com_cliente' then 'Com o cliente'
      when 'alteracao' then 'Alteração' when 'aprovada' then 'Aprovada' end
  end;
$$;

create or replace function public.trg_projetos()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.registrar_evento(new.id, 'criou o projeto');
    return new;
  end if;
  new.atualizado_em := now();
  if new.status is distinct from old.status then
    perform public.registrar_evento(new.id,
      'mudou o status para ' || public.rotulo_status('projeto', new.status::text),
      jsonb_build_object('de', old.status, 'para', new.status));
  end if;
  return new;
end;
$$;
create trigger director_projetos_antes before update on public.projetos
  for each row execute function public.trg_projetos();
create trigger director_projetos_depois after insert on public.projetos
  for each row execute function public.trg_projetos();

create or replace function public.trg_etapas()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'feito' and old.status is distinct from 'feito' then
    new.concluida_em := now();
    perform public.registrar_evento(new.projeto_id, 'concluiu a etapa "' || new.nome || '"');
  elsif new.status <> 'feito' then
    new.concluida_em := null;
  end if;
  if new.responsavel_id is distinct from old.responsavel_id and new.responsavel_id = auth.uid() then
    perform public.registrar_evento(new.projeto_id, 'pegou a etapa "' || new.nome || '"');
  end if;
  return new;
end;
$$;
create trigger director_etapas before update on public.etapas
  for each row execute function public.trg_etapas();

create or replace function public.trg_entregas()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'alteracao' then
      new.rodadas_alteracao := old.rodadas_alteracao + 1;
    end if;
    perform public.registrar_evento(new.projeto_id,
      'moveu a entrega "' || new.nome || '" para ' || public.rotulo_status('entrega', new.status::text),
      jsonb_build_object('de', old.status, 'para', new.status));
  end if;
  if new.responsavel_id is distinct from old.responsavel_id and new.responsavel_id = auth.uid() then
    perform public.registrar_evento(new.projeto_id, 'pegou a entrega "' || new.nome || '"');
  end if;
  return new;
end;
$$;
create trigger director_entregas before update on public.entregas
  for each row execute function public.trg_entregas();

-- Ninguém muda a contagem de rodadas na mão.
revoke update on public.entregas from authenticated;
grant update (nome, formato, responsavel_id, prazo, status, ordem) on public.entregas to authenticated;

-- ---------------------------------------------------------------------
-- Permissões (RLS)
--   · qualquer pessoa ativa vê, cria e edita
--   · excluir projeto ou cliente: só admin
--   · comentário: cada um apaga o seu (admin apaga qualquer um)
-- ---------------------------------------------------------------------
alter table public.clientes    enable row level security;
alter table public.projetos    enable row level security;
alter table public.etapas      enable row level security;
alter table public.entregas    enable row level security;
alter table public.modelos     enable row level security;
alter table public.referencias enable row level security;
alter table public.atividades  enable row level security;

revoke all on public.clientes, public.projetos, public.etapas, public.entregas,
              public.modelos, public.referencias, public.atividades from anon;

-- clientes
create policy "ativos veem clientes" on public.clientes for select to authenticated using (public.eh_ativo());
create policy "ativos criam clientes" on public.clientes for insert to authenticated with check (public.eh_ativo());
create policy "ativos editam clientes" on public.clientes for update to authenticated using (public.eh_ativo());
create policy "admin exclui clientes" on public.clientes for delete to authenticated using (public.eh_admin());

-- projetos
create policy "ativos veem projetos" on public.projetos for select to authenticated using (public.eh_ativo());
create policy "ativos criam projetos" on public.projetos for insert to authenticated with check (public.eh_ativo());
create policy "ativos editam projetos" on public.projetos for update to authenticated using (public.eh_ativo());
create policy "admin exclui projetos" on public.projetos for delete to authenticated using (public.eh_admin());

-- etapas, entregas e referências: fazem parte do projeto, quem edita o projeto edita elas
create policy "ativos etapas" on public.etapas for all to authenticated
  using (public.eh_ativo()) with check (public.eh_ativo());
create policy "ativos entregas" on public.entregas for all to authenticated
  using (public.eh_ativo()) with check (public.eh_ativo());
create policy "ativos referencias" on public.referencias for all to authenticated
  using (public.eh_ativo()) with check (public.eh_ativo());

-- modelos: todos veem; admin edita
create policy "ativos veem modelos" on public.modelos for select to authenticated using (public.eh_ativo());
create policy "admin edita modelos" on public.modelos for all to authenticated
  using (public.eh_admin()) with check (public.eh_admin());

-- mural
create policy "ativos veem mural" on public.atividades for select to authenticated using (public.eh_ativo());
create policy "ativos comentam" on public.atividades for insert to authenticated
  with check (public.eh_ativo() and tipo = 'comentario' and autor_id = auth.uid());
create policy "apagar comentario" on public.atividades for delete to authenticated
  using (tipo = 'comentario' and (autor_id = auth.uid() or public.eh_admin()));
revoke update on public.atividades from authenticated;

-- ---------------------------------------------------------------------
-- Tempo real: o app é avisado quando algo muda nessas tabelas
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table
  public.clientes, public.projetos, public.etapas, public.entregas,
  public.referencias, public.atividades, public.profiles;
