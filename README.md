# Director

Software de gestão para produtora audiovisual: andamento de projetos, entregas, referências, comentários e controle de backups/armazenamento (HDs, SSDs, espaço livre).

O planejamento completo está em [docs/PLANEJAMENTO.md](docs/PLANEJAMENTO.md).

## O que o app faz

- **Projetos:** status, etapas, entregas com prazo, escopo, referências e mural com @menções. Lista com busca, filtros e ordenação (com sentido crescente/decrescente para cada critério).
- **Início:** o que está com você e, na barra da esquerda (largura ajustável), as próximas entregas, gravações, discos e alertas de backup.
- **Discos (só no Mac):** reconhece HDs e SSDs ao conectar, mede o espaço e encontra as pastas de projeto. Cada pasta é ligada a um projeto por clique, uma a uma ou em lote ("Vincular em lote" sugere o projeto mais provável de cada pasta, em qualquer conexão do disco). Dá para desvincular uma pasta e desfazer um lote. Quando um disco está plugado no Mac de alguém, todo mundo vê "conectado agora com Fulano".
- **Backups:** mostra onde está cada projeto, cópia única, cópias divergentes e o que falta arquivar.
- **Atualizações:** quando sai uma versão nova, um aviso grande aparece no centro da tela.

## Estrutura

```
apps/desktop     → app Electron (Mac e Windows)
packages/core    → código compartilhado (tipos e regras), sem nada de disco
```

## Rodar no computador (desenvolvimento)

Precisa do Node.js 22 ou mais novo.

```bash
npm install
git config core.hooksPath .githooks   # liga a trava de privacidade (uma vez)
npm run dev
```

O repositório é público: a trava recusa commits com planilhas, chaves, senhas ou e-mails reais.

Para testar a faixa de "versão nova disponível" sem publicar nada:

```bash
DIRECTOR_SIMULAR_VERSAO=0.2.0 npm run dev
```

## Gerar o instalador do Mac localmente

```bash
npm run dist:mac
```

Os arquivos saem em `apps/desktop/dist/` (`.dmg` para Macs com chip Apple, `arm64`, e Intel, `x64`).

## Publicar uma versão nova

1. Aumente a versão em `apps/desktop/package.json` (ex.: `0.1.0` → `0.2.0`).
2. Faça o commit e crie uma tag com a mesma versão: `git tag v0.2.0`.
3. Envie para o GitHub: `git push && git push --tags`.
4. O GitHub Actions gera os instaladores de Mac e Windows e publica em *Releases*.

Os apps instalados percebem a versão nova ao abrir (ou pelo botão "Verificar atualizações").
