#!/bin/sh
set -eu
cd "$(dirname "$0")"
python3 build-team-page.py
node --test tests/*.test.mjs
npm exec --yes --package=wrangler -- wrangler pages deploy site --project-name hacoo-arabic-typography --branch main
