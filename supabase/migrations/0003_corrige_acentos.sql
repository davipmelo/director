-- =====================================================================
-- Director · Correção: acentos corrompidos ao copiar os arquivos 0001 e 0002.
-- Recria os textos com acento. Pode rodar mais de uma vez sem problema.
-- =====================================================================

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

delete from public.modelos;
insert into public.modelos (nome, etapas) values
('Vídeo', '[{"nome":"Pré-produção"},{"nome":"Captação"},{"nome":"Backup do bruto","automatica":"backup_bruto"},{"nome":"Organização + Sync"},{"nome":"Decupagem"},{"nome":"Edição"},{"nome":"Color / Finalização"},{"nome":"Arquivamento","automatica":"arquivamento"}]'),
('Foto', '[{"nome":"Pré-produção"},{"nome":"Captação"},{"nome":"Backup do bruto","automatica":"backup_bruto"},{"nome":"Seleção"},{"nome":"Tratamento"},{"nome":"Arquivamento","automatica":"arquivamento"}]'),
('Vídeo + Foto', '[{"nome":"Pré-produção"},{"nome":"Captação"},{"nome":"Backup do bruto","automatica":"backup_bruto"},{"nome":"Organização + Sync"},{"nome":"Decupagem"},{"nome":"Edição"},{"nome":"Color / Finalização"},{"nome":"Seleção de fotos"},{"nome":"Tratamento de fotos"},{"nome":"Arquivamento","automatica":"arquivamento"}]'),
('Live', '[{"nome":"Pré-produção"},{"nome":"Teste técnico"},{"nome":"Transmissão"},{"nome":"Backup da gravação","automatica":"backup_bruto"},{"nome":"Cortes"},{"nome":"Arquivamento","automatica":"arquivamento"}]');
