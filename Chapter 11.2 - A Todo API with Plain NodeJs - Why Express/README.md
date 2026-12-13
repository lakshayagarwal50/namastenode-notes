# Chapter 11.2: A To-Do API with Plain Node.js (and Why Express Exists)

In [Chapter 11.1](../Chapter%2011.1%20-%20How%20a%20Request%20Travels%20-%20HTTP%20Methods%20%26%20Status%20Codes/README.md) you learned the language of HTTP: methods, paths, query strings, bodies and status codes. Now you'll speak it. You'll build a complete **to-do list REST API** using **nothing but Node.js's built-in `http` module**: `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS` and `HEAD`, with proper status codes, JSON bodies, validation and error handling. It works, and it's about 200 lines. Then we'll look honestly at which of those lines were **painful**, because that pain is the real reason Express exists.

> [!NOTE]
> **In this chapter you'll learn**
> - how to design a small REST API before writing any code
> - how to route by method and path by hand, including IDs in the path and query strings
> - why a request body arrives in **chunks**, and how to collect and parse it safely
> - how `POST`, `PUT`, `PATCH` and `DELETE` differ in real code, not just in a table
> - how to answer `404`, `405`, `OPTIONS` (CORS preflight) and `HEAD` properly
> - why one unhandled error in an `async` handler can crash your whole server, and how to prevent it
> - exactly what Express does for you, and what it doesn't
>
> **Before you start:** read [Chapter 11: Creating the Server](../Chapter%2011%20-%20Creating%20the%20Server/README.md) (the `http` module) and [Chapter 11.1: How a Request Travels - HTTP Methods & Status Codes](../Chapter%2011.1%20-%20How%20a%20Request%20Travels%20-%20HTTP%20Methods%20%26%20Status%20Codes/README.md). The finished code is in [`Code/server.js`](./Code/server.js).

---

## Where we are

In Chapter 11 you built a server with a few `if (req.url === "/...")` checks that answered `GET` requests with some text. In Chapter 11.1 you learned what a **real** API needs: different methods on the same path, IDs in the path, filters in the query string, JSON in the body, and an honest status code on every response.

So here's this chapter's question:

> **Can we build a real REST API with only the `http` module? And if we can, why does almost everyone use Express instead?**

The answer to the first part is **yes**, and you'll do it. The answer to the second part is something you'll **feel** by the end of the chapter, not just read. Season 2 starts with Express ([Chapter S2 03](../Chapter%20S2%2003%20Creating%20our%20Express%20server/README.md)), and when it does, you'll know exactly what each Express feature replaces.

> [!TIP]
> As you read, watch for the **"Pain point"** boxes. Each one marks something we had to write by hand that Express (or a small library) does for you. We'll count them up at the end.

---

## Step 0: design the API first

Good APIs are designed before they're coded. We're building a to-do list, and following REST from Chapter 11.1, we have just **two resources**:

- `/todos`: the whole **collection** of to-dos
- `/todos/:id`: **one** to-do, like `/todos/42` (`:id` is a placeholder for the ID)

A to-do looks like this:

```json
{ "id": 1, "title": "Learn how HTTP works", "done": true }
```

The **server** chooses the `id`. The client may send `title` (a non-empty string) and `done` (`true` or `false`).

Now we decide what each method does on each resource, and which status codes it answers with. This table **is** our API:

| Method | Path | What it does | Success | Possible errors |
|---|---|---|---|---|
| `GET` | `/todos` | list all to-dos, or filter with `?done=true` / `?done=false` | `200` | `400` (bad filter) |
| `POST` | `/todos` | create a to-do from `{ "title": "..." }` | `201` + `Location` | `400`, `413`, `415` |
| `GET` | `/todos/:id` | get one to-do | `200` | `400` (bad ID), `404` |
| `PUT` | `/todos/:id` | **replace** it: the body must have `title` **and** `done` | `200` | `400`, `404`, `413`, `415` |
| `PATCH` | `/todos/:id` | **change part** of it: `title` and/or `done` | `200` | `400`, `404`, `413`, `415` |
| `DELETE` | `/todos/:id` | delete it | `204` | `400`, `404` |
| `OPTIONS` | both | say which methods are allowed (CORS preflight) | `204` | |
| `HEAD` | both | like `GET`, headers only | `200` | `404` |
| anything else | both | | | `405` + `Allow` header |
| anything | any other path | | | `404` |

Look at the last column. A lot of the work in a real API is **errors**: deciding what can go wrong and answering each case with the right status code. We'll handle every one of them.

> [!NOTE]
> We'll keep the to-dos in a plain JavaScript **array in memory**. It's the simplest possible "database", and it lets us focus on HTTP. It also has a big problem, which we'll come back to at the end.

---

## Step 1: set up the project

Create a folder with a `package.json`:

```json
{
  "name": "todo-api-plain-node",
  "version": "1.0.0",
  "type": "module",
  "main": "server.js",
  "scripts": {
    "start": "node server.js",
    "dev": "node --watch server.js"
  }
}
```

