#!/usr/bin/env bash
# Checks that every workflow pins its actions to a full commit and defaults to read-only access.
#   workflows.test.sh [directory]
set -euo pipefail

dir=${1:-"$(cd "$(dirname "$0")/.." && pwd)/.github/workflows"}
bad=0
found=0

for file in "$dir"/*.yml "$dir"/*.yaml; do
  [ -f "$file" ] || continue
  found=1
  name=$(basename "$file")
  unpinned=$(grep -E '^[[:space:]]*(-[[:space:]]+)?uses:' "$file" |
    grep -Ev 'uses:[[:space:]]+(\./|[^[:space:]@]+@[0-9a-f]{40}([[:space:]]|$))' || true)
  if [ -n "$unpinned" ]; then
    printf 'FAIL  %s has an action that is not pinned to a full commit:\n%s\n' "$name" "$unpinned"
    bad=1
  fi
  # The top-level block must be exactly "contents: read".
  access=$(awk '/^permissions:/ { on = 1; print; next } /^[^[:space:]#]/ { on = 0 } on && NF && $1 !~ /^#/' "$file")
  if [ "$access" != "$(printf 'permissions:\n  contents: read')" ]; then
    printf 'FAIL  %s does not default to read-only access\n' "$name"
    bad=1
  fi
done

if [ "$found" -eq 0 ]; then
  printf 'FAIL  no workflows found in %s\n' "$dir"
  bad=1
fi
if [ "$bad" -eq 0 ]; then printf 'ok    workflows are pinned and read-only by default\n'; fi
exit "$bad"
