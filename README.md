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
