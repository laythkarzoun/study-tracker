#!/usr/bin/env bash
# Run in a fresh disposable clone with WEB_PORT=8080.
set -euo pipefail
run() {
  printf '$'
  printf ' %q' "$@"
  echo
  "$@"
}
ready() {
  curl -fsS --retry 20 --retry-all-errors --retry-delay 2 http://localhost:8080/api/courses >/dev/null
}
ready
run docker compose ps
run docker compose exec -T api node seed.js
run docker compose exec -T api node seed.js
source checks/api.sh
run docker compose down
run docker compose up -d
ready
call 200 GET tasks/$task
jq -e --arg id "$task" '.id==$id and .title=="Persistence check"' <<< "$body" >/dev/null
echo "The same id survived recreation. Running docker compose down -v would have removed the named volume and its database."
run python3 checks/refresh.py "$base/courses/$course" "${CHROME_BIN:-google-chrome}"
run docker compose stop api
echo '$ curl -sS -o /dev/null -w "%{http_code}" http://localhost:8080/api/tasks'
status=$(curl -sS -o /dev/null -w '%{http_code}' "$base/api/tasks")
echo "$status"
run docker compose start api
ready
[[ $status == 502 || $status == 504 ]]
echo "nginx was reachable but its API upstream was stopped. 502 means a failed upstream connection, while 504 indicates a timeout."
if run docker compose exec -T mongo mongosh --quiet study_tracker --eval 'db.tasks.countDocuments({})' > unauth.log 2>&1; then
  echo "Unexpected anonymous access"
  exit 1
fi
cat unauth.log
grep -Eiq 'unauthorized|authentication|not authorized' unauth.log
run docker compose exec -T mongo sh -c 'mongosh --quiet study_tracker -u "$MONGO_INITDB_ROOT_USERNAME" -p "$MONGO_INITDB_ROOT_PASSWORD" --authenticationDatabase admin --eval "db.tasks.countDocuments({})"'
call 204 DELETE tasks/$task
