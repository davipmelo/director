# Director — Planejamento

> Documento vivo. Resume as conversas de definição do projeto (dezembro/2026) e as decisões tomadas até aqui.
> 0.2.0 (lançada em 08/12/2026): o app passa a ser só **lista + detalhe**. Saem o quadro, a visão em lista antiga, o painel da direita e a visão geral de discos. Projetos: lista à esquerda (largura ajustável arrastando a borda; quanto mais larga, mais informação), sempre agrupada por status, com busca, filtros (só o número e a borda azul no botão) e ordenação; o projeto aberto fica sempre à direita, com o mural ao lado e o "Onde está" como cartão ao lado dos dados. Avisos de backup viram um "!" discreto com explicação ao passar o mouse. Todos os menus suspensos são do próprio app (nada do sistema). O app abre na tela Comigo. Discos: mesma ideia, com resumo (conectados, livre em SSD/HD) no topo da lista. Barra da esquerda enxuta: Comigo, Todos, Em andamento, Entregues e Discos; sem grupo Atenção; o resto é um resumo do dia (entregas, gravações, discos, backup). "Verificar atualizações" e a aparência foram para Preferências → Geral. O resumo "Olá, …" fica na tela Comigo. Animações no app todo (biblioteca Motion, presets em `movimento.tsx`): páginas viram da direita para a esquerda; respeita o "Reduzir movimento" do sistema.
> 09/12/2026 (0.3.0, segurança): revisão completa em [SEGURANCA.md](SEGURANCA.md). Convite passa a exigir um código de 8 caracteres (vale 7 dias); verificação em duas etapas obrigatória para admins e opcional para membros; app travado contra troca de página e pedidos de fora; backup diário criptografado no GitHub; proteções de `main` e das versões. Migração 0008. Login com Google, se vier, precisa de outro jeito de conferir o convite.
> 09/12/2026 (ajustes depois da 0.2.0): barra da esquerda só com **Início** (antes "Comigo"; Home em inglês), **Todos** e **Discos** (saem "Em andamento" e "Entregues"); atalhos ⌘1/⌘2/⌘3. Discos com dois modos no topo: **Unificado** (lista + disco aberto, como antes) e **Por disco** (cada SSD e cada HD com a sua lista de projetos). Na tela Início, as seções abrem e fecham clicando no título; "Sem dono" começa fechada, só com o número. Entregas: sai o campo formato (vai no próprio nome), entra o status **A fazer** (cinza, antes de "Em edição"; migração 0007) e a nova entrega já nasce com prazo, status e pessoa. "Onde está" mostra só o tamanho (sem número de itens).
> 08/12/2026: fases 0, 1 e 2 funcionando. Fase 3 (discos) pronta para avaliação: registro de HD/SSD com arquivo oculto de identificação, leitura automática ao plugar, vínculo de pastas a projetos, medição de tamanho, alertas (cópia única, sem arquivo, SSD lotando abaixo de 15%) e seção "Onde está" no projeto. Também prontos: tela Ajustes (minha conta, clientes, modelos de etapas), senha temporária definida pelo admin e passada visual. Rodada de ajustes da 0.1.0: tipos de trabalho editáveis, foto de perfil, desfazer/refazer no app todo (⌘Z / ⇧⌘Z), lista de projetos com filtros, ordenação e colunas escolhíveis, aplicar modelo de etapas a projeto existente, detecção de projeto por subpastas numeradas ("00 - …"), projetos de cada disco na tela Discos e desfazer "Não é da produtora"; prazos atrasados/da semana destacados, alerta de disco sem conectar há 6 meses, aviso de pastas novas ao plugar e @menção no mural. Novo layout da 0.1.0 (estilo Collector): barra da esquerda com contagens (Projetos, Atenção, Discos), projetos sempre no meio em quadro por status (principal) ou lista, botão Filtros (status, cliente, tipo, pessoa, prazo, disco, backup) com etiquetas, prévia do projeto no painel da direita com um clique e modo foco com duplo clique/Enter (projeto no meio, Mural ao lado, lista estreita para pular entre projetos), painel do disco, e resumo do dia quando nada está selecionado; tema escuro e claro em Preferências (⌘,). Ficam para depois: login com Google, importação em massa do acervo, convite da equipe. Banco: rodar os arquivos de `supabase/migrations/` no SQL Editor, em ordem (até 0009).

