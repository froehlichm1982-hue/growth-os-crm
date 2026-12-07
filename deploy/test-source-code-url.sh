#!/usr/bin/env bash
# shellcheck disable=SC2016,SC2034  # checks are eval strings on purpose
# Hermetic test of the SOURCE_CODE_URL auto-set (source-code-url.sh, used by deploy.sh). docker is a stub.
#   bash deploy/test-source-code-url.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/repo"
cat > "$T/bin/docker" <<'STUB'
#!/usr/bin/env bash
# image inspect [-f fmt] <tag>: known only when STUB_IMAGE matches; the label comes from STUB_REVISION
[ "$1 $2" = "image inspect" ] || exit 1
tag="${!#}"; [ "$tag" = "${STUB_IMAGE:-}" ] || exit 1
case " $* " in *" -f "*) printf '%s\n' "${STUB_REVISION:-<no value>}" ;; esac
exit 0
STUB
chmod +x "$T/bin/docker"
git -C "$T/repo" init -q && git -C "$T/repo" -c user.email=t@t -c user.name=t commit -q --allow-empty -m one
HEAD_SHA="$(git -C "$T/repo" rev-parse HEAD)"
IMG_SHA="0123456789abcdef0123456789abcdef01234567"
pass=0; fail=0
ok() { if eval "$2"; then echo "PASS  $1"; pass=$((pass+1)); else echo "FAIL  $1"; echo "      out: $(cat "$T/out")"; fail=$((fail+1)); fi; }
# run <env-file content> [VAR=value ...]: prints the log to $T/out and the resulting SOURCE_CODE_URL to $T/val
run() {
  printf '%s\n' "$1" > "$T/crm.env"; shift
  env -i PATH="$T/bin:/usr/bin:/bin" HOME="$T" "$@" bash -c 'set -euo pipefail; . "$0"; resolve_source_code_url "$1" growth-os-crm:rc2 "$2"; printf "%s" "${SOURCE_CODE_URL:-}" > "$3"' \
    "$HERE/source-code-url.sh" "$T/crm.env" "$T/repo" "$T/val" > "$T/out" 2>&1
}
run "SOURCE_CODE_URL="
ok "unset, no image: commit of the checkout"         '[ "$(cat "$T/val")" = "https://github.com/froehlichm1982-hue/growth-os-crm/tree/$HEAD_SHA" ]'
ok "a clear log line names the source"               'grep -q "^SOURCE_CODE_URL auto-set from the git commit of the checkout" "$T/out"'
run "SOURCE_CODE_URL=" STUB_IMAGE=growth-os-crm:rc2 STUB_REVISION="$IMG_SHA"
ok "image with a revision label wins over git"       '[ "$(cat "$T/val")" = "https://github.com/froehlichm1982-hue/growth-os-crm/tree/$IMG_SHA" ] && grep -q "revision label of image growth-os-crm:rc2" "$T/out"'
run "SOURCE_CODE_URL=" STUB_IMAGE=growth-os-crm:rc2
ok "image without a label: git fallback"             '[ "$(cat "$T/val")" = "https://github.com/froehlichm1982-hue/growth-os-crm/tree/$HEAD_SHA" ]'
run "# no key at all"
ok "key missing in crm.env: auto-set"                '[ -n "$(cat "$T/val")" ]'
run "SOURCE_CODE_URL=<public repository URL, AGPL section 13; set at GO>"
ok "old placeholder counts as unset"                 '[ "$(cat "$T/val")" = "https://github.com/froehlichm1982-hue/growth-os-crm/tree/$HEAD_SHA" ]'
run "SOURCE_CODE_URL=https://example.test/src"
ok "set in crm.env: kept, not exported"              '[ -z "$(cat "$T/val")" ] && grep -q "from .*crm.env: https://example.test/src" "$T/out"'
run "SOURCE_CODE_URL=" SOURCE_CODE_URL=https://example.test/env
ok "set in the environment: kept"                    '[ "$(cat "$T/val")" = "https://example.test/env" ] && grep -q "from the environment" "$T/out"'
run "SOURCE_CODE_URL=" SOURCE_REPO_URL=https://github.com/other/repo/
ok "SOURCE_REPO_URL overrides the repository"        '[ "$(cat "$T/val")" = "https://github.com/other/repo/tree/$HEAD_SHA" ]'
echo dirty > "$T/repo/f"; git -C "$T/repo" add f
run "SOURCE_CODE_URL="
ok "uncommitted changes: warning, still the commit"   'grep -q "^WARN  the checkout has uncommitted changes" "$T/out" && [ "$(cat "$T/val")" = "https://github.com/froehlichm1982-hue/growth-os-crm/tree/$HEAD_SHA" ]'
printf 'SOURCE_CODE_URL=\n' > "$T/crm.env"
env -i PATH="$T/bin:/usr/bin:/bin" HOME="$T" bash -c 'set -euo pipefail; . "$0"; resolve_source_code_url "$1" x /nonexistent; echo "rc=$? val=${SOURCE_CODE_URL:-}"' "$HERE/source-code-url.sh" "$T/crm.env" > "$T/out" 2>&1 || true
ok "no image, no git: warning, nothing set, no abort" 'grep -q "^WARN  SOURCE_CODE_URL is not set" "$T/out" && grep -q "^rc=0 val=$" "$T/out"'
printf 'SOURCE_CODE_URL=\n' > "$T/crm.env"
env -i PATH="$T/bin:/usr/bin:/bin" HOME="$T" bash -c 'set -euo pipefail; . "$0"; resolve_source_code_url "$1" x "$2"; echo done' "$HERE/source-code-url.sh" "$T/none.env" "$T/repo" > "$T/out" 2>&1 || true
ok "missing env file under set -euo pipefail: no abort" 'grep -q "^done$" "$T/out"'
echo "test-source-code-url: $pass PASS, $fail FAIL"; [ "$fail" -eq 0 ]
