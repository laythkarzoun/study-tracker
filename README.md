# Study Tracker

A course groups study tasks. Open a course to focus on its work, or use the home page to filter all tasks by course and status. Each task can have a due date. Its status moves between To do, In progress and Done.

## Run from a clean clone

Use Docker Engine with Compose v2 or Docker Desktop in Linux container mode. In the cloned repository root, copy the template.

~~~sh
cp .env.example .env
~~~

In PowerShell use `Copy-Item .env.example .env`. Set **MONGO_INITDB_ROOT_PASSWORD** to a fresh random hexadecimal string, for example the output of `openssl rand -hex 24`. Keep the username alphanumeric. The URI interpolates both values, so leave it unquoted as shown. Keep the same credentials while reusing a volume. Mongo initializes its user only on first startup.

| Root variable | Purpose |
|---|---|
| MONGO_INITDB_ROOT_USERNAME / MONGO_INITDB_ROOT_PASSWORD | Initial authenticated Mongo account. Use only in this exercise. |
| MONGODB_URI | Internal mongo service, study_tracker database and admin authentication database |
| PORT | Internal API port shared with the nginx template, default 3000 |
| NODE_ENV | API mode, production in Compose |
| WEB_PORT | Only published port, default 8080 |

~~~sh
docker compose up -d --build
docker compose exec api node seed.js
docker compose ps
~~~