---

## 1. O problema

A produtora (cerca de 10 pessoas) usa o **Monday** para gerenciar:

- o andamento dos projetos;
- arquivos de referência de cada projeto;
- comentários e avaliações;
- **backups**: em quais HDs/SSDs está cada projeto e quanto espaço livre cada disco tem.

O sistema funciona mal: a equipe não consegue mantê-lo atualizado e coerente, e a interface é contraintuitiva e ruim para esse uso.

**Director** é um software próprio para resolver isso, com uma interface simples e com o máximo possível de atualização automática, para não depender de as pessoas lembrarem de digitar.

> **Importante:** o objetivo é **melhorar e padronizar**, não replicar o Monday. A organização atual serve só para entender o trabalho da produtora, não como modelo.

## 2. Princípios

1. **Escopo estreito e profundo.** É melhor fazer pouca coisa muito bem feita do que muita coisa rasa. Toda ideia nova entra primeiro na lista "depois" (seção 11).
2. **O Director é um gerenciador.** Ele **lê** o que existe nos discos e **não cria nem reorganiza pastas**. A única escrita em disco é um arquivinho de identificação (seção 7.3), sempre por ação explícita do usuário.
3. **Automático sempre que possível.** Se o app consegue descobrir uma informação sozinho (espaço livre, onde está cada projeto, se o backup foi feito), ninguém precisa digitá-la.
4. **Manutenção simples.** O mantenedor não é programador, então a tecnologia deve ser popular e "chata", com poucas peças.

## 3. Requisitos

| # | Requisito | Situação |
|---|---|---|
| R1 | **Mac** para a equipe toda (todos usam Mac e os discos só passam por Macs). **Windows** só para acompanhar (ex.: o mantenedor em casa), **sem a parte de discos** | Obrigatório |
| R2 | **Multiusuário em tempo real**, sem conflito com acessos simultâneos | Obrigatório |
| R3 | **Usuário individual por pessoa**, para saber quem fez o quê | Obrigatório |
| R4 | **Privacidade:** dados sigilosos, só a equipe acessa | Obrigatório |
| R5 | **Atualização** do app nos computadores da equipe: automática no Windows; no Mac, checagem ao abrir + botão (seção 3.1) | Obrigatório desde a v1 |
| R6 | Funciona só online (sem modo offline) | Aceito |
| R7 | Acesso remoto **só para visualizar** pelo celular (versão web) | Futuro; a arquitetura já deve prever |
| R8 | Começar no **plano gratuito** do Supabase. Se o dono da produtora aprovar, assina um pago depois | Restrição de custo |

### 3.1 Assinatura do app no Mac (ressalva importante)

No Mac, a atualização automática do Electron (electron-updater/Squirrel.Mac) **exige app assinado** com conta Apple Developer (**US$ 99/ano**). Sem assinatura:
- a atualização automática não funciona de forma confiável (fere o R5);
- nos Macs com Apple Silicon o app baixado pode aparecer como "danificado" e exigir um comando no Terminal para abrir.

**Decidido: por enquanto, sem conta Apple.** No Mac a atualização é semi-manual:
- **toda vez que o app abre**, ele confere no GitHub Releases se existe versão nova;
- há um botão **"Verificar atualizações"** (ex.: no menu do app);
- se houver versão nova, o app mostra um aviso com as novidades e um botão **"Baixar"**, que baixa o instalador; a pessoa substitui o app na pasta Aplicativos;
- a cada versão nova o macOS pode mostrar de novo o aviso de "desenvolvedor não identificado" (abrir em Ajustes do Sistema → Privacidade e Segurança → "Abrir mesmo assim"). Testar isso na fase 0 e escrever um passo a passo curto para a equipe.

Se no futuro a conta Apple for aprovada, trocamos para atualização totalmente automática (electron-updater) sem mudar o resto do app.

