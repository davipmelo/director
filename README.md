# Director

Software de gestão para produtora audiovisual: andamento de projetos, entregas, referências, comentários e controle de backups/armazenamento (HDs, SSDs, espaço livre).

O planejamento completo está em [docs/PLANEJAMENTO.md](docs/PLANEJAMENTO.md).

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
