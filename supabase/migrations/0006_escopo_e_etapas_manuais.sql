-- 0006: escopo do projeto e etapas sempre manuais.
-- Rode no SQL Editor do Supabase depois da 0005. Pode rodar mais de uma vez sem problema.

-- Escopo: texto livre com o que o cliente passou (briefing do comercial).
alter table public.projetos add column if not exists escopo text not null default '';

-- Etapas automáticas deixam de existir: o Director não marca mais nenhuma etapa sozinho.
-- A função continua existindo (o gatilho das cópias chama ela), mas não faz mais nada.
create or replace function public.avaliar_automaticas(p uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  return;
end;
$$;
revoke execute on function public.avaliar_automaticas from public, anon, authenticated;

-- Tira a marca "automática" das etapas que já existem e dos modelos.
update public.etapas set automatica = null where automatica is not null;
update public.modelos
   set etapas = (select coalesce(jsonb_agg(e - 'automatica'), '[]'::jsonb) from jsonb_array_elements(etapas) e)
 where etapas::text like '%automatica%';