- `"type": "module"` lets us use `import` (ES Modules), as in the rest of Season 1's examples ([Chapter 04](../Chapter%2004%20-%20module.export%20%26%20require/README.md#cheat-sheet-commonjs--es-modules)).
- `npm run dev` runs `node --watch server.js`, which **restarts the server every time you save**. That's built into Node.js; no extra tool needed.

There are **no dependencies**. Everything we use ships with Node.js.

---

## Step 2: the data, and a way to send JSON

Let's start `server.js` with our "database" and the most-used helper in the whole file: one function that sends a JSON response.

```javascript
// server.js
import http from "node:http";

const PORT = 3000;

// The "database": an array in memory. It's lost when the server stops.
let todos = [
  { id: 1, title: "Learn how HTTP works", done: true },
  { id: 2, title: "Build an API with plain Node.js", done: false },
];
let nextId = 3; // the id the next new to-do will get

// Send a JSON response with a status code. Always the LAST thing we do for a request.
function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);        // objects can't travel; text can
  res.writeHead(status, {
    "Content-Type": "application/json",     // tell the client how to read the body
    "Content-Length": Buffer.byteLength(body), // size in BYTES, not characters
    ...extraHeaders,                        // e.g. { Location: "/todos/3" }
  });
  res.end(body);                            // send it and finish the response
}

// Errors always have the same shape: { "error": "..." }
function sendError(res, status, message, extraHeaders = {}) {
  sendJson(res, status, { error: message }, extraHeaders);
}
```

What just happened:

- `JSON.stringify` turns our object into text. HTTP bodies are bytes; `res.end({ a: 1 })` would throw.
- `Content-Type: application/json` tells the client "this body is JSON". Without it, a browser or `fetch` may treat it as plain text.
- `Content-Length` must be the size in **bytes**. For plain English text, bytes and characters are the same, but "₹" or an emoji takes several bytes, so we use `Buffer.byteLength`, not `body.length`.
- `sendError` gives every error the **same shape**. Clients love consistency: they can always read `response.error`.

> [!WARNING]
> Remember the rule from Chapter 11: **one response per request**. Once `res.end()` has run, the response is finished. Calling it again crashes the server with `ERR_STREAM_WRITE_AFTER_END`. That's why every place we respond will say `return sendJson(...)`: the `return` stops the function right there.

> [!IMPORTANT]
> **Pain point 1: sending JSON.** Stringify, set `Content-Type`, compute `Content-Length`, end. Every response, every time. In Express it's one call: `res.status(201).json(todo)`.

---

## Step 3: routing by hand

**Routing** means deciding which code handles a request, based on its **method** and **path** (Chapter 11). With the raw `http` module there's exactly **one** function that receives **every** request. Everything else is up to us.

First we need the path **without** the query string, and the path split into pieces:

```javascript
async function handleRequest(req, res) {
  // req.url is "/todos/42?x=1". new URL needs a base, so we give it our host.
  const url = new URL(req.url, `http://${req.headers.host ?? "localhost"}`);

  // "/todos/42" → ["", "todos", "42"] → remove the empty first piece → ["todos", "42"]
  const parts = url.pathname.split("/").filter(Boolean);

  // ...now decide what to do, based on parts and req.method
}
```

What just happened:

- `new URL(...)` splits `req.url` into `pathname` (`/todos/42`) and `searchParams` (the query string). We compare only the **pathname**, so `/todos?done=true` still matches `/todos`.
- `split("/")` cuts the path at every `/`. The path starts with `/`, so the first piece is an empty string; `.filter(Boolean)` throws empty pieces away. A trailing slash (`/todos/`) disappears the same way.

Now `["todos"]` means the collection and `["todos", "42"]` means one to-do. Let's handle `GET` on both.

### `GET /todos`, with a filter in the query string

```javascript
  if (parts.length === 1 && parts[0] === "todos") {
    if (req.method === "GET" || req.method === "HEAD") {
      const done = url.searchParams.get("done"); // "true", "false", null, or garbage

      // Reject garbage like ?done=maybe: it's the CLIENT's mistake, so 400
      if (done !== null && done !== "true" && done !== "false") {
        return sendError(res, 400, "done must be 'true' or 'false'");
      }

      const result = done === null
        ? todos                                         // no filter: everything
        : todos.filter((t) => String(t.done) === done); // compare as strings
      return sendJson(res, 200, result);
    }
    // ...POST, OPTIONS and the "not allowed" answer come later
  }
```

- `searchParams.get("done")` returns a **string**, or `null` if it's missing. Remember from Chapter 11.1: **query values are always text**. `?done=true` gives `"true"`, not `true`. That's why we compare `String(t.done) === done`.
- We also accept `HEAD`. Node.js automatically drops the body for `HEAD` requests, so the same code works for both (Chapter 11.1).

### `GET /todos/:id`: an ID in the path

```javascript
  if (parts.length === 2 && parts[0] === "todos") {
    const id = Number(parts[1]);                // "42" → 42, "abc" → NaN
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, 400, "The id must be a positive whole number");
    }

    const index = todos.findIndex((t) => t.id === id); // -1 if not found
    if (index === -1) {
      return sendError(res, 404, `There is no to-do with id ${id}`);
    }

    if (req.method === "GET" || req.method === "HEAD") {
      return sendJson(res, 200, todos[index]);
    }
    // ...PUT, PATCH, DELETE come later
  }
