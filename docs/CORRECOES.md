# Lista de correções (rodada de testes da 0.2.1)

Observações anotadas durante os testes. Vamos corrigir tudo junto depois.
Não colocar aqui nomes reais de clientes ou projetos (o repositório é público).

---

## 1. [feito na 0.2.2] Pasta vinculada "some" quando está dentro de uma pasta com subpastas numeradas

**O que acontece:** o projeto foi vinculado, a pasta continua no SSD com o `.director.json` dentro, mas o app diz que não a encontrou.

**Causa (confirmada no SSD):** a pasta do projeto fica dentro de uma pasta "mãe" que agrupa vários trabalhos do mesmo cliente, numerados:

```
2 - TRAMPOS/
  Cliente X/
    00 - ASSETS
    10 - Projeto de outubro   ← vinculada (.director.json)
    11 - Projeto de novembro  ← vinculada (.director.json)
```

Ao procurar pastas, o app (`procurarPastas`, em `apps/desktop/src/main/discos.ts`) olha a pasta "Cliente X", vê duas ou mais subpastas no formato "00 - Texto" e conclui que **ela** é um projeto. Daí não entra nela e nunca chega aos `.director.json` das subpastas. Na sincronização, as cópias que não aparecem são marcadas como "não encontradas".

**Outros casos parecidos (mesma família de problema):**
- Pasta movida para mais de 4 níveis de profundidade: a busca para no 4º nível.
- Arquivo `.director.json` perdido (alguns programas de cópia ou backup pulam arquivos ocultos).

**Como resolver (proposta):**
1. **Separar as duas buscas.** A regra "parece projeto, não entra" serve só para *sugerir* pastas novas. A busca pelos `.director.json` deve ser à parte e entrar em todas as pastas (exceto as de sistema, os pacotes como `.fcpbundle` e as pastas já vinculadas), sem esse limite de 4 níveis. Assim, renomear ou mover a pasta para qualquer lugar do mesmo disco continua funcionando.
2. **Proteção para a busca não ficar lenta:** ainda com um teto alto de pastas, e dando "respiros" como a medição já faz.
3. **Botão "Localizar pasta"** na cópia marcada como não encontrada: a pessoa aponta onde a pasta está agora. Se lá já houver um `.director.json` do mesmo projeto, só atualiza o caminho no banco. Se não houver, pergunta antes de gravar de novo. Cobre o caso do arquivo oculto perdido.
4. **Reconhecer projeto pelo nome das subpastas, não só pelo número** (pedido do mantenedor). Hoje basta ter 2 subpastas no formato "00 - Qualquer coisa". Passa a valer só se o texto depois do número for um nome típico de pasta interna de projeto. Assim, "10 - Outubro" e "11 - Novembro" não contam, e "01 - Projeto" e "02 - Vídeos" contam.
   - Lista inicial de nomes (sem diferenciar maiúsculas, acentos e singular/plural): Finalizado(s), Projeto(s), Vídeo(s), Trilha(s), Diversos, Áudio(s), Bruto(s), Foto(s), Grafismo(s), Legenda(s), Render(s), Export(s), Assets. O mantenedor confere e completa a lista com o que a equipe usa.
   - Regra: a pasta é um projeto se tiver **pelo menos 2** subpastas numeradas com nomes dessa lista.
   - Reforço extra: se alguma subpasta já tem `.director.json`, a pasta mãe nunca é sugerida como projeto.
   - Talvez depois: deixar a lista editável em Ajustes (fora da v1, perguntar antes).

**Como testar depois:** plugar o SSD, abrir o projeto de outubro e conferir que a cópia aparece como encontrada. Depois renomear a pasta, plugar de novo e ver o caminho atualizado.

---

## Pedidos para a 0.2.2 (feitos; aguardando o teste do mantenedor)

2. **Botão "voltar" ao lado do título + tecla ESC.** Ex.: abrir um projeto pela página Discos mostra "← Discos" e volta para lá. O ESC fecha primeiro o que estiver por cima (janela, menu); só volta de página se não houver nada aberto e se a pessoa não estiver digitando num campo.
3. **Lista de discos com só 2 níveis de largura:** tirar o 3º (marca e finalidade). Ficam o compacto e o que mostra a quantidade de projetos e "visto por último".
4. **Só três páginas: Início, Todos e Discos.** O aviso "projetos em um disco só" abre "Todos" com o filtro "Cópia única" ligado dentro de Filtros, em vez de uma página própria. O mesmo vale para os outros avisos (atrasados, sem arquivo, divergentes, sem cópia): todos viram filtros (confirmado).
5. **Grupos por status mais bem separados na página Todos** (cabeçalho mais marcado, espaço entre grupos, contador).
6. **Versão no rodapé da barra da esquerda**, abaixo do nome e das configurações: "Director 0.2.2", em uma barra fininha.
7. **Resumo dos discos na barra da esquerda com dois modos:** agrupado (SSDs / HDs, como hoje) e um por um. O app lembra a escolha. No modo um por um, cada linha mostra: nome, bolinha de conectado, espaço ocupado e um ícone de "visto por último" com a data (ou o horário, se for hoje) da última leitura feita por alguém da equipe.
8. **Vincular pasta (dentro do projeto):** além das pastas sugeridas, um modo "Todas as pastas" e um botão "Escolher no Finder".
9. **Ícone do app:** quadrado arredondado cinza-escuro/preto com uma claquete amarela no meio, no mesmo estilo dos outros apps do mantenedor (fundo escuro liso, desenho amarelo-alaranjado chapado, mesmo tom dos outros ícones).
10. **Início → "Sem dono":** separar em dois blocos, Entregas e Etapas.
11. **Vincular pasta sem vínculo:** a aba "Criar projeto com essa pasta" vem antes de "Projeto que já existe".
12. **Preencher sozinho o "Criar projeto com essa pasta"** (sempre como sugestão que a pessoa confere):
    - Data da gravação: 1º a data no nome da pasta (padrão AAAA_MM_DD); se não houver, a data mais antiga gravada dentro dos vídeos da câmera (lida do próprio arquivo, sem programa extra); por último, a data do arquivo.
    - Status: "Em pós" (só neste fluxo; o "Novo projeto" normal continua em "Planejamento").
    - Tipo: Vídeo se achar só vídeos de câmera (MP4, MOV, MXF, BRAW, R3D…), Foto se achar só RAW de foto (CR2, CR3, NEF, ARW, RAF, DNG…), os dois se achar ambos. JPG não conta.
    - Desempenho: em HD e SSD, ler só alguns arquivos de vídeo, nunca a pasta inteira.
    - Cliente e nome do projeto: tirados do nome da pasta quando ele segue o padrão "AAAA_MM_DD - Cliente - Nome".