Open [Study Tracker](http://localhost:8080). Adjust the URL if WEB_PORT changed. Seeding is optional. Run it before editing the samples. It checks each course code and each course/title pair before inserting. Use `docker compose down` to stop. Never add local environment files or node_modules to Git.

## Development without Docker

Use Node 26 LTS and a running local MongoDB instance. The server template assumes a loopback-only development database. Adjust MONGODB_URI for your local credentials if needed. Start in the repository root in two terminals.

~~~sh
cd server
npm ci
cp .env.example .env
node --env-file=.env seed.js
npm run dev
~~~

~~~sh
cd client
npm ci
npm run dev
~~~

Open [Vite](http://localhost:5173). Vite forwards /api to 127.0.0.1 on port 3000. Keep the proxy target aligned with the development API port. Node's built-in --env-file reads the file before modules load and requires no extra dependency. The container runs node server.js directly and receives environment variables from Compose.

## Code map

| File | Responsibility |
|---|---|
| server/config.js | Read settings once, require the connection URI, validate the numeric port and freeze the result |
| server/server.js | Connect, wait for the unique index and bind to all interfaces |
| server/app.js | Install JSON parsing, mount resource routers and register the two final middleware functions |
| server/models/Course.js, Task.js, options.js | Define validation, references and timestamps. Convert _id to id and remove __v |
| server/routes/courses.js | Course CRUD and the check for remaining tasks |
| server/routes/tasks.js | Task CRUD, course lookup, population, filtering and pagination |
| server/routes/helpers.js | Validate IDs, select permitted input and order competing writes |
| server/middleware/HttpError.js | Represent a status, message and optional field details |
| server/middleware/notFound.js | Forward unmatched requests as 404 errors |
| server/middleware/errorHandler.js | Convert errors into JSON, log unexpected failures and hide internal details |
| server/seed.js | Insert sample data without duplicating unchanged records |
| client/src/api | Wrap relative Fetch calls, empty 204 replies and error messages |
| client/src/pages and components | Share the task view between / and /courses/:id, edit tasks and manage courses |
| client/nginx.conf | Serve static files, forward the full API path and handle browser refreshes |
| checks/ and .github/workflows/verify.yml | External test tools for the disposable Compose environment |

## Design questions

**1. Why split app.js and server.js?**

Importing app.js creates an Express application without opening a listening socket. That lets a test load the routes independently. Startup waits for MongoDB and the course index in server.js.

**2. Why does the error handler come last?**

Express searches forward from the middleware where a failure occurs. A rejected route promise moves to the next error handler. Placing the handler before the routers would skip it for route failures and could expose the default HTML response.

**3. Why does a course bookmark need a fallback?**

A refresh sends the course URL directly to the web server before React runs. No file exists at that path. After checking real files and directories, try_files serves index.html so React Router can read the original URL. The API location stays separate so unknown endpoints still return JSON.

**4. Why mongo:27017?**

Compose provides DNS for service names on the project network. Inside the API container, localhost points back to the API container itself. The MongoDB process listens in the mongo container.

**5. Why keep MongoDB private?**

Only the API needs database access, so publishing a database port would add an unnecessary entry point. Docker can route published traffic through forwarding and NAT rules before the host firewall's usual input checks. A host rule alone can therefore miss that traffic. See [Docker and ufw](https://docs.docker.com/engine/network/packet-filtering-firewalls/#docker-and-ufw).

**6. When would I serve React through Express or nginx?**

For a small demo with a single Node process, I would use Express static middleware and a final page fallback to simplify deployment. For this project I prefer nginx because it serves the compiled files independently and forwards API traffic under the same origin. If Express stops, nginx can still serve the client and report an upstream failure.

**7. What does down -v change?**

Ordinary down removes the project containers and network while keeping the named database volume. Adding -v removes that volume too. The next startup then initializes an empty database.

## Self-study

### [Waiting for dependencies](https://docs.docker.com/compose/how-tos/startup-order/)

Starting a process does not guarantee it accepts authenticated connections.  
The Mongo health check uses mongosh with the configured account and pings the service address.  
Compose waits for service_healthy before starting the API, which also awaits mongoose.connect.  
A second check queries the API before nginx starts. Both backend services restart unless explicitly stopped.

### [Mongoose pagination](https://mongoosejs.com/docs/api/query.html)

Sorting by descending createdAt puts the newest tasks first. The id breaks ties.  
skip moves past (page − 1) × limit records and limit bounds the returned batch.  
countDocuments uses the same filters without pagination so the client can calculate the last page.  
Capping the batch at 50 bounds the number of populated records and the response size.

### [Compose environment values](https://docs.docker.com/compose/how-tos/environment-variables/set-environment-variables/)

Compose resolves `${VARIABLE}` in the YAML using the shell and project .env before containers start.  
A service's env_file loads variables from a file into that container.  
The environment mapping specifies individual entries and overrides matching env_file values.  
This stack uses explicit mappings so nginx receives the API port without database credentials.

## Implementation challenges

- An empty 204 response caused a potential JSON parsing failure. The request helper returns early for that status.
- A course deletion could otherwise run between checking a course and creating a task. Those two operations share a promise queue in the single API process. This does not coordinate multiple replicas or independent writers, so run the seed before interactive use.
- A course refresh needs the HTML fallback while a missing API path needs JSON. The nginx API location keeps the prefix intact and bypasses the page fallback.
- Mongoose runs validators on document save. Both PATCH routes first select allowed properties, which also keeps the task's course and server timestamps out of user control.

## Reproduce the evidence

The local transcript below exercises Express directly. The separate Compose workflow runs on a push to main or a manual dispatch. It creates a random password on a fresh runner, builds the stack, executes checks/compose.sh and appends the actual output only after success. The verified README is also available as a workflow artifact if branch rules block the final push.

To repeat the checks manually, use a disposable clone with default ports, Bash, curl, jq, Python 3 with Playwright, and Chrome. Run the Compose startup command above, then run the following from the root. The script seeds, creates test records, recreates the stack, reloads a course in Chrome, stops and starts the API and tests database access. It never runs down -v.

~~~sh
CHROME_BIN="$(command -v google-chrome)" bash checks/compose.sh
~~~

## Local verification · direct API and Vite

A fresh Git clone was tested with Node 26.15.1, local MongoDB 7.0.14 and Chromium. The two seed runs each printed `Courses: 2 Tasks: 5`. The following 25 HTTP checks ran on the development API. The transcript retains the status line and body of each response. The browser check ran before the final DELETE.

~~~text
$ python checks/refresh.py http://localhost:5173/courses/6b369028a409d3932a23a4db /tmp/chromium
Reloaded http://localhost:5173/courses/6b369028a409d3932a23a4db in Chromium. HTTP 200. Heading: Web Programming. Visible tasks: 4. The task 'Check deep links' remained visible.
~~~

<details>
<summary>Local curl commands and actual responses</summary>

~~~text
$ curl -sS -i -X GET http://localhost:3000/api/courses
HTTP/1.1 200 OK
[{"name":"Database Systems","code":"DB201","createdAt":"2026-12-31T17:26:00.864Z","updatedAt":"2026-12-31T17:26:00.864Z","id":"6b369028a409d3932a23a4df"},{"name":"Web Programming","code":"WEB101","createdAt":"2026-12-31T17:26:00.845Z","updatedAt":"2026-12-31T17:26:00.845Z","id":"6b369028a409d3932a23a4db"}]

$ curl -sS -i -X POST http://localhost:3000/api/tasks -H Content-Type:\ application/json --data \{
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Invalid JSON","details":[]}}

$ curl -sS -i -X GET http://localhost:3000/api/tasks/bad
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Invalid id","details":[]}}

$ curl -sS -i -X GET http://localhost:3000/api/courses/000000000000000000000000
HTTP/1.1 404 Not Found
{"error":{"status":404,"message":"Course not found","details":[]}}

$ curl -sS -i -X POST http://localhost:3000/api/tasks -H Content-Type:\ application/json --data \{\"course\":\"000000000000000000000000\"\,\"title\":\"Orphan\"\}
HTTP/1.1 404 Not Found
{"error":{"status":404,"message":"Course does not exist","details":[]}}

$ curl -sS -i -X POST http://localhost:3000/api/courses -H Content-Type:\ application/json --data \{\"name\":\"X\"\,\"code\":\"SHORT\"\}
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Validation failed","details":[{"field":"name","message":"Path `name` (`X`, length 1) is shorter than the minimum allowed length (2)."}]}}

$ curl -sS -i -X POST http://localhost:3000/api/courses -H Content-Type:\ application/json --data \{\"name\":\"Conflict\"\,\"code\":\"\ web101\ \"\}
HTTP/1.1 409 Conflict
{"error":{"status":409,"message":"Duplicate value","details":[{"field":"code","message":"Course code already exists"}]}}

$ curl -sS -i -X DELETE http://localhost:3000/api/courses/6b369028a409d3932a23a4db
HTTP/1.1 409 Conflict
{"error":{"status":409,"message":"Delete the tasks in this course first","details":[]}}

$ curl -sS -i -X GET http://localhost:3000/api/unknown
HTTP/1.1 404 Not Found
{"error":{"status":404,"message":"Cannot GET /api/unknown","details":[]}}

$ curl -sS -i -X GET http://localhost:3000/api/tasks\?limit=51
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Invalid pagination","details":[]}}

$ curl -sS -i -X GET http://localhost:3000/api/tasks\?status=late
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Invalid status","details":[]}}

$ curl -sS -i -X GET http://localhost:3000/api/tasks\?course=oops
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Invalid id","details":[]}}

$ curl -sS -i -X GET http://localhost:3000/api/tasks\?status=done
HTTP/1.1 200 OK
{"items":[{"title":"Draw the course relationship","course":{"name":"Database Systems","code":"DB201","id":"6b369028a409d3932a23a4df"},"status":"done","createdAt":"2026-12-31T17:26:00.868Z","updatedAt":"2026-12-31T17:26:00.868Z","id":"6b369028a409d3932a23a4e1"},{"title":"Sketch the task filters","course":{"name":"Web Programming","code":"WEB101","id":"6b369028a409d3932a23a4db"},"status":"done","createdAt":"2026-12-31T17:26:00.859Z","updatedAt":"2026-12-31T17:26:00.859Z","id":"6b369028a409d3932a23a4dd"}],"page":1,"limit":10,"total":2}

$ curl -sS -i -X GET http://localhost:3000/api/tasks\?course=6b369028a409d3932a23a4db
HTTP/1.1 200 OK
{"items":[{"title":"Check deep links","course":{"name":"Web Programming","code":"WEB101","id":"6b369028a409d3932a23a4db"},"status":"todo","createdAt":"2026-12-31T17:26:00.862Z","updatedAt":"2026-12-31T17:26:00.862Z","id":"6b369028a409d3932a23a4de"},{"title":"Sketch the task filters","course":{"name":"Web Programming","code":"WEB101","id":"6b369028a409d3932a23a4db"},"status":"done","createdAt":"2026-12-31T17:26:00.859Z","updatedAt":"2026-12-31T17:26:00.859Z","id":"6b369028a409d3932a23a4dd"},{"title":"Test the course form","course":{"name":"Web Programming","code":"WEB101","id":"6b369028a409d3932a23a4db"},"status":"doing","createdAt":"2026-12-31T17:26:00.856Z","updatedAt":"2026-12-31T17:26:00.856Z","id":"6b369028a409d3932a23a4dc"}],"page":1,"limit":10,"total":3}

$ curl -sS -i -X GET http://localhost:3000/api/tasks\?page=2\&limit=2
HTTP/1.1 200 OK
{"items":[{"title":"Check deep links","course":{"name":"Web Programming","code":"WEB101","id":"6b369028a409d3932a23a4db"},"status":"todo","createdAt":"2026-12-31T17:26:00.862Z","updatedAt":"2026-12-31T17:26:00.862Z","id":"6b369028a409d3932a23a4de"},{"title":"Sketch the task filters","course":{"name":"Web Programming","code":"WEB101","id":"6b369028a409d3932a23a4db"},"status":"done","createdAt":"2026-12-31T17:26:00.859Z","updatedAt":"2026-12-31T17:26:00.859Z","id":"6b369028a409d3932a23a4dd"}],"page":2,"limit":2,"total":5}

$ curl -sS -i -X POST http://localhost:3000/api/courses -H Content-Type:\ application/json --data \{\"name\":\"Practice\ course\"\,\"code\":\"tmp42\"\}
HTTP/1.1 201 Created
{"name":"Practice course","code":"TMP42","createdAt":"2026-12-31T17:26:03.630Z","updatedAt":"2026-12-31T17:26:03.630Z","id":"6b36902ba6fab6e2b783a23f"}

$ curl -sS -i -X PATCH http://localhost:3000/api/courses/6b36902ba6fab6e2b783a23f -H Content-Type:\ application/json --data \{\"name\":\"Updated\ course\"\}
HTTP/1.1 200 OK
{"name":"Updated course","code":"TMP42","createdAt":"2026-12-31T17:26:03.630Z","updatedAt":"2026-12-31T17:26:03.656Z","id":"6b36902ba6fab6e2b783a23f"}

$ curl -sS -i -X PATCH http://localhost:3000/api/courses/6b36902ba6fab6e2b783a23f -H Content-Type:\ application/json --data \{\"code\":\"web101\"\}
HTTP/1.1 409 Conflict
{"error":{"status":409,"message":"Duplicate value","details":[{"field":"code","message":"Course code already exists"}]}}

$ curl -sS -i -X PATCH http://localhost:3000/api/courses/6b36902ba6fab6e2b783a23f -H Content-Type:\ application/json --data \{\"name\":\"x\"\}
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Validation failed","details":[{"field":"name","message":"Path `name` (`x`, length 1) is shorter than the minimum allowed length (2)."}]}}

$ curl -sS -i -X DELETE http://localhost:3000/api/courses/6b36902ba6fab6e2b783a23f
HTTP/1.1 204 No Content


$ curl -sS -i -X POST http://localhost:3000/api/tasks -H Content-Type:\ application/json --data \{\"title\":\"Persistence\ check\"\,\"course\":\"6b369028a409d3932a23a4db\"\,\"id\":\"000000000000000000000000\"\}
HTTP/1.1 201 Created
{"title":"Persistence check","course":{"name":"Web Programming","code":"WEB101","id":"6b369028a409d3932a23a4db"},"status":"todo","createdAt":"2026-12-31T17:26:03.747Z","updatedAt":"2026-12-31T17:26:03.747Z","id":"6b36902ba6fab6e2b783a240"}

$ curl -sS -i -X PATCH http://localhost:3000/api/tasks/6b36902ba6fab6e2b783a240 -H Content-Type:\ application/json --data \{\"status\":\"late\"\}
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Validation failed","details":[{"field":"status","message":"`late` is not a valid enum value for path `status`."}]}}

$ curl -sS -i -X PATCH http://localhost:3000/api/tasks/6b36902ba6fab6e2b783a240 -H Content-Type:\ application/json --data \{\"status\":\"doing\"\}
HTTP/1.1 200 OK
{"title":"Persistence check","course":{"name":"Web Programming","code":"WEB101","id":"6b369028a409d3932a23a4db"},"status":"doing","createdAt":"2026-12-31T17:26:03.747Z","updatedAt":"2026-12-31T17:26:03.799Z","id":"6b36902ba6fab6e2b783a240"}

$ curl -sS -i -X GET http://localhost:3000/api/tasks/6b36902ba6fab6e2b783a240
HTTP/1.1 200 OK
{"title":"Persistence check","course":{"name":"Web Programming","code":"WEB101","id":"6b369028a409d3932a23a4db"},"status":"doing","createdAt":"2026-12-31T17:26:03.747Z","updatedAt":"2026-12-31T17:26:03.799Z","id":"6b36902ba6fab6e2b783a240"}

$ curl -sS -i -X DELETE http://localhost:3000/api/tasks/6b36902ba6fab6e2b783a240
HTTP/1.1 204 No Content


~~~

</details>

<!-- COMPOSE-RESULTS -->
## Section 7 · Docker Compose verification

Tested commit e951508959569dc0bc793f3b93b1d8713d3a867e on Thu Dec 31 17:42:53 UTC 2026. Only HTTP status lines and bodies are retained for API calls.
~~~text
$ docker compose ps
NAME                    IMAGE                 COMMAND                  SERVICE   CREATED          STATUS                    PORTS
study-tracker-api-1     study-tracker-api     "docker-entrypoint.s…"   api       14 seconds ago   Up 7 seconds (healthy)    
study-tracker-mongo-1   mongo:8.0             "docker-entrypoint.s…"   mongo     14 seconds ago   Up 14 seconds (healthy)   27017/tcp
study-tracker-nginx-1   study-tracker-nginx   "/docker-entrypoint.…"   nginx     14 seconds ago   Up 2 seconds              0.0.0.0:8080->80/tcp, [::]:8080->80/tcp
$ docker compose exec -T api node seed.js
Courses: 2 Tasks: 5
$ docker compose exec -T api node seed.js
Courses: 2 Tasks: 5
$ curl -sS -i -X GET http://localhost:8080/api/courses
HTTP/1.1 200 OK
[{"name":"Database Systems","code":"DB201","createdAt":"2026-12-31T17:41:25.997Z","updatedAt":"2026-12-31T17:41:25.997Z","id":"6b3693c54906d44831dfd5c5"},{"name":"Web Programming","code":"WEB101","createdAt":"2026-12-31T17:41:25.988Z","updatedAt":"2026-12-31T17:41:25.988Z","id":"6b3693c54906d44831dfd5c1"}]

$ curl -sS -i -X POST http://localhost:8080/api/tasks -H Content-Type:\ application/json --data \{
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Invalid JSON","details":[]}}

$ curl -sS -i -X GET http://localhost:8080/api/tasks/bad
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Invalid id","details":[]}}

$ curl -sS -i -X GET http://localhost:8080/api/courses/000000000000000000000000
HTTP/1.1 404 Not Found
{"error":{"status":404,"message":"Course not found","details":[]}}

$ curl -sS -i -X POST http://localhost:8080/api/tasks -H Content-Type:\ application/json --data \{\"course\":\"000000000000000000000000\"\,\"title\":\"Orphan\"\}
HTTP/1.1 404 Not Found
{"error":{"status":404,"message":"Course does not exist","details":[]}}

$ curl -sS -i -X POST http://localhost:8080/api/courses -H Content-Type:\ application/json --data \{\"name\":\"X\"\,\"code\":\"SHORT\"\}
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Validation failed","details":[{"field":"name","message":"Path `name` (`X`, length 1) is shorter than the minimum allowed length (2)."}]}}

$ curl -sS -i -X POST http://localhost:8080/api/courses -H Content-Type:\ application/json --data \{\"name\":\"Conflict\"\,\"code\":\"\ web101\ \"\}
HTTP/1.1 409 Conflict
{"error":{"status":409,"message":"Duplicate value","details":[{"field":"code","message":"Course code already exists"}]}}

$ curl -sS -i -X DELETE http://localhost:8080/api/courses/6b3693c54906d44831dfd5c1
HTTP/1.1 409 Conflict
{"error":{"status":409,"message":"Delete the tasks in this course first","details":[]}}

$ curl -sS -i -X GET http://localhost:8080/api/unknown
HTTP/1.1 404 Not Found
{"error":{"status":404,"message":"Cannot GET /api/unknown","details":[]}}

$ curl -sS -i -X GET http://localhost:8080/api/tasks\?limit=51
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Invalid pagination","details":[]}}

$ curl -sS -i -X GET http://localhost:8080/api/tasks\?status=late
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Invalid status","details":[]}}

$ curl -sS -i -X GET http://localhost:8080/api/tasks\?course=oops
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Invalid id","details":[]}}

$ curl -sS -i -X GET http://localhost:8080/api/tasks\?status=done
HTTP/1.1 200 OK
{"items":[{"title":"Draw the course relationship","course":{"name":"Database Systems","code":"DB201","id":"6b3693c54906d44831dfd5c5"},"status":"done","createdAt":"2026-12-31T17:41:26.000Z","updatedAt":"2026-12-31T17:41:26.000Z","id":"6b3693c64906d44831dfd5c7"},{"title":"Sketch the task filters","course":{"name":"Web Programming","code":"WEB101","id":"6b3693c54906d44831dfd5c1"},"status":"done","createdAt":"2026-12-31T17:41:25.994Z","updatedAt":"2026-12-31T17:41:25.994Z","id":"6b3693c54906d44831dfd5c3"}],"page":1,"limit":10,"total":2}

$ curl -sS -i -X GET http://localhost:8080/api/tasks\?course=6b3693c54906d44831dfd5c1
HTTP/1.1 200 OK
{"items":[{"title":"Check deep links","course":{"name":"Web Programming","code":"WEB101","id":"6b3693c54906d44831dfd5c1"},"status":"todo","createdAt":"2026-12-31T17:41:25.996Z","updatedAt":"2026-12-31T17:41:25.996Z","id":"6b3693c54906d44831dfd5c4"},{"title":"Sketch the task filters","course":{"name":"Web Programming","code":"WEB101","id":"6b3693c54906d44831dfd5c1"},"status":"done","createdAt":"2026-12-31T17:41:25.994Z","updatedAt":"2026-12-31T17:41:25.994Z","id":"6b3693c54906d44831dfd5c3"},{"title":"Test the course form","course":{"name":"Web Programming","code":"WEB101","id":"6b3693c54906d44831dfd5c1"},"status":"doing","createdAt":"2026-12-31T17:41:25.992Z","updatedAt":"2026-12-31T17:41:25.992Z","id":"6b3693c54906d44831dfd5c2"}],"page":1,"limit":10,"total":3}

$ curl -sS -i -X GET http://localhost:8080/api/tasks\?page=2\&limit=2
HTTP/1.1 200 OK
{"items":[{"title":"Check deep links","course":{"name":"Web Programming","code":"WEB101","id":"6b3693c54906d44831dfd5c1"},"status":"todo","createdAt":"2026-12-31T17:41:25.996Z","updatedAt":"2026-12-31T17:41:25.996Z","id":"6b3693c54906d44831dfd5c4"},{"title":"Sketch the task filters","course":{"name":"Web Programming","code":"WEB101","id":"6b3693c54906d44831dfd5c1"},"status":"done","createdAt":"2026-12-31T17:41:25.994Z","updatedAt":"2026-12-31T17:41:25.994Z","id":"6b3693c54906d44831dfd5c3"}],"page":2,"limit":2,"total":5}

$ curl -sS -i -X POST http://localhost:8080/api/courses -H Content-Type:\ application/json --data \{\"name\":\"Practice\ course\"\,\"code\":\"tmp42\"\}
HTTP/1.1 201 Created
{"name":"Practice course","code":"TMP42","createdAt":"2026-12-31T17:41:26.499Z","updatedAt":"2026-12-31T17:41:26.499Z","id":"6b3693c6df2233e3d12864ae"}

$ curl -sS -i -X PATCH http://localhost:8080/api/courses/6b3693c6df2233e3d12864ae -H Content-Type:\ application/json --data \{\"name\":\"Updated\ course\"\}
HTTP/1.1 200 OK
{"name":"Updated course","code":"TMP42","createdAt":"2026-12-31T17:41:26.499Z","updatedAt":"2026-12-31T17:41:26.514Z","id":"6b3693c6df2233e3d12864ae"}

$ curl -sS -i -X PATCH http://localhost:8080/api/courses/6b3693c6df2233e3d12864ae -H Content-Type:\ application/json --data \{\"code\":\"web101\"\}
HTTP/1.1 409 Conflict
{"error":{"status":409,"message":"Duplicate value","details":[{"field":"code","message":"Course code already exists"}]}}

$ curl -sS -i -X PATCH http://localhost:8080/api/courses/6b3693c6df2233e3d12864ae -H Content-Type:\ application/json --data \{\"name\":\"x\"\}
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Validation failed","details":[{"field":"name","message":"Path `name` (`x`, length 1) is shorter than the minimum allowed length (2)."}]}}

$ curl -sS -i -X DELETE http://localhost:8080/api/courses/6b3693c6df2233e3d12864ae
HTTP/1.1 204 No Content


$ curl -sS -i -X POST http://localhost:8080/api/tasks -H Content-Type:\ application/json --data \{\"title\":\"Persistence\ check\"\,\"course\":\"6b3693c54906d44831dfd5c1\"\,\"id\":\"000000000000000000000000\"\}
HTTP/1.1 201 Created
{"title":"Persistence check","course":{"name":"Web Programming","code":"WEB101","id":"6b3693c54906d44831dfd5c1"},"status":"todo","createdAt":"2026-12-31T17:41:26.578Z","updatedAt":"2026-12-31T17:41:26.578Z","id":"6b3693c6df2233e3d12864af"}

$ curl -sS -i -X PATCH http://localhost:8080/api/tasks/6b3693c6df2233e3d12864af -H Content-Type:\ application/json --data \{\"status\":\"late\"\}
HTTP/1.1 400 Bad Request
{"error":{"status":400,"message":"Validation failed","details":[{"field":"status","message":"`late` is not a valid enum value for path `status`."}]}}

$ curl -sS -i -X PATCH http://localhost:8080/api/tasks/6b3693c6df2233e3d12864af -H Content-Type:\ application/json --data \{\"status\":\"doing\"\}
HTTP/1.1 200 OK
{"title":"Persistence check","course":{"name":"Web Programming","code":"WEB101","id":"6b3693c54906d44831dfd5c1"},"status":"doing","createdAt":"2026-12-31T17:41:26.578Z","updatedAt":"2026-12-31T17:41:26.607Z","id":"6b3693c6df2233e3d12864af"}

$ curl -sS -i -X GET http://localhost:8080/api/tasks/6b3693c6df2233e3d12864af
HTTP/1.1 200 OK
{"title":"Persistence check","course":{"name":"Web Programming","code":"WEB101","id":"6b3693c54906d44831dfd5c1"},"status":"doing","createdAt":"2026-12-31T17:41:26.578Z","updatedAt":"2026-12-31T17:41:26.607Z","id":"6b3693c6df2233e3d12864af"}

$ docker compose down
$ docker compose up -d
$ curl -sS -i -X GET http://localhost:8080/api/tasks/6b3693c6df2233e3d12864af
HTTP/1.1 200 OK
{"title":"Persistence check","course":{"name":"Web Programming","code":"WEB101","id":"6b3693c54906d44831dfd5c1"},"status":"doing","createdAt":"2026-12-31T17:41:26.578Z","updatedAt":"2026-12-31T17:41:26.607Z","id":"6b3693c6df2233e3d12864af"}

The same id survived recreation. Running docker compose down -v would have removed the named volume and its database.
$ python3 checks/refresh.py http://localhost:8080/courses/6b3693c54906d44831dfd5c1 /usr/bin/google-chrome
Reloaded http://localhost:8080/courses/6b3693c54906d44831dfd5c1 in Chromium. HTTP 200. Heading: Web Programming. Visible tasks: 4. The task 'Check deep links' remained visible.
$ docker compose stop api
$ curl -sS -o /dev/null -w "%{http_code}" http://localhost:8080/api/tasks
502
$ docker compose start api
nginx was reachable but its API upstream was stopped. 502 means a failed upstream connection, while 504 indicates a timeout.
$ docker compose exec -T mongo mongosh --quiet study_tracker --eval db.tasks.countDocuments\(\{\}\)
MongoServerError: Command aggregate requires authentication
$ docker compose exec -T mongo sh -c mongosh\ --quiet\ study_tracker\ -u\ \"\$MONGO_INITDB_ROOT_USERNAME\"\ -p\ \"\$MONGO_INITDB_ROOT_PASSWORD\"\ --authenticationDatabase\ admin\ --eval\ \"db.tasks.countDocuments\(\{\}\)\"
6
$ curl -sS -i -X DELETE http://localhost:8080/api/tasks/6b3693c6df2233e3d12864af
HTTP/1.1 204 No Content


~~~
