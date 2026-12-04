#!/usr/bin/env bash
# Deploy an unlisted preview of the page to Cloudflare Pages.
#
# The preview is reachable by anyone who has the link; every response carries
# `X-Robots-Tag: noindex, nofollow` so search engines do not list it. That header
# lives only in the uploaded copy, not in the repository.
#
# Credentials and the project name are read from ~/.config/drb-cloudflare.env:
#   CLOUDFLARE_API_TOKEN=...    token with "Cloudflare Pages: Edit"
#   CLOUDFLARE_ACCOUNT_ID=...
#   DRB_PAGES_PROJECT=...       Pages project name; the link is https://<name>.pages.dev
#
# Usage: tools/deploy_preview.sh
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="${DRB_CLOUDFLARE_ENV:-$HOME/.config/drb-cloudflare.env}"

set -a
# shellcheck disable=SC1090
. "$env_file"
set +a
: "${CLOUDFLARE_API_TOKEN:?missing in $env_file}"
: "${CLOUDFLARE_ACCOUNT_ID:?missing in $env_file}"
: "${DRB_PAGES_PROJECT:?missing in $env_file}"

read -r -a wrangler <<<"${WRANGLER:-npx --yes wrangler@4}"

stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT

cp "$repo/index.html" "$stage/"
cp -r "$repo/assets" "$stage/assets"
printf '/*\n  X-Robots-Tag: noindex, nofollow\n' >"$stage/_headers"

# Run from the staging copy so no git metadata is attached to the deployment.
cd "$stage"
"${wrangler[@]}" pages deploy . --project-name "$DRB_PAGES_PROJECT" --branch main

echo "Preview: https://$DRB_PAGES_PROJECT.pages.dev"
