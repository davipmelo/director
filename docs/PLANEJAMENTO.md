# Director — Planejamento

> Documento vivo. Resume as conversas de definição do projeto (dezembro/2026) e as decisões tomadas até aqui.
> Nada foi programado ainda. Próximo passo: fechar as pendências da seção 12 e começar a fase 0 (seção 13).

---

## 1. O problema

A produtora (cerca de 10 pessoas) usa o **Monday** para gerenciar:

- o andamento dos projetos;
- arquivos de referência de cada projeto;
- comentários e avaliações;
- **backups**: em quais HDs/SSDs está cada projeto e quanto espaço livre cada disco tem.

O sistema funciona mal: a equipe não consegue mantê-lo atualizado e coerente, e a interface é contraintuitiva e ruim para esse uso.

**Director** é um software próprio para resolver isso, com uma interface simples e com o máximo possível de atualização automática, para não depender de as pessoas lembrarem de digitar.

## 2. Princípios

1. **Escopo estreito e profundo.** É melhor fazer pouca coisa muito bem feita do que muita coisa rasa. Toda ideia nova entra primeiro na lista "depois" (seção 11).
2. **O Director é um gerenciador.** Ele **lê** o que existe nos discos e **não cria nem reorganiza pastas**. A única escrita em disco é um arquivinho de identificação (seção 7.3), sempre por ação explícita do usuário.
3. **Automático sempre que possível.** Se o app consegue descobrir uma informação sozinho (espaço livre, onde está cada projeto), ninguém precisa digitá-la.
4. **Manutenção simples.** O mantenedor não é programador, então a tecnologia deve ser popular e "chata", com poucas peças.

## 3. Requisitos

| # | Requisito | Situação |
|---|---|---|
| R1 | Rodar em **Mac e Windows** (equipe meio a meio, talvez maioria Mac) | Obrigatório |
| R2 | **Multiusuário em tempo real**, sem conflito com acessos simultâneos | Obrigatório |
| R3 | **Usuário individual por pessoa**, para saber quem fez o quê | Obrigatório |
| R4 | **Privacidade:** dados sigilosos, só a equipe acessa | Obrigatório |
| R5 | **Atualização automática** do app nos computadores da equipe | Obrigatório desde a v1 |
| R6 | Funciona só online (sem modo offline) | Aceito |
| R7 | Acesso remoto **só para visualizar** (celular ou outro computador, ex.: numa gravação externa) | Futuro; a arquitetura já deve prever |
| R8 | Começar no **plano gratuito** do Supabase. Se o dono da produtora aprovar, assina um pago depois | Restrição de custo |

Aviso de "desenvolvedor não identificado" na instalação (app sem assinatura): **aceito** por enquanto. Assinatura Apple (US$ 99/ano) fica para depois.

## 4. Decisões de arquitetura

### 4.1 Por que não usar uma biblioteca/arquivo no Google Drive

Essa foi a primeira ideia, mas foi **descartada**:
- o Drive sincroniza arquivos inteiros com atraso, e edições simultâneas geram conflitos ("arquivo (1)") ou corrompem o banco, o que fere o R2;
- o Drive não registra quem mudou o quê dentro do arquivo, o que fere o R3;
- as permissões são só "tem acesso à pasta ou não".

O Drive continua no fluxo como **lugar dos arquivos de referência** (via link), não como banco de dados.

### 4.2 Stack escolhida

| Camada | Escolha | Motivo |
|---|---|---|
| App desktop | **Electron** | Mac e Windows com um código só, muito popular e bem documentado. Escolhido no lugar do Tauri para não exigir Rust. |
| Interface | **React + TypeScript** (bundler: electron-vite / Vite) | Padrão de mercado |
| Estilo | Tailwind CSS + shadcn/ui (sugestão) | Visual limpo sem desenhar tudo do zero |
| Banco, tempo real, login | **Supabase** (Postgres + Realtime + Auth) | Tempo real nativo, login individual, permissões no próprio banco (RLS), plano gratuito |
| Instaladores e auto-update | **electron-builder + electron-updater**, publicando em **GitHub Releases** | Atualização automática (R5) |
| Build | **GitHub Actions** com matriz macOS + Windows | Gratuito para repositório público, inclusive máquinas Mac. Não precisa de um Mac para gerar a versão Mac. |

### 4.3 Estrutura de código pensando no R7 (visualização remota)

```
/packages/core      → tipos, acesso ao Supabase, regras de negócio, componentes de tela (compartilhado)
/apps/desktop       → Electron: casca + tudo que mexe em disco (detectar discos, ler pastas)
/apps/web           → (futuro) versão web/celular só leitura, reaproveitando o core
```