No Windows, app sem assinatura atualiza normalmente (só aparece o aviso do SmartScreen na instalação). Aceito.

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
| Instaladores e atualização | **electron-builder**, publicando em **GitHub Releases**. Windows: **electron-updater** (automático). Mac: checagem própria ao abrir + botão (3.1) | R5 dentro do possível sem conta Apple |
| Build | **GitHub Actions** com matriz macOS + Windows | Gratuito para repositório público, inclusive máquinas Mac. Não precisa de um Mac para gerar a versão Mac. |

### 4.3 Estrutura de código pensando no R7 (visualização remota)

```
/packages/core      → tipos, acesso ao Supabase, regras de negócio, componentes de tela (compartilhado)
/apps/desktop       → Electron: casca + tudo que mexe em disco (detectar discos, ler pastas)
/apps/web           → (futuro) versão web/celular só leitura, reaproveitando o core
```

- **Tudo que toca o sistema de arquivos fica só no `apps/desktop`** (processo principal do Electron, exposto via IPC/preload), e **só é ativado no Mac**. No Windows o app mostra discos e cópias a partir do banco, mas não escaneia nada.
- **As permissões vivem no Supabase (RLS)**, não no app. Uma versão web só leitura no futuro é segura por construção: o banco recusa escrita de quem não pode escrever.

### 4.4 Plano gratuito do Supabase: cuidados

- Limites: **500 MB de banco** e **1 GB de storage**. Texto e status cabem por anos. **Não vamos hospedar arquivos no app** (seção 6.5), então o storage praticamente não é usado.
- Projeto gratuito **pausa após 7 dias sem uso**. Com uso diário não acontece, mas atenção em férias coletivas.
- O plano gratuito **não oferece backup restaurável do banco**. Precisamos de **exportação automática própria** (ex.: GitHub Action agendada que faz dump do banco e guarda em local privado, com as credenciais em *secrets* do GitHub).

### 4.5 Segurança com repositório público

- O repositório é **público**: **nenhum dado da produtora entra no repo** (clientes, planilhas, prints reais).
- A chave `anon` do Supabase pode ficar no app (é pública por design, e a proteção é o RLS). A chave `service_role` **nunca** vai para o app nem para o repo.
- `.env` fora do git. Segredos de CI ficam só em GitHub Secrets.

## 5. Usuários e permissões

- **Login:** e-mail e senha (com código de convite e verificação em duas etapas; ver SEGURANCA.md) **ou** "Entrar com Google" (a equipe não tem Google Workspace, mas a maioria tem um Gmail de trabalho; funciona com Gmail comum).
- **Cadastro só por convite:** um admin convida o e-mail, e ninguém consegue se cadastrar sozinho. Isso é essencial, senão qualquer conta Google entraria.
- **Papéis:**
  - `admin`: o mantenedor e o dono da produtora;
  - `membro`: o resto da equipe.
- **Decidido:** só admin **convida, remove/desativa pessoas e muda papéis**, e só admin **exclui de vez** (projeto, disco, cliente). Qualquer membro pode **arquivar**, o que não apaga nada. Todo o resto (criar e editar projetos, etapas, entregas, comentar, registrar discos, vincular pastas) qualquer membro faz.
- Toda ação relevante registra **quem** e **quando**.
- Observação técnica: o login com Google dentro do Electron precisa de fluxo OAuth com navegador externo e retorno via *deep link* ou loopback. Prever isso na fase de login.

## 6. Projetos

### 6.1 Campos

- cliente
- nome do projeto
- tipos de trabalho: foto, vídeo, live, outro (**mais de um** pode ser marcado)
- **data de gravação**: primeiro e último dia (o primeiro dia é a data usada na pasta)
- **prazo de entrega**: **calculado**, é o prazo da próxima entrega pendente (6.3). Ninguém digita duas vezes. Substitui o "cronograma" do Monday, que não funcionava.
- gestor do projeto
- responsável criativo
- status (6.4)

### 6.2 Etapas (o processo)

