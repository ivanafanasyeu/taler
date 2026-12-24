#!/usr/bin/env bash
# Tests the git hooks in a throwaway repository.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
unset GIT_AUTHOR_EMAIL GIT_COMMITTER_EMAIL GIT_AUTHOR_NAME GIT_COMMITTER_NAME

git init -q -b main "$work/repo"
git init -q --bare "$work/remote.git"
cd "$work/repo"
mkdir scripts
cp -R "$root/.githooks" .
cp "$root/scripts/leak-check.sh" scripts/
git config core.hooksPath .githooks
git config user.name Test
git config user.email 1+test@users.noreply.github.com
git remote add origin "$work/remote.git"
printf '# comment\n\nsecretbank\n' > .private-words
printf '.private-words\n' > .git/info/exclude

# Built at run time so that this file holds nothing that looks like a secret.
token="ghp_$(printf 'aB3dE5fG7hI9jK1mN3pQ5rS7tU9vW1xY3zA5')"
bad=0

expect() { # expect <pass, or the reason it must stop> <name> <command...>
  local want=$1 name=$2 got=pass
  shift 2
  if ! "$@" > "$work/out" 2>&1; then
    got='stopped for another reason'
    if [ "$want" != pass ] && grep -q "$want" "$work/out"; then got=$want; fi
  fi
  if [ "$got" = "$want" ]; then
    printf 'ok    %s\n' "$name"
  else
    printf 'FAIL  %s (wanted %s)\n' "$name" "$want"
    sed 's/^/      /' "$work/out"
    bad=1
  fi
  git reset -q
}

add() { mkdir -p "$(dirname "$1")"; printf '%s\n' "$2" > "$1"; git add -f "$1"; }

git add -A
expect pass 'a clean first commit' git commit -m 'Start'

add a.txt "token=$token"
expect 'possible secret' 'a secret' git commit -m 'Add a'
if grep -q "$token" "$work/out"; then echo 'FAIL  the secret was printed'; bad=1; fi
rm a.txt

add .env 'X=1'
expect 'never be committed' 'an .env file' git commit -m 'Add env'
rm .env
add .env.example 'X='
expect pass 'an .env.example file' git commit -m 'Add example'

add data/my.sqlite x
expect 'never be committed' 'a database file' git commit -m 'Add data'
rm -r data
add taler-export-2026.json '{}'
expect 'never be committed' 'an exported data file' git commit -m 'Add export'
rm taler-export-2026.json

add b.txt 'My SecretBank account'
expect 'private-words file appears' 'a private word in a file' git commit -m 'Add b'
rm b.txt
add c.txt 'fine'
expect 'private-words file appears' 'a private word in the message' git commit -m 'Add secretbank'
git add c.txt
expect 'noreply address' 'a personal email address' git -c user.email=me@example.com commit -m 'Add c'
git add c.txt
expect pass 'an ordinary change' git commit -m 'Add c'

expect pass 'pushing clean commits' git push origin main

add d.txt "token=$token"
git commit -q --no-verify -m 'Skip the hook'
expect 'possible secret' 'pushing a secret committed with --no-verify' git push origin main
git reset -q --hard HEAD~1

git checkout -q -b topic
add e.txt 'fine'
git -c user.email=me@example.com commit -q --no-verify -m 'Skip the hook'
expect 'noreply address' 'pushing a personal email address' git push origin topic
git checkout -q main
expect pass 'deleting a remote branch' git push origin :refs/heads/none-such-branch
expect pass 'checking the whole history' scripts/leak-check.sh all

git -c user.email=me@example.com commit -q --allow-empty --no-verify -m 'Skip the hook'
expect 'noreply address' 'a bad commit anywhere in the history' scripts/leak-check.sh all

mkdir "$work/bin"
for tool in git bash sh mktemp rm sed grep cat tr sort dirname; do
  ln -s "$(command -v "$tool")" "$work/bin/$tool"
done
add f.txt 'fine'
expect 'not installed' 'committing without the scanner installed' env PATH="$work/bin" git commit -m 'Add f'

exit "$bad"