- **Tudo que toca o sistema de arquivos fica só no `apps/desktop`** (processo principal do Electron, exposto via IPC/preload). O core não sabe que discos existem.
- **As permissões vivem no Supabase (RLS)**, não no app. Uma versão web só leitura no futuro é segura por construção: o banco recusa escrita de quem não pode escrever.

### 4.4 Plano gratuito do Supabase: cuidados

- Limites: **500 MB de banco** e **1 GB de storage**. Texto e status cabem por anos. **Não vamos hospedar arquivos no app** (seção 6.4), então o storage praticamente não é usado.
- Projeto gratuito **pausa após 7 dias sem uso**. Com uso diário não acontece, mas atenção em férias coletivas.
- O plano gratuito **não oferece backup restaurável do banco**. Precisamos de **exportação automática própria** (ex.: GitHub Action agendada que faz dump do banco e guarda em local privado, com as credenciais em *secrets* do GitHub).

### 4.5 Segurança com repositório público

- O repositório é **público**: **nenhum dado da produtora entra no repo** (clientes, planilhas, prints reais).
- A chave `anon` do Supabase pode ficar no app (é pública por design, e a proteção é o RLS). A chave `service_role` **nunca** vai para o app nem para o repo.
- `.env` fora do git. Segredos de CI ficam só em GitHub Secrets.

## 5. Usuários e permissões

- **Login:** e-mail e senha **ou** "Entrar com Google" (a equipe não tem Google Workspace, mas a maioria tem um Gmail de trabalho; funciona com Gmail comum).
- **Cadastro só por convite:** um admin convida o e-mail, e ninguém consegue se cadastrar sozinho. Isso é essencial, senão qualquer conta Google entraria.
- **Papéis:**
  - `admin`: o mantenedor e o dono da produtora;
  - `membro`: o resto da equipe.
- **Proposta (a confirmar):** só admin convida e desativa pessoas e **apaga** projetos ou discos. Membro cria e edita projetos, comenta, registra discos e vincula pastas.
- Toda ação relevante registra **quem** e **quando**.
- Observação técnica: o login com Google dentro do Electron precisa de fluxo OAuth com navegador externo e retorno via *deep link* ou loopback. Prever isso na fase de login.

## 6. Projetos

### 6.1 Campos (preliminar)

O mantenedor vai mandar a lista completa de campos do Monday (pendência P1). Por enquanto:

- cliente
- nome do projeto
- tipos de trabalho: foto, vídeo, live, outro (**mais de um** pode ser marcado)
- data de gravação (primeiro dia, que também é a data usada na pasta)
- prazo de entrega
- responsáveis
- status geral

### 6.2 Fluxo flexível

Cada projeto tem um fluxo diferente: alguns são só foto, outros vídeo + foto, outros live. Alguns chegam com briefing pronto, outros sem briefing nenhum. Por isso **não existe pipeline fixo**:

- O projeto tem **frentes** (Vídeo, Foto, Live…), cada uma com seu **status** e **responsável**.
- Cada frente tem uma **checklist editável** de etapas.
- **Modelos de checklist** opcionais ("Evento vídeo+foto", "Institucional"…) servem para não montar do zero, mas nunca são obrigatórios.

### 6.3 Mural de atividade

É o feed do projeto, que substitui os comentários do Monday:
- **comentários livres** da equipe ("backup terminado", "terminei a edição das fotos");
- **eventos automáticos**: mudança de status, item de checklist concluído, projeto detectado num disco, cópia verificada etc.

Hoje os comentários são sobre o projeto em geral, e isso basta para a v1.

### 6.4 Referências

- **Só links** (Drive, YouTube, Pinterest, WeTransfer…). **Nada hospedado no app.**
- As referências que hoje estão hospedadas no Monday serão movidas para o Drive e linkadas.

## 7. Discos e backups (o coração do app)

### 7.1 Situação atual

- Cerca de **10 HDs e 10 SSDs**, todos externos e soltos. Não há NAS nem servidor.
- Os discos **circulam entre todo mundo** o tempo inteiro.
- Os discos **já têm nome e etiqueta física**. O Director usa esses mesmos nomes.

### 7.2 Regra de backup da produtora

1. Ao voltar de uma gravação, o **material bruto** é copiado para **um SSD** (cópia de trabalho) **e** para **um HD** (cópia de arquivo).
2. Quem edita trabalha **sempre no SSD**.
3. Ao finalizar, o resto do material (projetos, exports…) é copiado do SSD para o HD.
4. Resultado: **2 discos com cópia completa**.
5. Quando falta espaço no SSD, o projeto é removido dele e fica **só no HD**.

### 7.3 Como o Director reconhece discos e projetos

