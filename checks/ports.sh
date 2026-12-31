#!/usr/bin/env bash
# Read the rendered Compose configuration from stdin, without printing credentials.
set -euo pipefail
jq -e '
  (.services | keys) == ["api","mongo","nginx"] and
  ((.services.mongo.ports // []) | length == 0) and
  ((.services.api.ports // []) | length == 0) and
  (.services.nginx.ports | length == 1) and
  (.services.nginx.ports[0].target == 80) and
  (.services.nginx.ports[0].published != null)
' >/dev/null || { echo 'Expected only nginx to publish a port, targeting HTTP port 80.' >&2; exit 1; }
echo 'Verified that only nginx publishes a host port.'
