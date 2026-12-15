#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ -z "${FV_ADMIN_PASSWORD:-}" ]; then
  if [ ! -f .local-password ]; then
    (umask 077; python3 -c 'import secrets; print(secrets.token_urlsafe(18))' > .local-password)
  fi
  FV_ADMIN_PASSWORD=$(cat .local-password)
  export FV_ADMIN_PASSWORD
  printf 'Password admin locale salvata in .local-password\n'
fi
exec python3 -u app.py
