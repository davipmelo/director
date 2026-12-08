# Director

Software de gestão para produtora audiovisual (projetos + controle de backups em HDs/SSDs).

**Leia primeiro: [docs/PLANEJAMENTO.md](docs/PLANEJAMENTO.md).** Ele tem todas as decisões, o escopo da v1, as pendências e o roteiro.

Regras rápidas:
- Converse em português do Brasil.
- O mantenedor não programa: explique em linguagem simples, trabalhe em passos pequenos e diga sempre como testar.
- Stack: Electron + React + TypeScript + Supabase; atualização via GitHub Releases (no Mac, sem conta Apple: o app confere ao abrir e tem botão "Verificar atualizações"; no Windows, electron-updater).
- A equipe usa só Mac. Discos só são lidos no Mac; o app no Windows serve para acompanhar, sem a parte de discos.
- O Director só **lê** os discos. A única escrita é o arquivo oculto de identificação (`.director-disk.json` / `.director.json`), sempre por ação explícita do usuário.
- O repositório é público: nunca commitar segredos, `.env` ou dados reais da produtora.
- Se algo estiver fora do escopo da v1, pergunte antes de fazer.
