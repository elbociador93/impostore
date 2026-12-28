#!/bin/bash
# Avvia Impostore su Mac
cd "$(dirname "$0")" || exit 1
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
[ -s "$HOME/.nvm/nvm.sh" ] && . "$HOME/.nvm/nvm.sh"
if ! command -v node >/dev/null; then
  echo "Serve Node.js (gratuito). Scarica la versione LTS da https://nodejs.org, installala e riapri questo file."
  open "https://nodejs.org" 2>/dev/null; exit 1
fi
command -v caffeinate >/dev/null && exec caffeinate -i node server.js
exec node server.js