Checklist curta das etapas do trabalho, criada a partir de um **modelo** por tipo de job ("Vídeo evento", "Foto", "Live"…), editável em cada projeto. Modelos nunca são obrigatórios.

- Cada etapa tem **responsável**, **status** (a fazer, fazendo, feito) e **data de conclusão** (preenchida ao marcar feito).
- Exemplos de etapas: Pré-produção, Captação, Backup do bruto, Organização + Sync, Decupagem, Color/Finalização, Arquivamento.
- **Todas as etapas são manuais** (decisão de 08/12/2026: as antigas "etapas automáticas" de backup do bruto e arquivamento saíram; a situação do backup continua visível em "Onde está" e nos filtros).
- O projeto tem também um campo **Escopo**: texto livre onde o comercial cola o que o cliente passou (além das Referências, que são links).

### 6.3 Entregas (o que o cliente recebe)

Separadas das etapas. Cada peça que vai para o cliente é uma entrega:

- nome (o formato/duração vai no próprio nome, ex.: "Reels 30s vertical"), editor responsável, prazo;
- status: **A fazer → Em edição → Revisão interna → Com o cliente → Alteração → Aprovada**;
- o app conta sozinho **quantas rodadas de alteração** cada entrega teve.

Assim dá para ver exatamente **qual peça** está com o cliente, em vez de marcar o projeto inteiro como "aguardando cliente".

### 6.4 Status do projeto

**Manual** (decidido). Lista decidida, mais curta, já que "aguardando cliente" e "alteração" agora vivem nas entregas:

> Planejamento → Em produção → Em pós → Entregue → Arquivado (+ Cancelado)

### 6.5 Mural de atividade

É o feed do projeto, que substitui os comentários do Monday:
- **comentários livres** da equipe ("backup terminado", "terminei a edição das fotos");
- **eventos automáticos**: mudança de status, etapa concluída, entrega enviada/aprovada, projeto detectado num disco, cópia verificada etc.

Hoje os comentários são sobre o projeto em geral, e isso basta para a v1.

### 6.6 Referências

- **Só links** (Drive, YouTube, Pinterest, WeTransfer…). **Nada hospedado no app.**
- As referências que hoje estão hospedadas no Monday serão movidas para o Drive e linkadas.

### 6.7 Avaliações

A coluna "Qualidade" do Monday não é usada. **Fora da v1.**

## 7. Discos e backups (o coração do app)

### 7.1 Situação e padronização

- Cerca de **10 HDs e 10 SSDs**, todos externos e soltos. Não há NAS nem servidor.
- Os discos **circulam entre todo mundo** o tempo inteiro, **sempre em Macs**.
- **Nome novo e curto na etiqueta:** `SSD-03`, `HD-07`. Marca, finalidade (ex.: "backup inicial", "clientes recorrentes") e dono (opcional) viram **campos**, não parte do nome. A equipe vai reetiquetar.
- Campos do disco: nome, tipo (HD/SSD), marca, finalidade, dono (opcional), status (ativo, inativo, com defeito), formatação (detectada), capacidade e espaço livre (detectados).
- **Recomendação fora do app:** como os discos só passam por Macs, migrar aos poucos do exFAT (sem proteção contra corrupção se alguém desconectar sem ejetar) para formatos do Mac (APFS ou Mac OS Extended), um disco por vez, quando for esvaziado.

### 7.2 Regra de backup da produtora

1. Ao voltar de uma gravação, o **material bruto** é copiado para **um SSD** (cópia de trabalho) **e** para **um HD** (cópia de arquivo).
2. Quem edita trabalha **sempre no SSD**.
3. Ao finalizar, o resto do material (projetos, exports…) é copiado do SSD para o HD.
4. Resultado: **2 discos com cópia completa**.
5. Quando falta espaço no SSD, o projeto é removido dele e fica **só no HD**.

### 7.3 Como o Director reconhece discos e projetos