```

Notice the two **different** errors, and why:

- `/todos/abc` → **`400 Bad Request`**: the request itself is malformed. An ID can never be `abc`.
- `/todos/999` → **`404 Not Found`**: the request is fine; there's just no to-do 999.

That's the kind of honest status code Chapter 11.1 asked for. A client reading `400` knows to fix its code; a client reading `404` knows the thing is gone.

### Anything else: 404

At the very end of `handleRequest`, if nothing matched:

```javascript
  return sendError(res, 404, `Route not found: ${req.method} ${url.pathname}`);
```

> [!IMPORTANT]
> **Pain point 2: routing.** We split strings by hand, counted path pieces, converted the ID ourselves, and wrote an `if` for every method on every path. With 2 paths it's fine. DevTinder has about 15 routes, and real apps have hundreds. In Express, `app.get("/todos/:id", handler)` does the matching and gives you `req.params.id`.
>
> **Pain point 3: the query string.** We built a `URL` object and read `searchParams` ourselves. Express gives you `req.query.done` directly.

---

## Step 4: reading the request body

To create a to-do, the client sends JSON in the **body**:

```
POST /todos
Content-Type: application/json

{ "title": "Buy milk" }
```

Here's the surprise for most beginners: with the raw `http` module, **there is no `req.body`**. Why not?

Remember Chapter 10.1: the request arrives from the network in **packets**, and libuv hands Node.js the bytes as they come in. Your handler runs as soon as the **headers** have arrived, **before** the body has finished arriving. A 10 MB upload might take seconds. Node.js doesn't wait and doesn't guess what you want to do with it. Instead, `req` is a **readable stream**: the body comes to you in pieces called **chunks** (`Buffer` objects), and **you** collect them.

```javascript
// An error that already knows which status code it should become.
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const MAX_BODY_BYTES = 1_000_000; // 1 MB is plenty for a to-do

async function readJsonBody(req) {
  // 1. Only accept JSON. "application/json; charset=utf-8" is fine too.
  const type = req.headers["content-type"] ?? ""; // header names are lowercase in Node
  if (!type.startsWith("application/json")) {
    throw new HttpError(415, "Send the body as JSON (Content-Type: application/json)");
  }

  // 2. Collect the chunks as they arrive, but refuse giant bodies.
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {   // waits for each chunk; the main thread stays free
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new HttpError(413, "Body is too large");
    }
    chunks.push(chunk);
  }

  // 3. Glue the chunks together, turn the bytes into text, parse the JSON.
  const text = Buffer.concat(chunks).toString("utf-8");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Body is not valid JSON");
  }
}
```

Let's go through it slowly, because every line is there for a reason:

1. **Check `Content-Type` first.** If the client sent a form or plain text, we can't parse it as JSON. That's not "bad data", it's the **wrong format**, and HTTP has a precise code for that: **`415 Unsupported Media Type`**.
2. **`for await (const chunk of req)`** reads the stream one chunk at a time. Each `await` gives the event loop a chance to serve other requests while we wait for the next packet. This is the non-blocking idea from Chapters 06 to 10, in your own code.
3. **Count the bytes.** Without a limit, anyone could send you a 5 GB body and your server would try to keep all of it in memory until it crashes. Past 1 MB we stop with **`413 Content Too Large`**.
4. **`Buffer.concat`** joins the chunks into one `Buffer`, and `.toString("utf-8")` decodes the bytes into text. (Never join chunks as strings one by one: a multi-byte character like "₹" can be split across two chunks.)
5. **`JSON.parse` can throw.** A client can send `{"title":` and stop. That's the client's mistake, so we turn the exception into a **`400 Bad Request`** instead of letting it crash anything.
6. **`HttpError`** is our own small error class that carries a status code. Our handlers can simply `throw new HttpError(404, "...")`, and one central place (Step 8) turns it into a response.

> [!IMPORTANT]
> **Pain point 4: the body.** Streams, chunks, size limits, content types, character decoding, JSON errors. About 25 careful lines, and a security hole if you forget the size limit. In Express it's one line: `app.use(express.json())`, and then `req.body` is just there.

---

## Step 5: `POST`: create a to-do

Before we save anything, we must **check** it. Never trust what a client sends: a buggy app or an attacker can send anything at all. Here's a small validator for both "the whole to-do" (`POST`, `PUT`) and "some fields" (`PATCH`):

```javascript
// Check the fields of a to-do. partial = true for PATCH, where every field is optional.
function validateTodo(body, { partial }) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new HttpError(400, "Body must be a JSON object");
  }

  // Refuse fields we don't know, like { "id": 999 } or { "isAdmin": true }
  const allowed = ["title", "done"];
  const unknown = Object.keys(body).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new HttpError(400, `Unknown field(s): ${unknown.join(", ")}`);
  }

  if (!partial || "title" in body) {     // required, unless this is a PATCH without a title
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
```

Why refuse unknown fields? Imagine the client sends `{ "title": "Hi", "id": 1 }` and we copied the whole body into the array. Now two to-dos have ID 1. This class of bug is called **mass assignment**, and you'll meet it again with real users in [Chapter S2 07](../Chapter%20S2%2007%20Diving%20into%20APIs/README.md#mass-assignment-never-trust-reqbody-blindly).

Now the `POST` handler itself, inside the `/todos` block:

```javascript
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      validateTodo({ done: false, ...body }, { partial: false }); // "done" is optional when creating

      const todo = { id: nextId++, title: body.title.trim(), done: body.done ?? false };
      todos.push(todo);

      // 201 Created + where to find it + the new to-do itself
      return sendJson(res, 201, todo, { Location: `/todos/${todo.id}` });
    }
