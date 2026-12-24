#!/usr/bin/env bash
# Stops secrets and personal data from entering this public repository.
#
#   leak-check.sh staged            what is about to be committed (pre-commit)
#   leak-check.sh message <file>    a commit message (commit-msg)
#   leak-check.sh push <remote>     commits about to be pushed, refs on stdin (pre-push)
#   leak-check.sh all               the whole history of HEAD (CI)
#
# Works with the bash 3.2 that ships with macOS. Never prints a secret or a private word.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

DIFF_FLAGS=(--no-ext-diff --no-textconv --no-color --src-prefix=a/ --dst-prefix=b/)
LOG_FLAGS=(--diff-merges=first-parent --format=medium --no-abbrev-commit)
EMAIL_OK='(@users\.noreply\.github\.com|^noreply@github\.com)$'
BLOCKED_FILES='(^|/)\.env($|\.)|(^|/)\.private-words$|\.(db|sqlite|sqlite3)(-(wal|shm|journal))?$|\.(pem|key|p12|pfx)$|(^|/)taler-export[^/]*$'
ALLOWED_FILES='(^|/)\.env\.example$'

failed=0
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

fail() {
  printf 'leak-check: %s\n' "$1" >&2
  failed=1
}

need_scanner() {
  if ! command -v betterleaks >/dev/null 2>&1; then
    printf 'leak-check: betterleaks is not installed, so nothing was checked.\n' >&2
    printf 'Install it with: brew install betterleaks\n' >&2
    exit 2
  fi
}

# Reads a patch on stdin.
scan_secrets() {
  local status=0
  betterleaks stdin --git-diff --redact --no-banner --log-level=error >&2 || status=$?
  case $status in
    0) ;;
    1) fail 'found a possible secret (shown redacted above).' ;;
    *) fail 'the secret scan did not complete, so this is refused.' ;;
  esac
}

# Reads file names on stdin, one per line.
check_files() {
  local hits
  hits=$(grep -Ei "$BLOCKED_FILES" | grep -Eiv "$ALLOWED_FILES" || true)
  if [ -n "$hits" ]; then
    fail 'these files must never be committed:'
    printf '%s\n' "$hits" | sort -u | sed 's/^/  /' >&2
  fi
}

# .private-words is a local, ignored file. CI does not have it.
load_words() {
  : > "$tmp/words"
  if [ -f .private-words ]; then
    tr -d '\r' < .private-words | sed 's/^[[:space:]]*//; s/[[:space:]]*$//' |
      grep -Ev '^(#|$)' > "$tmp/words" || true
  elif [ -z "${CI:-}" ]; then
    printf 'leak-check: no .private-words file, so private words are not checked. See SECURITY.md.\n' >&2
  fi
}

# check_words <file> <where>
check_words() {
  if [ -s "$tmp/words" ] && grep -qiF -f "$tmp/words" "$1"; then
    fail "a word from your .private-words file appears in $2."
  fi
}

# Reads email addresses on stdin.
check_emails() {
  if grep -Evq "$EMAIL_OK"; then
    fail 'the commit author or committer is not a GitHub noreply address.'
    printf '  Public commits show this address. Find yours at https://github.com/settings/emails, then run:\n' >&2
    printf '  git config user.email "ID+NAME@users.noreply.github.com"\n' >&2
  fi
}

# check_commits <git log revision arguments...>
check_commits() {
  git log -p "$@" "${LOG_FLAGS[@]}" "${DIFF_FLAGS[@]}" > "$tmp/patch"
  scan_secrets < "$tmp/patch"
  git -c core.quotePath=false log "$@" --diff-merges=first-parent --diff-filter=ACMRT --name-only --format= > "$tmp/files"
  check_files < "$tmp/files"
  git log "$@" --format='%ae%n%ce' > "$tmp/emails"
  if [ -s "$tmp/emails" ]; then check_emails < "$tmp/emails"; fi
  git log "$@" --format='%an%n%cn%n%B' > "$tmp/messages"
  { grep '^+' "$tmp/patch" || true; cat "$tmp/files" "$tmp/messages"; } > "$tmp/text"
  check_words "$tmp/text" 'the commits'
}

case "${1:-}" in
  staged)
    need_scanner
    load_words
    git diff --cached "${DIFF_FLAGS[@]}" > "$tmp/patch"
    scan_secrets < "$tmp/patch"
    git -c core.quotePath=false diff --cached --diff-filter=ACMRT --name-only > "$tmp/files"
    check_files < "$tmp/files"
    { grep '^+' "$tmp/patch" || true; cat "$tmp/files"; } > "$tmp/text"
    check_words "$tmp/text" 'the staged changes'
    { git var GIT_AUTHOR_IDENT; git var GIT_COMMITTER_IDENT; } |
      sed 's/.*<\(.*\)>.*/\1/' > "$tmp/emails"
    check_emails < "$tmp/emails"
    ;;
  message)
    load_words
    grep -v '^#' "$2" > "$tmp/message" || true
    check_words "$tmp/message" 'the commit message'
    ;;
  push)
    need_scanner
    load_words
    while read -r _ local_sha _ _; do
      case $local_sha in *[!0]*) ;; *) continue ;; esac # a deleted branch
      check_commits "$local_sha" --not "--remotes=$2"
    done
    ;;
  all)
    need_scanner
    load_words
    check_commits HEAD
    ;;
  *)
    printf 'usage: leak-check.sh staged | message <file> | push <remote> | all\n' >&2
    exit 2
    ;;
esac

if [ "$failed" -ne 0 ]; then
  printf 'leak-check: failed.\n' >&2
  exit 1
fi
