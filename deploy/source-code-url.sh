# shellcheck shell=bash
# Sourced by deploy.sh. AGPL-3.0 section 13: SOURCE_CODE_URL must point to the exact source of what runs.
# resolve_source_code_url <env-file> <image-tag> <repo-dir>
#   - SOURCE_CODE_URL already in the environment or set in <env-file>: kept as is (never overwritten)
#   - else: exported for this run as $SOURCE_REPO_URL/tree/<sha>, <sha> from the image label
#     org.opencontainers.image.revision (the commit the image was built from), else the git HEAD of <repo-dir>
#   Nothing is written to <env-file>; compose passes the value via ${SOURCE_CODE_URL} (docker-compose.yml).
resolve_source_code_url() {
  local env_file="$1" image="$2" repo_dir="$3" from_file rev="" how=""
  local repo_url="${SOURCE_REPO_URL:-https://github.com/froehlichm1982-hue/growth-os-crm}"
  repo_url="${repo_url%/}"
  if [ -n "${SOURCE_CODE_URL:-}" ]; then
    echo "SOURCE_CODE_URL from the environment: $SOURCE_CODE_URL"; return 0
  fi
  from_file="$(grep -E '^SOURCE_CODE_URL=' "$env_file" 2>/dev/null | tail -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//' -e "s/^'//" -e "s/'$//" || true)"
  if [ -n "$from_file" ] && [[ "$from_file" != *"<"* ]]; then
    echo "SOURCE_CODE_URL from $env_file: $from_file"; return 0
  fi
  if command -v docker >/dev/null 2>&1 && docker image inspect "$image" >/dev/null 2>&1; then
    rev="$(docker image inspect -f '{{ index .Config.Labels "org.opencontainers.image.revision" }}' "$image" 2>/dev/null || true)"
    [[ "$rev" =~ ^[0-9a-f]{40}$ ]] && how="revision label of image $image" || rev=""
  fi
  if [ -z "$rev" ]; then
    rev="$(git -C "$repo_dir" rev-parse HEAD 2>/dev/null || true)"
    if [[ "$rev" =~ ^[0-9a-f]{40}$ ]]; then
      how="git commit of the checkout $repo_dir"
      if [ -n "$(git -C "$repo_dir" status --porcelain --untracked-files=no 2>/dev/null)" ]; then
        echo "WARN  the checkout has uncommitted changes: the source link shows commit $rev, not those edits"
      fi
    else
      rev=""
    fi
  fi
  if [ -z "$rev" ]; then
    echo "WARN  SOURCE_CODE_URL is not set and no commit was found (no image revision label, no git checkout): set it in $env_file"
    return 0
  fi
  export SOURCE_CODE_URL="$repo_url/tree/$rev"
  echo "SOURCE_CODE_URL auto-set from the $how: $SOURCE_CODE_URL (for this run only, not written to $env_file)"
}
