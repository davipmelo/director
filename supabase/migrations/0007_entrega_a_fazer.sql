-- 0007: status "A fazer" nas entregas (antes de "Em edição").
-- Rode no SQL Editor do Supabase depois da 0006. Pode rodar mais de uma vez sem problema.

alter type public.status_entrega add value if not exists 'a_fazer' before 'em_edicao';

-- Nome do status no mural ("moveu a entrega … para A fazer").
create or replace function public.rotulo_status(tabela text, valor text)
returns text language sql immutable set search_path = '' as $$
  select case tabela
    when 'projeto' then case valor
      when 'planejamento' then 'Planejamento' when 'producao' then 'Em produção' when 'pos' then 'Em pós'
      when 'entregue' then 'Entregue' when 'arquivado' then 'Arquivado' when 'cancelado' then 'Cancelado' end
    when 'entrega' then case valor
      when 'a_fazer' then 'A fazer'
      when 'em_edicao' then 'Em edição' when 'revisao_interna' then 'Revisão interna' when 'com_cliente' then 'Com o cliente'
      when 'alteracao' then 'Alteração' when 'aprovada' then 'Aprovada' end
  end;
$$;