- **Identificação do disco:** ao registrar um disco pela primeira vez, o usuário confirma o nome (o da etiqueta) e o tipo (HD/SSD). O app grava na raiz um arquivo oculto (`.director-disk.json`) com o ID do disco. O UUID do volume serve como apoio.
- **Identificação do projeto:** o usuário **vincula** uma pasta existente a um projeto, e o app grava dentro dela um arquivo oculto (`.director.json`) com o ID do projeto. Se alguém renomear a pasta ou ela for copiada para outro disco, o projeto continua sendo reconhecido.
- **Essas são as únicas escritas em disco** e sempre exigem ação explícita do usuário. O Director **não cria pastas de projeto nem subpastas** na v1.
- Formatos possíveis no Mac: APFS, Mac OS Extended (HFS+) e exFAT. Se um disco estiver só leitura (ex.: NTFS), o app avisa em vez de quebrar.

### 7.4 Escaneamento automático (só no Mac)

Para isso funcionar, o app precisa estar rodando. **Decidido:** no Mac ele abre junto com o login e fica discreto na **barra de menus**, escaneando em segundo plano (fechar a janela não encerra o app).

Quando um disco é conectado (o app observa `/Volumes`):
1. Reconhece o disco pelo arquivo de identificação. Se o disco for novo, oferece registrá-lo.
2. Atualiza **capacidade, espaço livre e formatação**.
3. Procura pastas de projeto **até cerca de 4 níveis abaixo da raiz** (hoje as pastas ficam em lugares variados: na raiz, dentro de uma pasta geral, dentro de pasta de cliente). Ao encontrar uma pasta vinculada (`.director.json`), **não entra nas subpastas dela**.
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
- **Projeto dividido em mais de um disco** (acontece hoje, ex.: o SSD encheu no meio): permitido. Cada pasta vinculada indica se tem **tudo** ou é **uma parte**. Quando há partes, o app não consegue garantir sozinho que a cópia está completa e pede confirmação de alguém.
- **Alertas:**
  - projeto com **menos de 2 cópias** ("cópia única");
  - projeto entregue cuja cópia de arquivo ainda está só com o bruto;
  - cópias que divergem em tamanho ou quantidade de arquivos.
- **Sugestão de limpeza:** quando um SSD está lotando, o app lista projetos entregues que têm cópia completa conferida num HD e por isso podem sair do SSD.
- **Observação de risco:** depois da limpeza do SSD, o projeto fica com **uma cópia só**. O app deve deixar isso visível (ex.: "47 projetos com cópia única"). A solução (segundo HD de arquivo, nuvem fria…) é decisão da produtora, fora do escopo do app.

### 7.6 Acervo: projetos antigos que já estão nos discos

Os discos têm centenas de pastas de anos anteriores. Sem elas, o Director não responde "onde está aquele job de 2024?". **Decidido (com cuidado para não bagunçar o app novo):**
- **Opcional e por disco:** num disco escaneado, um botão "importar acervo" lista as pastas não vinculadas. A pessoa **marca quais** importar (nada é importado sozinho).
- Cada pasta marcada vira um projeto **Arquivado**, marcado como **"acervo"**, com nome, cliente e data tirados do nome da pasta quando possível (revisáveis antes de confirmar).
- O acervo **fica separado**: não aparece na lista de projetos nem nos alertas por padrão; aparece na busca global e na tela de discos.
- Cada importação é um lote que **pode ser desfeito**.
- Vincular grava o `.director.json` em cada pasta importada (mesma regra de 7.3), por isso a confirmação é explícita.
- **Quando:** só depois que a equipe estiver usando o app para os jobs novos por algumas semanas (fim da fase 3 ou fase 4), não no primeiro dia.
- **Atenção (18/12/2026):** com os projetos do Monday já no banco, ao ligar pastas o certo é primeiro procurar o projeto existente; acervo só para pastas que não têm projeto, senão o mesmo job vira dois.
- **Próximo (0.4.0): "Vincular em lote".** Para cada disco conectado, em **qualquer** conexão (não só na primeira), o app lista as pastas sem vínculo e sugere o projeto mais provável (data no nome, cliente, palavras do nome e a nota do Monday sobre o disco), com grau de certeza. Nada é gravado sem a pessoa marcar e confirmar.

### 7.7 Padrão de nome de pasta (decidido)

