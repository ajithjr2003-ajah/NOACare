#!/usr/bin/env bash
# Run from any working directory. Disposable synthetic data only.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
command -v node >/dev/null
command -v docker >/dev/null
node -e 'if(process.versions.node.split(".")[0]!=="24") process.exit(1)'
node cloud/frontend-source-check.cjs
node --test cloud/cloud-gateway.test.cjs cloud/startup-bootstrap.test.cjs cloud/smoke.test.cjs
[[ "$(docker info --format '{{.OSType}}')" == linux ]]
suffix="$(node -p 'require("node:crypto").randomBytes(8).toString("hex")')"
name="nc-ci-$suffix"
tag="noacare-synthetic:$suffix"
created=0
cleanup() {
  local result=$?
  trap - EXIT
  if [[ "$created" == 1 ]]; then
    if [[ "$result" != 0 ]]; then
      docker inspect --format '{{.State.Status}} exit={{.State.ExitCode}} oom={{.State.OOMKilled}}' "$name" || true
    fi
    docker rm -f "$name" >/dev/null || true
  fi
  docker image rm "$tag" >/dev/null 2>&1 || true
  exit "$result"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
# Never reuse inherited database or production credentials.
export NOACARE_CLOUD_PREVIEW=SYNTHETIC_ONLY
export PREVIEW_PUBLIC_ORIGIN=https://noacare-india-preview.onrender.com
new_secret() { node -p 'require("node:crypto").randomBytes(24).toString("hex")'; }
export PREVIEW_ACCESS_CODE="$(new_secret)"
export PREVIEW_DOCTOR_PASSWORD="$(new_secret)"
export PREVIEW_ADMIN_PASSWORD="$(new_secret)"
docker build --tag "$tag" .
docker run -d --name "$name" -p 127.0.0.1::10000 \
  --env NOACARE_CLOUD_PREVIEW --env PREVIEW_PUBLIC_ORIGIN \
  --env PREVIEW_ACCESS_CODE --env PREVIEW_DOCTOR_PASSWORD \
  --env PREVIEW_ADMIN_PASSWORD "$tag" >/dev/null
created=1
mapping="$(docker port "$name" 10000/tcp)"
[[ "$mapping" =~ ^127\.0\.0\.1:([0-9]+)$ ]]
node cloud/smoke.cjs "${BASH_REMATCH[1]}"
echo 'SYNTHETIC CONTAINER VALIDATION PASSED; clinical release NOT_AUTHORIZED.'
