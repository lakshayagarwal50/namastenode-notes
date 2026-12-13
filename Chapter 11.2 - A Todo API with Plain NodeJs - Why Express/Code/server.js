// server.js: a to-do REST API with nothing but Node.js's built-in http module.
// Run: node server.js   (needs "type": "module" in package.json, which is included)
import http from "node:http";

const PORT = 3000;
const MAX_BODY_BYTES = 1_000_000; // 1 MB is plenty for a to-do

// 1. The "database": just an array in memory. It's lost when the server stops.
let todos = [
  { id: 1, title: "Learn how HTTP works", done: true },
  { id: 2, title: "Build an API with plain Node.js", done: false },
];
let nextId = 3;

// 2. Small helpers we have to write ourselves (Express gives us these).

// Send a JSON response with a status code. Always the LAST thing we do.
function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body), // bytes, not characters
    ...extraHeaders,
  });
  res.end(body);
}

// Send an error in one consistent shape: { "error": "..." }
function sendError(res, status, message, extraHeaders = {}) {
  sendJson(res, status, { error: message }, extraHeaders);
}

// An error that already knows which status code it should become.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Collect the request body (it arrives in chunks) and parse it as JSON.
async function readJsonBody(req) {
  const type = req.headers["content-type"] ?? "";
  if (!type.startsWith("application/json")) {
    throw new HttpError(415, "Send the body as JSON (Content-Type: application/json)");
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of req) {      // req is a readable stream of Buffers
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, "Body is too large");
    }
    chunks.push(chunk);
  }

  const text = Buffer.concat(chunks).toString("utf-8");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Body is not valid JSON");
  }
}

// Check the fields of a to-do. `partial` = true for PATCH (fields are optional).
function validateTodo(body, { partial }) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(400, "Body must be a JSON object");
  }
  const allowed = ["title", "done"];
  const unknown = Object.keys(body).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new HttpError(400, `Unknown field(s): ${unknown.join(", ")}`);
  }
  if (!partial || "title" in body) {
    if (typeof body.title !== "string" || body.title.trim() === "") {
      throw new HttpError(400, "title must be a non-empty string");
    }
  }
  if (!partial || "done" in body) {
    if (typeof body.done !== "boolean") {
      throw new HttpError(400, "done must be true or false");
    }
  }
}

// CORS headers, so a frontend on another origin (like a Vite app) may call us.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "http://localhost:5173",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// 3. The router: one big function that looks at the method and the path.
async function handleRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);
  const parts = url.pathname.split("/").filter(Boolean); // "/todos/42" → ["todos", "42"]

  for (const [name, value] of Object.entries(CORS_HEADERS)) {
    res.setHeader(name, value);
  }

  // --- /todos ---
  if (parts.length === 1 && parts[0] === "todos") {
    if (req.method === "GET" || req.method === "HEAD") {
      const done = url.searchParams.get("done"); // a string, or null
      if (done !== null && done !== "true" && done !== "false") {
        return sendError(res, 400, "done must be 'true' or 'false'");
      }
      const result = done === null ? todos : todos.filter((t) => String(t.done) === done);
      return sendJson(res, 200, result);
    }

    if (req.method === "POST") {
      const body = await readJsonBody(req);
      validateTodo({ done: false, ...body }, { partial: false }); // done is optional on create
      const todo = { id: nextId++, title: body.title.trim(), done: body.done ?? false };
      todos.push(todo);
      return sendJson(res, 201, todo, { Location: `/todos/${todo.id}` });
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204, { Allow: "GET, HEAD, POST, OPTIONS" });
      return res.end();
    }

    return sendError(res, 405, `${req.method} is not allowed on /todos`, {
      Allow: "GET, HEAD, POST, OPTIONS",
    });
  }

  // --- /todos/:id ---
  if (parts.length === 2 && parts[0] === "todos") {
    const id = Number(parts[1]); // "42" → 42
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, 400, "The id must be a positive whole number");
    }

    if (req.method === "OPTIONS") {
      res.writeHead(204, { Allow: "GET, HEAD, PUT, PATCH, DELETE, OPTIONS" });
      return res.end();
    }

    const index = todos.findIndex((t) => t.id === id);
    if (index === -1) {
      return sendError(res, 404, `There is no to-do with id ${id}`);
    }

    if (req.method === "GET" || req.method === "HEAD") {
      return sendJson(res, 200, todos[index]);
    }

    if (req.method === "PUT") {
      const body = await readJsonBody(req);
      validateTodo(body, { partial: false }); // PUT = the COMPLETE new to-do
      todos[index] = { id, title: body.title.trim(), done: body.done };
      return sendJson(res, 200, todos[index]);
    }

    if (req.method === "PATCH") {
      const body = await readJsonBody(req);
      validateTodo(body, { partial: true }); // PATCH = only the fields that change
      const changes = { ...body };
      if ("title" in changes) changes.title = changes.title.trim();
      todos[index] = { ...todos[index], ...changes };
      return sendJson(res, 200, todos[index]);
    }

    if (req.method === "DELETE") {
      todos.splice(index, 1);
      res.writeHead(204); // success, nothing to send back
      return res.end();
    }

    return sendError(res, 405, `${req.method} is not allowed on /todos/${id}`, {
      Allow: "GET, HEAD, PUT, PATCH, DELETE, OPTIONS",
    });
  }

  // --- anything else ---
  return sendError(res, 404, `Route not found: ${req.method} ${url.pathname}`);
}

// 4. The server, with one safety net around everything,
//    so one bad request can never crash the whole process.
const server = http.createServer(async (req, res) => {
  try {
    await handleRequest(req, res);
  } catch (err) {
    if (err instanceof HttpError) {
      return sendError(res, err.status, err.message); // a 4xx we threw on purpose
    }
    console.error(err); // the details stay in OUR logs...
    if (!res.headersSent) {
      sendError(res, 500, "Something went wrong on our side"); // ...the client gets a safe message
    } else {
      res.destroy(); // too late for a clean error: close the connection
    }
  }
});

server.listen(PORT, () => {
  console.log(`To-do API running at http://localhost:${PORT}/todos`);
});