```

This is the full "create" recipe from Chapter 11.1:

- The **server** picks the ID (`nextId++`), never the client.
- We build the to-do from **chosen fields only**, never by spreading the raw body.
- We answer **`201 Created`**, not `200`, with a **`Location`** header that says where the new to-do lives, and the to-do itself in the body, so the client learns its ID without another request.

Try it (with the server running in another terminal):

```
$ curl -i http://localhost:3000/todos -H "Content-Type: application/json" -d '{"title":"Buy milk"}'

HTTP/1.1 201 Created
Content-Type: application/json
Content-Length: 40
Location: /todos/3

{"id":3,"title":"Buy milk","done":false}
```

And the three ways it can fail, each with its own honest status:

```
$ curl -i http://localhost:3000/todos -H "Content-Type: application/json" -d '{"title":""}'
HTTP/1.1 400 Bad Request
{"error":"title must be a non-empty string"}

$ curl -i http://localhost:3000/todos -H "Content-Type: application/json" -d '{"title":"oops"'
HTTP/1.1 400 Bad Request
{"error":"Body is not valid JSON"}

$ curl -i http://localhost:3000/todos -d 'title=Buy milk'
HTTP/1.1 415 Unsupported Media Type
{"error":"Send the body as JSON (Content-Type: application/json)"}
```

(The last one has no `-H "Content-Type: application/json"`, so curl sends a form, and our server refuses the format.)

> [!IMPORTANT]
> **Pain point 5: validation.** Type checks, required fields, unknown fields. This one is honest: **Express doesn't do it for you either.** You'll use Mongoose schemas and the `validator` library for it in [Chapter S2 08](../Chapter%20S2%2008%20Data%20Sanitization%20%26%20Schema%20Validations/README.md). But it's good to know it's a separate job, not something a framework magically handles.

---

## Step 6: `PUT` and `PATCH`: two ways to update

Chapter 11.1 said: **`PUT` replaces the whole thing; `PATCH` changes only what you send.** Here's what that means in code, inside the `/todos/:id` block (after the `404` check):

```javascript
    if (req.method === "PUT") {
      const body = await readJsonBody(req);
      validateTodo(body, { partial: false });   // PUT = the COMPLETE new to-do: both fields required
      todos[index] = { id, title: body.title.trim(), done: body.done };
      return sendJson(res, 200, todos[index]);
    }

    if (req.method === "PATCH") {
      const body = await readJsonBody(req);
      validateTodo(body, { partial: true });    // PATCH = only the fields that change
      const changes = { ...body };
      if ("title" in changes) changes.title = changes.title.trim();
      todos[index] = { ...todos[index], ...changes }; // old fields, overwritten by the changes
      return sendJson(res, 200, todos[index]);
    }
```

The **only** differences are `partial: false` vs `partial: true`, and "build a new to-do" vs "merge the changes into the old one". But that small difference matters a lot to the client. Let's see it with to-do 3, `{ "title": "Buy milk", "done": false }`:

```
$ curl -X PATCH http://localhost:3000/todos/3 -H "Content-Type: application/json" -d '{"done":true}'
{"id":3,"title":"Buy milk","done":true}               ← title kept, only "done" changed

$ curl -X PUT http://localhost:3000/todos/3 -H "Content-Type: application/json" -d '{"title":"Buy oat milk"}'
{"error":"done must be true or false"}                ← 400: a PUT must send the WHOLE to-do

$ curl -X PUT http://localhost:3000/todos/3 -H "Content-Type: application/json" -d '{"title":"Buy oat milk","done":false}'
{"id":3,"title":"Buy oat milk","done":false}          ← replaced completely
```

Some APIs let a `PUT` with missing fields **wipe** those fields instead of refusing it. Ours refuses, which is kinder: the client can't lose data by accident. Either way, the rule stands: with `PUT`, the body **is** the new resource.

Both are answered with **`200 OK`** and the updated to-do, so the client sees the result immediately. (`204 No Content` would also be correct for `PUT`, if you'd rather not send it back.)

---

## Step 7: `DELETE`, and proof that it's idempotent

```javascript
    if (req.method === "DELETE") {
      todos.splice(index, 1);   // remove 1 item at that position
      res.writeHead(204);       // success, and nothing to send back
      return res.end();
    }
