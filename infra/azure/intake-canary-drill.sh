#!/usr/bin/env bash
# Run the hourly intake canary on demand (WorldEnterpriseGroup/mtcottages#84).
#
#   intake-canary-drill.sh drill   # controlled failure: the canary posts to a route that does not exist
#   intake-canary-drill.sh run     # one real canary now (green-again evidence after a drill)
#
# Puts one message on the Function's `intake-canary-drill` queue. The Function
# (drill_intake_canary) sends the canary from its own host, so the drill
# exercises exactly what the hourly timer does and changes no setting. The
# outcome lands in the canary table: a drill makes `/api/health?deep=1` report
# `canary: failed` (with `drill: true`) until the next passing canary, and two
# consecutive failed hourly probes fire IntakeHourlyCheckFailing through the
# platform route (FocusApiary/monitoring-k8s intake-synthetic).
#
# Needs an `az` login that may read the storage account's keys (Contributor or
# Storage Account Key Operator on the account). The key is captured with
# tracing off, handed to az only through AZURE_STORAGE_KEY (az's documented
# input) and unset straight after; it never reaches argv or the log.
set +x
set -euo pipefail

fail() { echo "ERROR: $*" >&2; exit 1; }

COMMAND="${1:-}"
case "${COMMAND}" in
  drill|run) ;;
  *) fail "usage: $0 drill|run" ;;
esac
RESOURCE_GROUP="${INTAKE_PROXY_RESOURCE_GROUP:-mtcottages}"
ACCOUNT="${INTAKE_PROXY_STORAGE_ACCOUNT:-mtcottagesapply260718}"
QUEUE="intake-canary-drill"
HEALTH_URL="https://stay.mtcottages.com/api/health?deep=1"

command -v az >/dev/null || fail "az is required"
command -v base64 >/dev/null || fail "base64 is required"
case "${ACCOUNT}" in
  *[!a-z0-9]*|'') fail "INTAKE_PROXY_STORAGE_ACCOUNT is not a storage account name" ;;
esac

# The Functions queue trigger decodes base64 message bodies.
content="$(printf '%s' "${COMMAND}" | base64 | tr -d '\n')"

AZURE_STORAGE_KEY="$(az storage account keys list --resource-group "${RESOURCE_GROUP}" \
  --account-name "${ACCOUNT}" --query '[0].value' --output tsv --only-show-errors)" \
  || fail "reading the key of ${ACCOUNT} failed (does this login hold Contributor or Storage Account Key Operator on it?)"
[ -n "${AZURE_STORAGE_KEY}" ] || fail "the key of ${ACCOUNT} came back empty"
export AZURE_STORAGE_KEY
az storage queue create --name "${QUEUE}" --account-name "${ACCOUNT}" --output none --only-show-errors \
  || { unset AZURE_STORAGE_KEY; fail "creating queue ${QUEUE} failed"; }
az storage message put --queue-name "${QUEUE}" --account-name "${ACCOUNT}" --content "${content}" \
  --output none --only-show-errors \
  || { unset AZURE_STORAGE_KEY; fail "queueing the ${COMMAND} message failed"; }
unset AZURE_STORAGE_KEY

echo "Queued '${COMMAND}' on ${ACCOUNT}/${QUEUE}."
echo "Within a minute ${HEALTH_URL} reports the result under 'canary'."