- **Identificação do disco:** ao registrar um disco pela primeira vez, o usuário confirma o nome (o da etiqueta) e o tipo (HD/SSD). O app grava na raiz um arquivo oculto (ex.: `.director-disk.json`) com o ID do disco. Assim ele é reconhecido em qualquer computador, mesmo com outra letra de unidade no Windows. O UUID do volume serve como apoio.
- **Identificação do projeto:** o usuário **vincula** uma pasta existente a um projeto, e o app grava dentro dela um arquivo oculto (ex.: `.director.json`) com o ID do projeto. Se alguém renomear a pasta ou ela for copiada para outro disco, o projeto continua sendo reconhecido. **Essa ideia foi aprovada.**
- **Essas são as únicas escritas em disco** e sempre exigem ação explícita do usuário. O Director **não cria pastas de projeto nem subpastas** (decisão: por enquanto ele é só gerenciador). Criar pastas pode ser reavaliado no futuro.
- Detalhes técnicos: no Mac, prefixo `.` já oculta o arquivo. No Windows, é preciso marcar o atributo "oculto". Os discos podem ser exFAT, NTFS, APFS ou HFS+, e o app precisa lidar com discos só leitura (ex.: NTFS no Mac) avisando o usuário em vez de quebrar.

### 7.4 Escaneamento automático

Quando um disco é conectado (o app observa `/Volumes` no Mac e as unidades no Windows):
1. Reconhece o disco pelo arquivo de identificação. Se o disco for novo, oferece registrá-lo.
2. Atualiza **capacidade e espaço livre**.
3. Lista as pastas de projeto e reconhece as já vinculadas (pelo `.director.json`).
4. Pastas não vinculadas que parecem projeto (seguem o padrão de nome) aparecem como **sugestões de vínculo**.
5. Em segundo plano, calcula **tamanho e quantidade de arquivos** de cada pasta de projeto. Isso pode demorar em discos de vários TB, então deve ser incremental e não travar a interface.
6. Registra **quem conectou e quando** ("visto por último com Fulano, ontem 17h"), o que dá uma pista de onde o disco está.

### 7.5 Cópias de um projeto

Cada projeto mostra suas cópias:

| Disco | Papel | Estado | Conferido |
|---|---|---|---|
| SSD-04 | Trabalho | Completo (editando) | hoje |
| HD-07 | Arquivo | Só bruto ⚠ | há 3 dias |

- **Papel:** `trabalho` (normalmente SSD) ou `arquivo` (normalmente HD).
- **Estado:** `bruto` ou `completo`. Pode ser marcado pelo usuário e é **conferido** comparando tamanho e quantidade de arquivos entre as cópias. Checksum completo fica para depois.
- **Alertas:**
  - projeto com **menos de 2 cópias** ("cópia única");
  - projeto finalizado cuja cópia de arquivo ainda está só com o bruto;
  - cópias que divergem em tamanho ou quantidade de arquivos.
- **Sugestão de limpeza:** quando um SSD está lotando, o app lista projetos finalizados que têm cópia completa conferida num HD e por isso podem sair do SSD.
- **Observação de risco:** depois da limpeza do SSD, o projeto fica com **uma cópia só**. O app deve deixar isso visível (ex.: "47 projetos com cópia única"). A solução (segundo HD de arquivo, nuvem fria…) é decisão da produtora, fora do escopo do app.

### 7.6 Padrão de nome de pasta (sugerido)

Padrão que o mantenedor já usa, com o cliente incluído:

```
AAAA_MM_DD - Cliente - Nome do Projeto
ex.: 2026_12_08 - Cliente X - Evento de Fim de Ano
```

- A data é a da **gravação**. Em gravação de vários dias, usa-se a data do **primeiro dia**, e os dias ficam organizados em subpastas dentro.
- Evitar `/ \ : * ? " < > |`, que quebram no Windows ou no Mac.
- Hoje **não existe padrão** na equipe. O mantenedor vai alinhar com o pessoal. O app **não obriga** o padrão, mas o usa para sugerir vínculos (7.4).
- Subpastas internas: existe uma estrutura parecida com `01_Bruto / 02_Projeto / 03_Export / 04_Fotos`, mas cada um numera de um jeito. **O app não depende das subpastas.**

## 8. Modelo de dados (rascunho)