```
AAAA_MM_DD - Cliente - Nome do Projeto
ex.: 2026_12_08 - Cliente X - Evento de Fim de Ano
```

- A data é a da **gravação**. Em gravação de vários dias, usa-se a data do **primeiro dia**, e os dias ficam organizados em subpastas dentro.
- Sempre **ano, mês, dia** (hoje há pastas com dia e mês invertidos).
- Evitar `/ \ : * ? " < > |`.
- O mantenedor vai alinhar com a equipe. O app **não obriga** o padrão, mas o usa para sugerir vínculos (7.4).
- **Ajuda do app:** ao criar um projeto, ele mostra o nome de pasta já pronto, com um botão **"copiar nome"**.
- Localização recomendada (não obrigatória): uma pasta geral de jobs na raiz, com os jobs direto dentro, sem pasta por cliente (o cliente já está no nome).
- Subpastas internas: o app não depende delas. Padronizar e criar a estrutura fica para depois (seção 11).

## 8. Modelo de dados (rascunho)

```
profiles        id (= auth.users), nome, email, papel [admin|membro], ativo, criado_em
clientes        id, nome
projetos        id, cliente_id, nome, gravacao_inicio, gravacao_fim, status,
                tipos[] (foto|video|live|outro), gestor_id, criativo_id,
                arquivado, criado_por, criado_em, atualizado_em
                (prazo de entrega é calculado a partir de entregas)
etapas          id, projeto_id, nome, status [a_fazer|fazendo|feito], responsavel_id,
                automatica [null|backup_bruto|arquivamento], concluida_em, ordem
entregas        id, projeto_id, nome, formato, responsavel_id, prazo,
                status [em_edicao|revisao_interna|com_cliente|alteracao|aprovada],
                rodadas_alteracao, ordem
modelos         id, nome, etapas (jsonb)
referencias     id, projeto_id, titulo, url, adicionado_por, criado_em
atividades      id, projeto_id, autor_id, tipo [comentario|evento], texto, dados (jsonb), criado_em
discos          id, nome (etiqueta), tipo [HD|SSD], marca, finalidade, dono_id,
                status [ativo|inativo|defeito], formatacao, capacidade_bytes, livre_bytes,
                volume_uuid, ultimo_scan_em, ultimo_scan_por, observacoes
copias          id, projeto_id, disco_id, caminho_relativo, papel [trabalho|arquivo],
                estado [bruto|completo], parcial (bool), tamanho_bytes, qtd_arquivos,
                presente (bool), verificado_em, verificado_por
```

- Tempo real via Supabase Realtime nas tabelas principais.
- RLS: só usuários `ativo = true` leem e escrevem. Exclusão definitiva só para `admin`.

## 9. UX: referências e direção

- **Linear:** referência principal de UX (rápido, limpo, atalhos de teclado, busca instantânea). É o oposto do Monday.
- **Frame.io:** comentários por tempo no vídeo (futuro).
- **Ftrack Studio, ShotGrid/Autodesk Flow:** gestão de produção audiovisual. São pesados, mas bons para modelo de dados.
- **NeoFinder, Kyno:** catálogo de discos e mídia offline, referência para a parte de backups.

Telas imaginadas para a v1:
1. **Projetos:** lista/tabela com filtros (cliente, tipo, status, responsável) e busca.
2. **Projeto:** cabeçalho com campos, etapas, entregas, referências, cópias/discos e mural de atividade.
3. **Discos:** lista dos discos com espaço livre (barra), último uso, projetos contidos e alertas. (No Windows, só visualização.)
4. **Alertas/Backups:** projetos com cópia única, cópias divergentes, sugestões de limpeza.
5. **Busca global:** "onde está o projeto X?" (atalho de teclado).
6. **Equipe (admin):** convites, papéis, desativar usuário.
7. **Meu trabalho:** tela inicial de cada pessoa (decidido). Mostra:
   - **minhas** etapas e entregas abertas, ordenadas por prazo, com "feito" a um clique;
   - **"Sem dono"**: etapas e entregas sem responsável dos projetos ativos, com botão **"Eu faço"** para a pessoa se atribuir. Hoje as tarefas muitas vezes não são distribuídas por ninguém ("freestyle"), então o app incentiva cada um a **pegar** o que vai fazer, em vez de depender de alguém atribuir;
   - na tela do projeto, o gestor vê quantas etapas/entregas estão sem dono, com destaque quando o prazo está perto.

