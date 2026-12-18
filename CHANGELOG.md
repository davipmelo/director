# Novidades do Director

## 0.4.1 — 18/12/2026

### Adicionado
- **Quem está com cada disco:** quando um HD ou SSD está plugado no Mac de alguém (com o Director aberto, mesmo escondido), todo mundo vê a bolinha verde e "conectado agora com Fulano", na barra da esquerda, na lista de discos, na página do disco e no cartão "Onde está" do projeto. Some sozinho quando o disco é desplugado ou o Director fecha. Funciona entre quem estiver na 0.4.1 ou mais nova.

### Alterado
- **Vincular em lote mais fácil de ler:** cada pasta aparece com o nome completo em cima e o projeto escolhido embaixo, com espaço para o nome inteiro. Passando o mouse, o nome completo também aparece (inclusive na lista de projetos do menu).
- **Disco recém-cadastrado já fica aberto:** depois de cadastrar um disco, o Director continua nele, em vez de pular para o primeiro da lista.

### Corrigido
- **Disco já registrado aparecia como novo em outro Mac.** Quando o macOS não deixa o Director ler o disco (falta a permissão "Volumes removíveis"), o app agora avisa e mostra onde liberar, em vez de oferecer "Registrar disco". Se o disco já estiver cadastrado, ele é reconhecido pelo número de série e aparece com o nome certo (sem ler as pastas até a permissão ser dada). O pedido de permissão do Mac também passa a explicar para que serve.
- Disco com identificação que ainda não aparece na lista: a página explica a situação antes de oferecer "Cadastrar no Director".
- Comentários do mural com textos longos sem espaço (links, caminhos de pasta) saíam da caixa e criavam uma barra de rolagem para o lado. Agora a linha quebra dentro da caixa.

### Removido
- Nada nesta versão.

## 0.4.0 — 18/12/2026

### Adicionado
- **Vincular em lote:** na página de um disco conectado, o botão "Vincular em lote" lista as pastas ainda sem projeto e sugere o projeto mais provável de cada uma (pela data no nome da pasta, pelo cliente, pelas palavras do nome e pelo que o Monday dizia sobre o disco), com o grau de certeza. Só as de certeza alta vêm marcadas; você confere, troca o que precisar e confirma. Funciona sempre que o disco estiver conectado, não só na primeira vez.
- **Desfazer este lote:** logo depois de vincular em lote, dá para desfazer tudo de uma vez.
- **Desvincular pasta:** no botão direito do cartão "Onde está" (no projeto) e na lista de projetos de um disco. A pasta e os arquivos ficam intactos; só o vínculo com o projeto sai.
- **Aviso de pastas com sugestão:** a página do disco avisa quantas pastas sem vínculo parecem ser de projetos que já estão no Director.
- **Sentido da ordenação:** no fim do menu de ordenar projetos, escolha o sentido (A → Z / Z → A, mais próximo ou mais distante, mais recente ou mais antigo). Cada critério lembra o seu.
- **Renomear disco e trocar o tipo:** clique no nome do disco ou na etiqueta HD/SSD no alto da página do disco.

### Alterado
- **Barra da esquerda com largura ajustável:** arraste a borda (duplo clique volta ao padrão).
- **Entregas mais legíveis na barra da esquerda:** o nome da entrega e o prazo em cima, o projeto e o cliente embaixo.
- **Aviso de atualização grande:** quando sai uma versão nova, o aviso aparece no centro da tela, por cima de tudo. "Agora não" deixa só uma faixa discreta no topo.
- **Os projetos do Monday foram trazidos para o Director** (com etapas, entregas, escopo e comentários). As pastas nos discos são ligadas aos projetos conectando cada disco.

### Corrigido
- Nada nesta versão.

### Removido
- Nada nesta versão.