13. **A página "Todos" passa a se chamar "Projetos".**

---

## Como testar a 0.2.2

Rode `npm run dev` e confira:

1. **Pastas (item 1):** com o SSD plugado, o projeto de outubro aparece com a cópia encontrada.
2. **Voltar:** em Discos, abra um projeto. Ao lado do título aparece "‹ Discos": clique nele ou aperte ESC.
3. **Lista de discos:** arraste a borda da lista para a direita. Marca e finalidade não aparecem mais.
4. **Avisos viram filtro:** em Discos, clique em "projetos estão em um disco só". Abre "Projetos" com a etiqueta "Cópia única ✕" no topo e o filtro "Aviso" ligado em Filtros. Faça o mesmo pelos avisos do Início e da barra da esquerda.
5. **Grupos por status:** na página Projetos, cada status tem um cabeçalho colorido e uma linha separando os grupos.
6. **Versão:** no pé da barra da esquerda aparece "Director 0.2.2".
7. **Discos na barra da esquerda:** clique em "um por um" ao lado de "Discos". Para voltar, clique em "agrupar".
8. **Vincular pasta (dentro do projeto):** "Sugeridas", "Todas as pastas" e "Escolher no Finder…".
9. **Ícone:** aparece no Dock durante o `npm run dev`. No app instalado, só depois de gerar a versão.
10. **Sem dono:** no Início, a seção "Sem dono" mostra os blocos Entregas e Etapas.
11. **Criar projeto com a pasta:** em Discos → pastas sem vínculo, a aba "Criar projeto" vem primeiro, com a data, o status "Em pós" e o tipo já preenchidos.

## Segunda rodada da 0.2.2 (feita; aguardando teste)

14. Ícone sem a borda branca (cantos transparentes).
15. Barra da esquerda: linhas separando a data, Entregas, Gravações, Discos e Backup.
16. Versão num selinho ao lado de "Director", no topo, mais afastado dos botões da janela. A barrinha de baixo saiu.
17. Discos: saíram os botões "Unificado / Por disco" e a visualização por disco.
18. Projeto novo abre na hora e a lista rola até ele, no meio da tela.
19. Entregas: "+ prazo" virou "Data de entrega".
20. Lista de projetos: sempre a linha completa (nome; cliente e REC; discos, etapas, prazo e pessoas), sem os avisos de backup.
21. "Onde está": mais espaço, caminho da pasta, quando foi conferida, "Mostrar no Finder" e "Localizar pasta" quando não foi encontrada.
22. Pasta de projeto excluído volta a aparecer como "sem vínculo" e pode ser vinculada de novo sem pergunta.
23. Botão direito em: projetos da lista (abrir, mostrar no Finder, mudar status e excluir, só para admin), etapas e entregas (marcar, status, duplicar, excluir; entrega também tira a data), referências (abrir, copiar link, excluir), comentários do mural (copiar texto, apagar), cópias em "Onde está" (Finder, copiar caminho, papel, o que tem), discos (abrir, Finder, ler de novo, ver projetos) e projetos dentro de um disco.
    - Não há "desvincular pasta" no botão direito: o arquivo oculto continua na pasta e o app religaria a cópia na próxima leitura.

## Terceira rodada da 0.2.2 (feita; aguardando teste)

24. "Onde está" volta a ter a altura do cartão de dados. Mostra uma cópia por vez (SSD primeiro) em três linhas: disco, nome e tamanho; papel e o que tem; "Só parte" e "Mostrar no Finder". O "+X" mostra os outros discos ao passar o mouse; clicar num deles troca a cópia mostrada.
25. Botão direito: "Mudar status" abre os status ao lado (projetos, etapas e entregas). Papel e conteúdo da cópia também viraram submenus.
26. A data de hoje virou o primeiro item da barra da esquerda.
27. Página do disco: os avisos (lotando, sem conectar há 6 meses, com defeito, pastas não encontradas) ficam num "!" amarelo ao lado do nome. Passar o mouse mostra a lista numerada; clicar deixa aberta para clicar nos projetos.
28. Pastas novas: saiu a faixa do topo. Na página do disco aparece uma etiqueta azul "N pastas novas" ao lado do nome, que abre a aba "Pastas sem vínculo". A bolinha azul na lista continua.
29. Lista de discos: os grupos SSDs e HDs abrem e fecham (o app lembra). O canto de baixo à direita ficou livre; os avisos foram para o "!" ao lado do nome.
30. Informações do disco: "Responsável" e "Situação" sem borda nem seta, que aparecem só ao passar o mouse.
31. "Remover disco do Director" virou um bloco com botão vermelho (só admin), igual ao "Excluir projeto".