## 10. Escopo da v1

**Entra:**
- login (e-mail/senha + Google), convite, papéis admin/membro;
- projetos com etapas (todas manuais), escopo, entregas, modelos, referências por link e mural;
- discos (no Mac): registro, detecção automática, espaço livre, vínculo de pastas, cópias (inclusive divididas), conferência por tamanho/quantidade, alertas;
- app no Windows para acompanhar, sem a parte de discos;
- tela "Meu trabalho" (com "Sem dono" e "Eu faço");
- busca global;
- tempo real;
- instaladores Mac/Windows via GitHub Actions, com checagem de atualização ao abrir e botão "Verificar atualizações";
- acervo de projetos antigos (7.6), depois que a equipe já estiver usando o app;
- app na barra de menus, abrindo com o Mac;
- exportação automática de backup do banco.

## 11. Fica para depois

- Versão web/celular **só visualização** (R7). A arquitetura já está preparada.
- Acesso de **clientes** para aprovar vídeos.
- Comentários por **tempo no vídeo** ou por foto.
- O Director **criar a pasta do job** já com o nome e as subpastas padrão.
- Status do projeto semi-automático (o app sugere a mudança).
- Avaliações/qualidade das etapas.
- Checksum completo das cópias.
- Financeiro e integração contínua com o Monday.

> **Mudança de decisão (18/12/2026):** os projetos do Monday **foram migrados uma vez** para o banco oficial (185 projetos: planejamento, produção, pós e arquivados, com etapas, entregas, escopo e comentários). Os discos **não** foram migrados: cada pasta é ligada ao projeto conectando o disco. O que o Monday dizia sobre SSD/HD ficou como nota no mural de cada projeto, como pista. Os dados e o script da importação ficam fora do repositório.

## 12. Pendências (perguntas em aberto)

- **P6.** Notificações do macOS na v1? Proposta mínima: só quando alguém atribui algo a você e quando uma entrega sua volta do cliente com alteração.

Já decididas: tela "Meu trabalho" com "Sem dono" e "Eu faço" (seção 9); permissões de admin; o que o Monday tinha de campos (usado só como referência); padrão de nome de pasta; projetos divididos em mais de um disco; equipe só no Mac; etapas e entregas separadas; status manual e sua lista; avaliações fora; nomes curtos de disco; sem conta Apple por agora, com checagem de atualização ao abrir e botão (3.1); acervo de projetos antigos (7.6); app na barra de menus abrindo com o Mac (7.4).

## 13. Roteiro sugerido

- **Fase 0 (fundação):** monorepo, app Electron "olá mundo" rodando em Mac e Windows, GitHub Actions gerando instaladores e **checagem de atualização funcionando** (automática no Windows, aviso + botão no Mac). Começar pela parte mais chata garante que toda versão seguinte chega fácil nos computadores.
- **Fase 1 (login e equipe):** projeto Supabase, auth, convite, papéis, RLS.
- **Fase 2 (projetos):** CRUD de projetos, clientes, etapas, entregas, modelos, referências, mural, tempo real.
- **Fase 3 (discos):** detecção, registro, scan, vínculo, cópias, alertas.
- **Fase 4 (polimento):** busca global, atalhos, backup do banco, testes com a equipe.

## 14. Notas para quem for programar (Claude ou pessoa)

- O mantenedor **não programa**. Explique decisões em português simples, trabalhe em passos pequenos e testáveis e diga sempre **como testar** cada coisa (o que clicar, o que deve aparecer).
- Prefira soluções simples e populares. Não adicione dependências sem necessidade.
- Antes de qualquer funcionalidade nova, confira se ela está no escopo da v1 (seção 10). Se não estiver, pergunte.
- Nunca commitar segredos nem dados reais da produtora: o repositório é público.
