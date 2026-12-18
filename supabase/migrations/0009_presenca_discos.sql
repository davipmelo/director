-- =====================================================================
-- 0009: discos conectados ao vivo (Director 0.4.1)
-- Rode no SQL Editor do Supabase depois da 0008. Pode rodar mais de uma vez.
--
-- Cada Director aberto avisa aos outros, por um canal ao vivo, quais discos
-- estão plugados naquele Mac ("conectado agora com Fulano"). Nada é gravado
-- em tabela: o aviso some sozinho quando o disco sai ou o app fecha.
--
-- O canal é privado: estas regras deixam só a equipe ativa (com a verificação
-- em duas etapas feita, quando ativada) ver e enviar esse aviso, e só nesse
-- canal. Os outros canais ao vivo do app continuam como estão.
-- =====================================================================

drop policy if exists "Equipe vê discos conectados" on realtime.messages;
create policy "Equipe vê discos conectados" on realtime.messages
  for select to authenticated
  using (
    realtime.topic() = 'discos-conectados'
    and realtime.messages.extension = 'presence'
    and public.eh_ativo()
  );

drop policy if exists "Equipe avisa discos conectados" on realtime.messages;
create policy "Equipe avisa discos conectados" on realtime.messages
  for insert to authenticated
  with check (
    realtime.topic() = 'discos-conectados'
    and realtime.messages.extension = 'presence'
    and public.eh_ativo()
  );