```

`204 No Content` means "done, and there's no body". We don't use `sendJson` here, because a `204` **must not** have a body.

Now watch idempotency from Chapter 11.1 happen:

```
$ curl -i -X DELETE http://localhost:3000/todos/3
HTTP/1.1 204 No Content

$ curl -i -X DELETE http://localhost:3000/todos/3
HTTP/1.1 404 Not Found
{"error":"There is no to-do with id 3"}
```

The **responses** differ (`204`, then `404`), but the **state of the server** is the same after one call or two: to-do 3 is gone. That's what idempotent means, and it's why a client may safely retry a `DELETE` after a network error.

---

## Step 8: the edges: `405`, `OPTIONS` and CORS

### Wrong method on a real path: `405`

What if someone sends `DELETE /todos` (delete **everything**)? The path exists, but we don't support that method on it. That's not "not found"; it's **`405 Method Not Allowed`**, and HTTP says we must include an **`Allow`** header listing what **is** allowed. At the end of the `/todos` block:

```javascript
    return sendError(res, 405, `${req.method} is not allowed on /todos`, {
      Allow: "GET, HEAD, POST, OPTIONS",
    });
```

and similarly at the end of the `/todos/:id` block, with `GET, HEAD, PUT, PATCH, DELETE, OPTIONS`.

```
$ curl -i -X DELETE http://localhost:3000/todos
HTTP/1.1 405 Method Not Allowed
Allow: GET, HEAD, POST, OPTIONS
{"error":"DELETE is not allowed on /todos"}
```

### `OPTIONS` and the CORS preflight

In Season 2, DevTinder's React app will run on `http://localhost:5173` and call an API on `http://localhost:3000`. Those are different **origins**, so the browser protects the user: before a request like `PATCH` with a JSON body, it sends an **`OPTIONS`** request (the **preflight**, Chapter 11.1) and only continues if the server says yes.

Saying yes takes two things. First, CORS headers on **every** response, set at the top of `handleRequest`:

```javascript
// CORS headers, so a frontend on another origin (like a Vite app) may call us.
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "http://localhost:5173",  // this site may read our responses
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",           // it may send a Content-Type header
};

// inside handleRequest, before any routing:
for (const [name, value] of Object.entries(CORS_HEADERS)) {
  res.setHeader(name, value);   // setHeader now, writeHead later merges them in
}
```

And second, an answer to `OPTIONS` itself, on both paths:

```javascript
    if (req.method === "OPTIONS") {
      res.writeHead(204, { Allow: "GET, HEAD, PUT, PATCH, DELETE, OPTIONS" });
      return res.end();
    }
```

Here's a preflight exactly as a browser would send it:

```
$ curl -i -X OPTIONS http://localhost:3000/todos/1 \
    -H "Origin: http://localhost:5173" -H "Access-Control-Request-Method: PATCH"

HTTP/1.1 204 No Content
Access-Control-Allow-Origin: http://localhost:5173
Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
Access-Control-Allow-Headers: Content-Type
Allow: GET, HEAD, PUT, PATCH, DELETE, OPTIONS
```

The browser reads that, sees `PATCH` is allowed for its origin, and sends the real request. If we hadn't handled `OPTIONS`, the browser would show a CORS error and the `PATCH` would never leave it. (Real CORS has more details, such as cookies and caching the preflight. [Chapter S2 16](../Chapter%20S2%2016%20DevTinder%20UI%20-%20Part%202/README.md#step-3-understanding-and-fixing-cors) covers them.)

> [!IMPORTANT]
> **Pain point 6: CORS, `OPTIONS`, `405`.** Headers on every response, a preflight answer on every path, and an `Allow` list we must keep in sync by hand whenever we add a route. In Express, the `cors` package handles CORS and preflights in one line: `app.use(cors({ origin: "http://localhost:5173" }))`.

---

## Step 9: one safety net for every error

We've been **throwing** `HttpError`s from `readJsonBody` and `validateTodo`. Something has to **catch** them. And there's a far more dangerous kind of error: a real bug, like a typo that reads a property of `undefined`.

Here's the danger. Our handler is an `async` function. If it throws and **nobody catches it**, the Promise it returns is **rejected**, and since Node.js 15, an **unhandled rejection crashes the whole process**. One bad request from one user, and the server is down for **everyone**. (Remember Chapter 10.1: there's one process and one main thread serving all users.)

So we wrap the entire handler in one `try/catch`:

