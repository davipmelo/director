# Segurança do Director

Revisão feita para a versão 0.3.0 (dezembro de 2026). O Director guarda dados sigilosos de clientes da produtora: este documento diz como eles são protegidos e o que precisa ser cuidado fora do código.

## Como os dados são protegidos

### Banco (Supabase)
- **Sem login, nada.** Todas as tabelas recusam quem não entrou. A chave que vai dentro do app é a "publicável", feita para ser pública: ela só identifica o projeto, não dá acesso a nada.
- **Só convidados criam conta.** O cadastro exige o e-mail convidado **e** o código de 8 caracteres que o admin passa para a pessoa. O convite vale 7 dias e só pode ser usado uma vez. A mensagem de erro é a mesma para "sem convite", "código errado" e "vencido", para ninguém descobrir quais e-mails foram convidados.
- **Verificação em duas etapas.** Admins só agem como admin depois do código do celular; o próprio banco confere isso. Membros podem ligar em Ajustes › Minha conta. Quem ligou só vê os dados depois do código.
- **Conta desativada perde o acesso na hora.** O banco confere a cada pedido.
- **Ações de admin** (mudar papel, desativar, senha temporária, excluir) ficam em funções que conferem o papel e a verificação. Senha temporária só vale para membros.
- **Discos conectados ao vivo.** O aviso "conectado agora com Fulano" passa por um canal privado: só a equipe ativa (com a verificação feita, quando ligada) vê e envia. Leva só o código do disco e quem está com ele; nada é gravado em tabela (migração 0009).
- **"Quem fez"** (criou o projeto, adicionou a referência, conferiu a cópia, leu o disco) é preenchido pelo banco: ninguém registra uma ação no nome de outra pessoa.

### App no computador
- A tela do app não tem acesso direto ao computador. Ela só pode pedir o que está listado na "ponte" (`preload`), e cada pedido é conferido: precisa vir da página do Director.
- A janela nunca troca de página (nem por link, nem arrastando um arquivo para ela). Links externos abrem no navegador.
- O app só fala com o nosso projeto Supabase (regra de conteúdo da página).
- Nos discos, o app só lê. A única escrita é o arquivo de identificação, e o caminho real é conferido: nunca fora de um disco externo, nunca no disco do próprio Mac.
- Câmera, microfone, localização e afins ficam negados.

### Código e atualizações (GitHub)
- O repositório é público, mas não tem segredos nem dados da produtora. O GitHub bloqueia o envio de chaves secretas por engano.
- **Trava antes de cada commit** (`.githooks/pre-commit`): recusa planilhas, dumps, chaves, `.env`, senhas de banco, e-mails reais e commits feitos com e-mail que não seja o anônimo do GitHub. Ativar uma vez em cada computador: `git config core.hooksPath .githooks`.
- O `.gitignore` bloqueia planilhas (`.xlsx`, `.csv`…), dumps, arquivos `.enc` e chaves `.pem` (menos a chave pública do backup).
- Dados reais (como o export do Monday e o script de importação) ficam **fora** da pasta do projeto, em `~/Documents/director-importacao/`.
- Em 18/12/2026 o histórico foi limpo: e-mails pessoais dos commits antigos e um nome de cliente real usado como exemplo foram removidos.
- A `main` não pode ser apagada nem reescrita, e as versões (`v*`) não podem ser apagadas nem trocadas.
- Só rodam ações oficiais do GitHub, travadas pela versão exata.
- Alertas e correções automáticas de dependências com falhas estão ligados.

### Backup
- Todo dia às 3h, o GitHub copia o banco, tranca a cópia e guarda por 30 dias (`.github/workflows/backup.yml`).
- A cópia só abre com a **chave privada**, que fica com o admin, fora do GitHub. Para abrir: `scripts/abrir-backup.sh`.

## O que fica fora do código (responsabilidade do admin)

- [ ] **GitHub:** verificação em duas etapas ligada na conta `davipmelo`. Quem controla essa conta controla o que é instalado em todos os computadores.
- [ ] **GitHub:** "Keep my email addresses private" e "Block command line pushes that expose my email" ligados (Settings › Emails).
- [ ] **Supabase:** verificação em duas etapas na conta do painel; só pessoas de confiança com acesso ao painel.
- [ ] **Supabase:** Authentication › Providers › Email: senha mínima de **10** caracteres e "Confirm email" do jeito que está (desligado: o código do convite substitui a confirmação).
- [ ] **Supabase:** guardar a senha do banco num gerenciador de senhas; ela só é usada no segredo `SUPABASE_DB_URL` do GitHub.
- [ ] **Chave do backup:** guardar o arquivo `.pem` num gerenciador de senhas ou em dois pendrives, e apagar do computador. Sem ela nenhum backup abre; com ela, qualquer backup abre.
- [ ] **Macs da equipe:** FileVault ligado e bloqueio de tela automático. O login do Director fica salvo no Mac: quem usar um Mac desbloqueado entra como o dono.
- [ ] **Pessoas que saem da produtora:** desativar no Director no mesmo dia.

## Limites conhecidos (decisões)

- Todo membro ativo vê todos os projetos. Permissão por projeto é uma mudança maior, a decidir se algum cliente exigir.
- Os instaladores não têm assinatura da Apple nem da Microsoft (custo). A proteção das atualizações depende da segurança da conta do GitHub.
- No plano gratuito, o Supabase pausa o projeto depois de 7 dias sem uso e não faz backup próprio. O backup diário acima cobre a segunda parte.
