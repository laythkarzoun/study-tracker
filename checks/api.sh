#!/usr/bin/env bash
# Source this script to reuse the selected course and persistence test id.
set -euo pipefail
base=${BASE:-http://localhost:8080}
call() {
  local expected=$1 method=$2 path=$3
  local args=(-sS -i -X "$method" "$base/api/$path")
  if [[ $# -gt 3 ]]; then args+=(-H "Content-Type: application/json" --data "$4"); fi
  printf '$ curl'
  printf ' %q' "${args[@]}"
  echo
  raw=$(curl "${args[@]}" | tr -d '\r')
  line=$(head -1 <<< "$raw")
  body=$(sed '1,/^$/d' <<< "$raw")
  printf '%s\n%s\n\n' "$line" "$body"
  [[ $(awk '{print $2}' <<< "$line") == "$expected" ]]
  if ((expected >= 400)); then
    jq -e --argjson code "$expected" 'keys==["error"] and (.error | keys==["details","message","status"] and .status==$code and (.details|type=="array") and (.message|type=="string"))' <<< "$body" >/dev/null
  fi
}
call 200 GET courses
course=$(jq -er '.[]|select(.code=="WEB101")|.id' <<< "$body")
missing=000000000000000000000000
call 400 POST tasks '{'
call 400 GET tasks/bad
call 404 GET courses/$missing
call 404 POST tasks "{\"course\":\"$missing\",\"title\":\"Orphan\"}"
call 400 POST courses '{"name":"X","code":"SHORT"}'
call 409 POST courses '{"name":"Conflict","code":" web101 "}'
call 409 DELETE courses/$course
call 404 GET unknown
call 400 GET 'tasks?limit=51'
call 400 GET 'tasks?status=late'
call 400 GET 'tasks?course=oops'
call 200 GET 'tasks?status=done'
jq -e '.total>0 and all(.items[]; .status=="done")' <<< "$body" >/dev/null
call 200 GET "tasks?course=$course"
jq -e --arg c "$course" '.total>0 and all(.items[]; .course.id==$c)' <<< "$body" >/dev/null
call 200 GET 'tasks?page=2&limit=2'
jq -e '.page==2 and .limit==2 and (.items|length==2)' <<< "$body" >/dev/null
call 201 POST courses '{"name":"Practice course","code":"tmp42"}'
tmp=$(jq -er '.id' <<< "$body")
call 200 PATCH courses/$tmp '{"name":"Updated course"}'
call 409 PATCH courses/$tmp '{"code":"web101"}'
call 400 PATCH courses/$tmp '{"name":"x"}'
call 204 DELETE courses/$tmp
call 201 POST tasks "{\"title\":\"Persistence check\",\"course\":\"$course\",\"id\":\"$missing\"}"
task=$(jq -er '.id' <<< "$body")
[[ $task != "$missing" ]]
call 400 PATCH tasks/$task '{"status":"late"}'
call 200 PATCH tasks/$task '{"status":"doing"}'
call 200 GET tasks/$task
jq -e '.status=="doing" and .course.code=="WEB101" and (has("_id")|not) and (has("__v")|not)' <<< "$body" >/dev/null