```javascript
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
      res.destroy(); // too late for a clean error response: close the connection
    }
  }
});

server.listen(PORT, () => {
  console.log(`To-do API running at http://localhost:${PORT}/todos`);
});
```

What just happened:

- **Expected errors** (`HttpError`) become their own status codes: `400`, `404`, `413`, `415`.
- **Unexpected errors** are bugs. We log the full details on the server, but send the client only a short **`500`** message. Stack traces reveal file paths and library versions to attackers (Chapter 11.1).
- `res.headersSent` tells us whether the response has already started. If it has, we can't change the status code any more, so the only honest move is to close the connection.
- Most importantly: **no error can escape**, so no request can crash the server.

> [!IMPORTANT]
> **Pain point 7: error handling.** A central `try/catch`, our own error class, the "headers already sent" edge case. Express 5 does most of this for you: an error thrown in any route, even an `async` one, goes to its built-in error handler (a `500`) instead of crashing the process, and you can write your own error-handling middleware ([Chapter S2 05](../Chapter%20S2%2005%20Middlewares%20and%20Error%20Handlers/README.md#error-handling)).

---

## The whole flow in one picture

Here's what our server does with every request, from the moment Node.js calls our function:

```mermaid
flowchart TD
    A["Request arrives:<br/>http.createServer calls our function"] --> B["Set CORS headers,<br/>parse the URL, split the path"]
    B --> C["Gate 1: unknown path?<br/>→ 404 Route not found"]
    C --> D["Gate 2: id is not a positive number?<br/>→ 400 Bad id"]
    D --> E["Gate 3: method is OPTIONS?<br/>→ 204 + Allow (the preflight answer)"]
    E --> F["Gate 4: no to-do with that id?<br/>→ 404 No such to-do"]
    F --> G["Gate 5: method not allowed on this path?<br/>→ 405 + Allow"]
    G --> H["Gate 6 (POST, PUT, PATCH): bad body?<br/>wrong type → 415, too big → 413,<br/>bad JSON or fields → 400"]
    H --> W["Do the work: read, create,<br/>replace, change or delete"]
    W --> OK["200 (read, update) / 201 (create) / 204 (delete)"]
    W -. "an unexpected bug anywhere" .-> E500["catch: log it, send 500"]
```

<details>
<summary><b>Walkthrough:</b> How our plain Node.js server handles a request</summary>

1. **Entry.** Node.js calls our one function with `req` and `res` for every request, whatever the method or path.
2. **Setup.** We add the CORS headers, parse the URL with `new URL`, and split the path into pieces.
3. **Gate 1: known path?** Only `/todos` and `/todos/:id` exist; anything else gets `404 Route not found`. Each gate can **end the request early** with an error, and a request that passes every gate reaches the real work.
4. **Gate 2: valid id?** For `/todos/:id`, something like `abc` can never be an id, so the request is malformed: `400`.
5. **Gate 3: preflight?** An `OPTIONS` request is answered right away with `204`, the `Allow` list and the CORS headers.
6. **Gate 4: does it exist?** For `/todos/:id`, a valid number with no matching to-do gets `404 No such to-do`.
7. **Gate 5: allowed method?** Each path has its own list. Anything else gets `405` with an `Allow` header.
8. **Gate 6: body checks.** `POST`, `PUT` and `PATCH` read the body chunk by chunk and check its type (`415`), size (`413`), JSON syntax and fields (`400`). Our `catch` turns each of these thrown `HttpError`s into its status code.
9. **Do the work** and answer honestly: `200` for reads and updates, `201` + `Location` for a create, `204` for a delete.
10. **Unexpected bugs (dotted arrow).** Any other exception, at any step, is caught by the safety net: it's logged, the client gets a safe `500`, and the server keeps running for everyone else.

</details>

---

## The complete server

Here's everything assembled, exactly as it is in [`Code/server.js`](./Code/server.js). Every piece is one you've already seen in the steps above.

<details>
<summary><b>Show the full <code>server.js</code> (about 200 lines)</b></summary>

```javascript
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
```

</details>

Run it with `npm run dev` (or `node server.js`) and try every route with `curl`, Postman, or the browser for the `GET`s. Every status code from Chapter 11.1's tables that our API uses can be produced with one command:

| Try this | You get |
|---|---|
| `curl -i localhost:3000/todos` | `200` + the list |
| `curl -i "localhost:3000/todos?done=maybe"` | `400` |
| `curl -i localhost:3000/todos -H "Content-Type: application/json" -d '{"title":"Buy milk"}'` | `201` + `Location` |
| `curl -i localhost:3000/todos -d 'title=x'` | `415` |
| `curl -i localhost:3000/todos/abc` | `400` |
| `curl -i localhost:3000/todos/999` | `404` |
| `curl -i -X PATCH localhost:3000/todos/1 -H "Content-Type: application/json" -d '{"done":false}'` | `200` |
| `curl -i -X DELETE localhost:3000/todos/2` | `204` (and `404` the second time) |
| `curl -i -X DELETE localhost:3000/todos` | `405` + `Allow` |
| `curl -i -X OPTIONS localhost:3000/todos/1` | `204` + `Allow` and CORS headers |
| `curl -I localhost:3000/todos/1` | `200`, headers only (`-I` sends a `HEAD`) |

---

## Let's count the pain

Stop and look at what we built. It's a **good** API: correct methods, honest status codes, safe body parsing, validation, CORS, and it can't be crashed by a bad request. You should be proud of it, and you now understand every layer of it.

But look at how the ~200 lines split up:

| What we wrote by hand | Roughly | What Express (or a small package) gives you instead |
|---|---|---|
| 1. Sending JSON: stringify, headers, length | 10 lines | `res.json(data)`, `res.status(201)` |
| 2. Routing: split the path, count pieces, `if` per method | 40 lines | `app.get("/todos/:id", ...)`, `app.post(...)`... |
| 3. Path parameters and query strings | 10 lines | `req.params.id`, `req.query.done` |
| 4. Reading the body: stream, size limit, content type, JSON errors | 25 lines | `app.use(express.json())` → `req.body` |
| 5. Validation | 25 lines | **still your job** (Mongoose and `validator`, [Chapter S2 08](../Chapter%20S2%2008%20Data%20Sanitization%20%26%20Schema%20Validations/README.md)) |
| 6. CORS, `OPTIONS` preflight | 20 lines | `app.use(cors(...))` |
| 7. Catching errors so the process can't crash | 15 lines | Express 5's built-in error handling + error middleware |
| 8. Code that runs for **every** request (CORS headers, logging, checking a login token) | scattered | **middleware**: `app.use(fn)` ([Chapter S2 05](../Chapter%20S2%2005%20Middlewares%20and%20Error%20Handlers/README.md)) |

And it gets worse as the app grows. Ours has 2 paths. DevTinder will have about 15 routes across auth, profile, requests and users. Imagine `handleRequest` with 15 path checks and 40 method checks in one function, and the "is this user logged in?" check copied into every route that needs it. That's the real problem: not that any one piece is hard, but that **the same plumbing has to be written, kept correct, and kept in sync, again and again**.

That's what a **framework** is for. Express is a thin layer **on top of** the `http` module you just used. It doesn't replace anything you learned; it packages the repetitive parts.

### The same API in Express: a preview

Here's most of our API rewritten with Express 5, just so you can see the difference. Don't worry about the details: Season 2 explains every line, starting in [Chapter S2 03](../Chapter%20S2%2003%20Creating%20our%20Express%20server/README.md).

```javascript
// The same to-do API with Express (a preview; Season 2 explains every line)
import express from "express";
import cors from "cors";