```
profiles        id (= auth.users), nome, email, papel [admin|membro], ativo, criado_em
clientes        id, nome
projetos        id, cliente_id, nome, data_gravacao, prazo_entrega, status,
                tipos[] (foto|video|live|outro), arquivado, criado_por, criado_em, atualizado_em
projeto_membros projeto_id, profile_id                      (responsáveis)
frentes         id, projeto_id, tipo, status, responsavel_id, ordem
checklist_itens id, frente_id, texto, feito, feito_por, feito_em, ordem
modelos         id, nome, estrutura (jsonb: frentes + itens)
referencias     id, projeto_id, titulo, url, adicionado_por, criado_em
atividades      id, projeto_id, autor_id, tipo [comentario|evento], texto, dados (jsonb), criado_em
discos          id, nome (etiqueta), tipo [HD|SSD], capacidade_bytes, livre_bytes,
                volume_uuid, ultimo_scan_em, ultimo_scan_por, observacoes, ativo
copias          id, projeto_id, disco_id, caminho_relativo, papel [trabalho|arquivo],
                estado [bruto|completo], tamanho_bytes, qtd_arquivos,
                presente (bool), verificado_em, verificado_por
```

- Tempo real via Supabase Realtime nas tabelas principais.
- RLS: só usuários `ativo = true` leem e escrevem. Deleção só para `admin`.

## 9. UX: referências e direção

- **Linear:** referência principal de UX (rápido, limpo, atalhos de teclado, busca instantânea). É o oposto do Monday.
- **Frame.io:** comentários por tempo no vídeo (futuro).
- **Ftrack Studio, ShotGrid/Autodesk Flow:** gestão de produção audiovisual. São pesados, mas bons para modelo de dados.
- **NeoFinder, Kyno:** catálogo de discos e mídia offline, referência para a parte de backups.

Telas imaginadas para a v1:
1. **Projetos:** lista/tabela com filtros (cliente, tipo, status, responsável) e busca.
2. **Projeto:** cabeçalho com campos, frentes com checklist, referências, cópias/discos e mural de atividade.
3. **Discos:** lista dos 20 discos com espaço livre (barra), último uso, projetos contidos e alertas.
4. **Alertas/Backups:** projetos com cópia única, cópias divergentes, sugestões de limpeza.
5. **Busca global:** "onde está o projeto X?" (atalho de teclado).
6. **Equipe (admin):** convites, papéis, desativar usuário.

## 10. Escopo da v1

**Entra:**
- login (e-mail/senha + Google), convite, papéis admin/membro;
- projetos com frentes, checklist, modelos, referências por link e mural;
- discos: registro, detecção automática, espaço livre, vínculo de pastas, cópias, conferência por tamanho/quantidade, alertas;
- busca global;
- tempo real;
- auto-update e instaladores Mac/Windows via GitHub Actions;
- exportação automática de backup do banco.

## 11. Fica para depois

- Versão web/celular **só visualização** (R7). A arquitetura já está preparada.
- Acesso de **clientes** para aprovar vídeos.
- Comentários por **tempo no vídeo** ou por foto.
- O Director **criar pastas** de projeto e subpastas.
- Checksum completo das cópias.
- Assinatura de código Apple/Windows.
- Financeiro, integração com Monday (decisão: **não migrar nada**, começar do zero).

## 12. Pendências (perguntas em aberto)

- **P1.** Lista completa dos campos usados hoje no Monday (o mantenedor vai enviar).
- **P2.** Confirmar o que só admin pode fazer (proposta na seção 5).
- **P3.** Nos discos, as pastas de projeto ficam **na raiz** ou dentro de alguma pasta (ex.: `PROJETOS/2026/...`)? Isso define até que profundidade o scan procura.
- **P4.** Quais status um projeto/frente pode ter? (ex.: A fazer, Em andamento, Em revisão, Entregue, Arquivado)
- **P5.** Um projeto pode ter mais de uma cópia de trabalho ou de arquivo (ex.: bruto dividido em dois HDs)?
- **P6.** Alinhar com a equipe o padrão de nome de pasta (seção 7.6).

## 13. Roteiro sugerido

- **Fase 0 (fundação):** monorepo, app Electron "olá mundo" rodando em Mac e Windows, GitHub Actions gerando instaladores e **auto-update funcionando**. Começar pela parte mais chata garante que toda versão seguinte já chega sozinha nos computadores.
- **Fase 1 (login e equipe):** projeto Supabase, auth, convite, papéis, RLS.
- **Fase 2 (projetos):** CRUD de projetos, clientes, frentes, checklist, referências, mural, tempo real.
- **Fase 3 (discos):** detecção, registro, scan, vínculo, cópias, alertas.
- **Fase 4 (polimento):** busca global, atalhos, backup do banco, testes com a equipe.

## 14. Notas para quem for programar (Claude ou pessoa)

- O mantenedor **não programa**. Explique decisões em português simples, trabalhe em passos pequenos e testáveis e diga sempre **como testar** cada coisa (o que clicar, o que deve aparecer).
- Prefira soluções simples e populares. Não adicione dependências sem necessidade.
- Antes de qualquer funcionalidade nova, confira se ela está no escopo da v1 (seção 10). Se não estiver, pergunte.
- Nunca commitar segredos nem dados reais da produtora: o repositório é público.
