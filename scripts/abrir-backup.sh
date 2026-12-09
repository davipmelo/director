#!/bin/bash
# Abre um backup do Director baixado do GitHub (Actions → Backup do banco → Artifacts).
#
# Uso:
#   scripts/abrir-backup.sh <pasta do backup descompactada> <arquivo da chave privada .pem>
#
# Resultado: uma pasta "aberto" com publico.dump (dados) e contas.dump (logins),
# que podem ser restaurados com pg_restore num projeto Supabase.
set -euo pipefail

PASTA="${1:?Informe a pasta do backup}"
CHAVE="${2:?Informe o arquivo da chave privada (.pem)}"
umask 077

TAR_ENC=$(ls "$PASTA"/director-*.tar.enc | head -1)
SENHA_ENC="${TAR_ENC%.tar.enc}.senha.enc"
SAIDA="$PASTA/aberto"
mkdir -p "$SAIDA"

openssl pkeyutl -decrypt -inkey "$CHAVE" \
  -pkeyopt rsa_padding_mode:oaep -pkeyopt rsa_oaep_md:sha256 \
  -in "$SENHA_ENC" -out "$SAIDA/.senha.txt"
openssl enc -d -aes-256-cbc -pbkdf2 -in "$TAR_ENC" -out "$SAIDA/director.tar" -pass "file:$SAIDA/.senha.txt"
rm -f "$SAIDA/.senha.txt"
tar -C "$SAIDA" -xf "$SAIDA/director.tar"
rm -f "$SAIDA/director.tar"
echo "Backup aberto em: $SAIDA"
ls -l "$SAIDA"