const app = express();
app.use(cors({ origin: "http://localhost:5173" })); // CORS + preflight: pain point 6
app.use(express.json({ limit: "1mb" }));           // collect + parse JSON bodies: pain point 4

let todos = [
  { id: 1, title: "Learn how HTTP works", done: true },
  { id: 2, title: "Build an API with plain Node.js", done: false },
];
let nextId = 3;

app.get("/todos", (req, res) => {                  // routing by method + path: pain point 2
  const { done } = req.query;                      // query string, already parsed: pain point 3
  const result = done === undefined ? todos : todos.filter((t) => String(t.done) === done);
  res.json(result);                                // 200 + JSON + headers: pain point 1
});

app.post("/todos", (req, res) => {
  const { title, done = false } = req.body ?? {};  // body, already parsed (undefined if none sent)
  if (typeof title !== "string" || title.trim() === "") {  // validation: still our job!
    return res.status(400).json({ error: "title must be a non-empty string" });
  }
  const todo = { id: nextId++, title: title.trim(), done };
  todos.push(todo);
  res.status(201).location(`/todos/${todo.id}`).json(todo);
});

app.patch("/todos/:id", (req, res) => {
  const todo = todos.find((t) => t.id === Number(req.params.id)); // path parameter, already parsed
  if (!todo) return res.status(404).json({ error: "Not found" });
  if (typeof req.body?.done === "boolean") todo.done = req.body.done;
  res.json(todo);
});

app.delete("/todos/:id", (req, res) => {
  todos = todos.filter((t) => t.id !== Number(req.params.id));
  res.sendStatus(204);
});

