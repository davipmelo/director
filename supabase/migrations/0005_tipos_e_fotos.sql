-- Director — 0005: tipos de trabalho editáveis e foto de perfil.
-- Rodar uma vez no SQL Editor do Supabase.

-- ---------------------------------------------------------------------
-- Tipos de trabalho (antes: lista fixa foto/video/live/outro)
-- ---------------------------------------------------------------------
create table public.tipos (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null check (length(trim(nome)) > 0),
  ordem      int not null default 0,
  criado_em  timestamptz not null default now()
);
create unique index tipos_nome_unico on public.tipos (lower(nome));

insert into public.tipos (nome, ordem) values
  ('Vídeo', 1), ('Foto', 2), ('Live', 3), ('Outro', 4);

-- Converte a coluna projetos.tipos de enum[] para uma lista de ids de tipos.
create function public.converter_tipos_antigos(antigos public.tipo_trabalho[])
returns uuid[] language sql stable set search_path = '' as $$
  select coalesce(array_agg(t.id order by t.ordem), '{}')
    from public.tipos t
   where (t.nome = 'Vídeo' and 'video' = any(antigos))
      or (t.nome = 'Foto' and 'foto' = any(antigos))
      or (t.nome = 'Live' and 'live' = any(antigos))
      or (t.nome = 'Outro' and 'outro' = any(antigos));
$$;

alter table public.projetos add column tipos_novos uuid[] not null default '{}';
update public.projetos set tipos_novos = public.converter_tipos_antigos(tipos);
alter table public.projetos drop column tipos;
alter table public.projetos rename column tipos_novos to tipos;
drop function public.converter_tipos_antigos;
drop type public.tipo_trabalho;

alter table public.tipos enable row level security;
revoke all on public.tipos from anon;
create policy "ativos veem tipos" on public.tipos for select to authenticated using (public.eh_ativo());
create policy "ativos criam tipos" on public.tipos for insert to authenticated with check (public.eh_ativo());
create policy "ativos editam tipos" on public.tipos for update to authenticated using (public.eh_ativo());
create policy "admin exclui tipos" on public.tipos for delete to authenticated using (public.eh_admin());

alter publication supabase_realtime add table public.tipos;

-- ---------------------------------------------------------------------
-- Foto de perfil (imagem pequena, já reduzida pelo app, guardada como texto)
-- ---------------------------------------------------------------------
alter table public.profiles add column foto text;

create or replace function public.definir_minha_foto(nova_foto text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.eh_ativo() then raise exception 'Conta desativada.'; end if;
  if nova_foto is not null and (nova_foto not like 'data:image/%' or length(nova_foto) > 300000) then
    raise exception 'Foto inválida ou grande demais.';
  end if;
  update public.profiles set foto = nova_foto where id = auth.uid();
end;
$$;
revoke execute on function public.definir_minha_foto from anon;