app.listen(3000, () => console.log("Express to-do API on http://localhost:3000/todos"));
```

Read it next to our plain version. The **ideas** are identical: same paths, same methods, same status codes, same `201` + `Location`, same `204`. What disappeared is the plumbing. Each route is now a few lines that say only what's **specific** to that route.

Two honest notes, so you know Express isn't magic:

- **Express doesn't send `405` for you.** A `PUT /todos/1` here (we didn't define `app.put`) gets `404 Not Found`, not `405`. If you want `405` and `Allow`, you still add it yourself.
- **Validation is still your job**, as the `if (typeof title !== "string" ...)` shows. A framework moves data around; it can't know your rules.

---

## One problem Express won't fix

Stop the server with `Ctrl + C` and start it again. Then:

```
$ curl localhost:3000/todos
[{"id":1,"title":"Learn how HTTP works","done":true},{"id":2,"title":"Build an API with plain Node.js","done":false}]
```

Every to-do you created is **gone**. Our "database" was an array in the process's memory (the **heap**, from Chapter 08), and when the process ends, its memory goes with it. The same would happen with the Express version, after a crash, a deploy, or a server restart. And if you ran two copies of the server for more traffic, each would have its **own** different array.

Real apps need data that **outlives the process** and can be shared: a **database**. That's exactly where we go next.

---

## Common mistakes

- **Expecting `req.body` to exist** with the plain `http` module. The body is a stream; you collect it yourself.
- **No size limit on the body.** Anyone can send gigabytes and exhaust your memory. Always cap it (`413`).
- **Joining body chunks as strings.** Multi-byte characters can be split between chunks. Collect `Buffer`s and decode once with `Buffer.concat(...).toString()`.
- **Letting `JSON.parse` throw unhandled.** Broken JSON is the client's mistake: answer `400`, don't crash.
- **No `try/catch` around an `async` handler.** One unhandled rejection crashes the whole process, for every user.
- **Responding twice** (forgetting `return` before `sendJson`). The second `res.end()` crashes the server.
- **Comparing `req.url` with `===`** when it includes a query string. Parse it and compare `url.pathname`.
- **Spreading the raw body into your data** (`{ ...body }`). Clients can then set fields like `id`. Pick the allowed fields.
- **A body on a `204`.** It's not allowed; use `200` if you want to send something back.
- **Sending error details (stack traces) to the client.** Log them; send a short message.

---

## Key takeaways

- You can build a complete REST API with only the `http` module: routing, path IDs, query strings, JSON bodies, every method and status code, CORS and error handling.
- With the raw `http` module there's **one function for every request**: routing is `if` statements on `req.method` and the parsed `pathname`.
- The request **body is a stream** of chunks. You must collect it, limit its size, check its type, and parse it safely.
- Use the right codes: `201` + `Location` for creates, `204` for deletes, `400` for malformed input, `404` for missing things, `405` + `Allow` for wrong methods, `413`/`415` for bad bodies, `500` only for bugs.
- `PUT` needs the whole resource; `PATCH` merges in the changes. `DELETE` is idempotent: same state after one call or two.
- An `async` handler without `try/catch` can **crash the whole server**.
- **Express** removes the plumbing (routing, params, query, body parsing, JSON responses, error catching, middleware), but **not** your rules: validation is still your job.
- Data in memory disappears when the process stops. That's why we need a **database**.

---

## Interview questions

<details>
<summary><b>Q1.</b> Why doesn't Node's <code>http</code> module give you <code>req.body</code>?</summary>

Because the request object is a **readable stream**. Node calls your handler as soon as the **headers** are parsed, while the body may still be arriving over the network in chunks. Node doesn't know whether you want to buffer it, stream it to a file, or reject it, so it leaves that to you: collect the chunks (`req.on("data")` or `for await`), enforce a size limit, then decode and parse them. Frameworks like Express do this in body-parsing middleware such as `express.json()`.

</details>

<details>
<summary><b>Q2.</b> How would you implement routing without a framework?</summary>

Use a single request handler. Parse `req.url` with `new URL(req.url, base)`, take `pathname` (without the query string), split it into segments, and match the segments and `req.method` with `if`/`switch` statements (or a lookup table of method + path pattern → handler). Extract IDs from the matching segment yourself, read query values from `url.searchParams`, and fall through to a `404` for unknown paths and a `405` with an `Allow` header for unsupported methods.

</details>

<details>
<summary><b>Q3.</b> What can crash a plain Node.js HTTP server, and how do you prevent it?</summary>

An exception nobody catches: a synchronous throw in the handler, or a **rejected Promise** from an `async` handler (since Node.js 15, unhandled rejections terminate the process). Also writing a response twice (`ERR_STREAM_WRITE_AFTER_END`). Prevent it by wrapping each request in a `try/catch` that turns expected errors into 4xx responses and unexpected ones into a logged `500`, always `return` after responding, and validate inputs like JSON before using them.

</details>

<details>
<summary><b>Q4.</b> When should an API return 405 instead of 404?</summary>

`404 Not Found` means the resource or path doesn't exist. `405 Method Not Allowed` means the path **does** exist, but not with that method, for example `DELETE /todos` when the collection can't be deleted. A `405` response must include an `Allow` header listing the methods the path supports.

</details>

<details>
<summary><b>Q5.</b> Why use Express instead of the <code>http</code> module?</summary>

Express is a thin layer on top of `http` that removes repetitive plumbing: declarative routing by method and path with parameters (`req.params`), parsed query strings (`req.query`), body-parsing middleware (`req.body`), response helpers (`res.json`, `res.status`), a middleware system for cross-cutting concerns like logging, CORS and authentication, and centralized error handling (Express 5 also catches rejected Promises from `async` handlers). It doesn't replace your validation or business rules, and you can always drop down to the underlying `req`/`res`.

</details>

<details>
<summary><b>Q6.</b> Why did we compare <code>String(t.done) === done</code> instead of <code>t.done === done</code>?</summary>

Because query string values are always **strings**: `?done=true` gives `"true"`, not the boolean `true`. `true === "true"` is `false`, so the filter would never match. Either convert the query value to a boolean, or convert the stored value to a string before comparing.

</details>

---

## What's next

Our API forgets everything when it restarts, because the data lives only in memory. In [Chapter 12: Databases SQL and NoSQL](../Chapter%2012%20-%20Databases%20%20SQL%20and%20NoSQL/README.md) you'll learn what databases are, the difference between SQL and NoSQL, and why DevTinder uses MongoDB. Then in Season 2, [Chapter S2 03: Creating our Express server](../Chapter%20S2%2003%20Creating%20our%20Express%20server/README.md) brings in Express, and every pain point from this chapter gets its one-line fix.
