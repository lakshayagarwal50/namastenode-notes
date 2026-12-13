# Chapter S2 05: Middlewares and Error Handlers

**Middleware** is the single most important idea in Express. Logging, reading JSON bodies, checking who's logged in, handling errors: all of it is middleware. This chapter explains how a request flows through middleware, how `next()` works, how to handle errors properly, and what every common HTTP status code means.

> [!NOTE]
> **In this chapter you'll learn**
> - what middleware is, and how `next()` passes a request along
> - application-level, router-level, built-in, third-party and error-handling middleware
> - how to write an **auth middleware** that protects routes
> - `app.use()` vs `app.all()`
> - how **error-handling middleware** works, and how async errors differ in Express 4 and 5
> - the HTTP **status codes** you'll use every day
>
> **Before you start:** read [Chapter S2 04: Routing and Request handlers](../Chapter%20S2%2004%20Routing%20and%20Request%20handlers/README.md). Code: [DevTinder backend repository](https://github.com/akshadjaiswal/devTinder-backend).

---

## What is middleware?

A **middleware** is a function that runs **between** the request arriving and the response being sent. It gets three arguments:

```javascript
function myMiddleware(req, res, next) {
  // 1. look at or change req / res
  // 2. then EITHER send a response, OR call next() to continue
}
```

Think of **airport security**. Before you reach the gate (the route handler), you pass through several checkpoints in order: ticket check, ID check, baggage scan. Each checkpoint either **lets you through** (`next()`) or **stops you** (sends a response, like "401 Unauthorized"). The gate never sees passengers who were stopped.

A middleware can:

- run any code (log the request, measure time)
- **change** `req` or `res` (add `req.user` after checking a token)
- **end** the request by sending a response
- call **`next()`** to pass control to the next middleware or route handler

Route handlers are middleware too: they're simply the last function in the chain, the one that sends the response.

---

## How `next()` works

```javascript
app.get(
  "/user",
  (req, res, next) => {
    console.log("Handler 1");
    next();                                  // go to the next function
  },
  (req, res, next) => {
    console.log("Handler 2");
    res.send("Response from handler 2");     // send the response: the chain ends here
  }
);
```

Express keeps all the matching middleware and handlers in a **stack**, in the order you registered them. It runs the first one and moves to the next one **only when `next()` is called**. Nothing runs automatically.

Every middleware must do **exactly one** of two things:

| What it does | Result |
|---|---|
| calls `next()` | the request continues down the chain |
| sends a response (`res.send`, `res.json`, `res.status(...).send`) | the chain stops; the client gets the response |
| **neither** | ❌ the request **hangs**: the client waits until it times out |
| **both** | ❌ a later handler tries to respond again: `Error [ERR_HTTP_HEADERS_SENT]: Cannot set headers after they are sent to the client` |

```javascript
// ❌ Responds AND calls next()
app.get("/user", (req, res, next) => {
  res.send("Response 1");
  next();
}, (req, res) => {
  res.send("Response 2");   // ERR_HTTP_HEADERS_SENT
});
```

### Skipping the rest of a route: `next("route")`

Calling `next("route")` skips the remaining handlers **of the current route** and jumps to the next route that matches:

```javascript
app.get("/skip", (req, res, next) => {
  console.log("Handler A runs");
  next("route");                              // skip handler B
}, (req, res) => {
  res.send("Handler B (skipped)");
});

app.get("/skip", (req, res) => {
  res.send("Next matching route");            // this one answers
});
```

`next("route")` only works in `app.get/post/...` and `router.get/post/...`, not in `app.use()`.

---

## Types of middleware

| Type | How it's added | Example |
|---|---|---|
| **Application-level** | `app.use(fn)` or `app.use("/path", fn)` | a logger for every request |
| **Route-level** | as extra arguments to one route | `app.get("/profile", userAuth, handler)` |
| **Router-level** | `router.use(fn)` on an `express.Router()` | middleware for one group of routes ([Chapter S2 11: Diving into the APIs and Express router](../Chapter%20S2%2011%20Diving%20into%20the%20APIs%20and%20Express%20router/README.md)) |
| **Built-in** | comes with Express | `express.json()`, `express.static("public")` |
| **Third-party** | installed from npm | `cookie-parser` ([Chapter S2 10: Authentication, JWT & Cookies](../Chapter%20S2%2010%20Authentication%2C%20JWT%20%26%20Cookies/README.md)), `cors` ([Chapter S2 16: DevTinder UI - Part 2](../Chapter%20S2%2016%20DevTinder%20UI%20-%20Part%202/README.md)) |
| **Error-handling** | four parameters `(err, req, res, next)` | the global error handler below |

### A logger for every request

```javascript
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  next();
});
```

Because it's registered **first** with no path, it runs for every request.

### Protecting routes: an auth middleware

The course's first real middleware checks whether the caller is an admin. Here's the idea with a hardcoded token (in [Chapter S2 10: Authentication, JWT & Cookies](../Chapter%20S2%2010%20Authentication%2C%20JWT%20%26%20Cookies/README.md) you'll replace this with real JWT verification):

```javascript
// middlewares/auth.js
const adminAuth = (req, res, next) => {
  const token = "xyz";                     // pretend we read this from the request
  const isAdmin = token === "xyz";
  if (!isAdmin) {
    return res.status(401).send("Unauthorized");   // stop here
  }
  next();                                          // allowed: continue
};

module.exports = { adminAuth };
```

```javascript
// app.js
const { adminAuth } = require("./middlewares/auth");

app.use("/admin", adminAuth);       // runs for EVERY /admin/... route

app.get("/admin/getAllData", (req, res) => res.send("All data"));
app.delete("/admin/deleteUser", (req, res) => res.send("User deleted"));

app.get("/user/data", userAuth, (req, res) => {   // route-level: just this one route
  res.send("User data");
});
```

Writing the check **once** as middleware, instead of copying it into every route, is the whole point.

```mermaid
flowchart LR
    R(["Request"]) --> M1["Logger<br/>app.use(...)"]
    M1 -- "next()" --> M2{"Auth middleware<br/>app.use('/admin')"}
    M2 -- "not authorized:<br/>res.status(401)" --> X(["Response sent,<br/>chain stops"])
    M2 -- "next()" --> H["Route handler<br/>app.get('/admin/getAllData')"]
    H -- "res.send()" --> OK(["200 Response"])
    H -- "throw / next(err)" --> E["Error handler<br/>(err, req, res, next)"]
    M1 -- "next(err)" --> E
    E --> ER(["500 Response"])
```

<details>
<summary><b>Walkthrough:</b> A request passing through Express middleware</summary>

1. **Request arrives.** Express builds `req` and `res` and starts at the **top of the middleware stack**, in the order you registered things.
2. **Logger (`app.use`).** Runs for every request, logs the method and URL, then calls `next()` to pass control on. Without `next()` the request would stop here.
3. **Auth middleware (`app.use('/admin')`).** Runs only for paths starting with `/admin`. It **decides**: if the user isn't authorized it sends `401` and **does not call `next()`**, so the chain stops.
4. **Authorized → `next()`.** Control moves to the route handler that matches the method and path exactly (`GET /admin/getAllData`).
5. **Route handler.** Does the real work and sends the response with `res.send()`. One response per request, no more.
6. **Something goes wrong.** If any middleware or handler throws or calls `next(err)`, Express **skips all normal middleware** and jumps straight to the **error handler**, the one with four parameters `(err, req, res, next)`.
7. **Error handler.** Logs the error and sends a friendly `500` response instead of crashing or leaking a stack trace.

</details>

---

## `app.use()` vs `app.all()`

Both run for **every HTTP method**. The difference is **path matching**:

| Request | `app.use("/user", fn)` | `app.all("/user", fn)` |
|---|---|---|
| `GET /user` | runs | runs |
| `POST /user` | runs | runs |
| `GET /user/42/photos` | **runs** (starts with `/user`) | does **not** run (exact path only) |
| `GET /users` | does not run (`/users` isn't the segment `/user`) | does not run |

Also, inside `app.use("/user", fn)`, Express **strips** the mount path: `req.url` is `/42/photos`, while `req.originalUrl` keeps the full `/user/42/photos`.

Use `app.use` for **middleware** and for mounting routers; use `app.all` when one exact route should accept every method.

---

## Error handling

### Error-handling middleware

An **error-handling middleware** has **four** parameters:

```javascript
app.use((err, req, res, next) => {
  console.error(err);                                   // log the details for yourself
  res.status(500).send("Something went wrong");         // send a safe message to the client
});
```

- Express recognises it by the **number of parameters** (four). The name `err` doesn't matter, but the count does. If you write `(err, req, res)` with only three, Express treats it as a **normal** middleware and your error handler **never runs** (we tested this: Express skips it and uses the next four-parameter handler).
- Register it **after** all routes, at the very bottom, so errors from everything above reach it.
- When an error happens, Express **skips all normal middleware** and jumps straight to the next error handler.

### How errors reach the error handler

| How the error happens | Express 4 | Express 5 |
|---|---|---|
| `throw` in a **synchronous** handler | caught ✅ | caught ✅ |
| `next(err)` | caught ✅ | caught ✅ |
| `throw` / rejected Promise in an **`async`** handler | ❌ **not caught**: the request hangs and Node logs an `unhandledRejection` | caught ✅ |

We tested this table on Express 4.22 and Express 5.3. On Express 4, wrap async code yourself:

```javascript
app.get("/getUserData", async (req, res, next) => {
  try {
    const user = await User.findOne({ emailId: req.query.emailId });
    res.send(user);
  } catch (err) {
    next(err);                     // hand the error to the error handler
  }
});
```

In Season 2 you'll also see `try/catch` blocks that **send the error response themselves** (`res.status(400).send("ERROR: " + err.message)`). That works on both versions and keeps each route's error message specific.

### A 404 handler for unknown routes

If no route matches, Express sends a basic `Cannot GET /something` page. To send your own, add a normal middleware **after all routes** (and before the error handler):

```javascript
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});
```

> [!CAUTION]
> Never send `err.stack` or raw database errors to the client in production. They reveal file paths, library versions and query details that help attackers. Log them on the server; send the user a short, safe message.

---

## HTTP status codes

A **status code** is a three-digit number in every response that tells the client what happened. The first digit gives the category:

| Range | Category | Meaning |
|---|---|---|
| **1xx** | Informational | request received, continuing (rarely seen directly) |
| **2xx** | Success | it worked |
| **3xx** | Redirection | look somewhere else |
| **4xx** | Client error | **the request** is wrong |
| **5xx** | Server error | **the server** failed |

The ones you'll use most:

| Code | Name | When to use it |
|---|---|---|
| **200** | OK | general success (GET, PATCH, login) |
| **201** | Created | a new resource was created (signup, sending a request) |
| **202** | Accepted | accepted, but the work happens later in the background (sending an email, processing an upload) |
| **204** | No Content | success with no body (some deletes) |
| **301** / **302** | Moved Permanently / Found | redirects: permanent vs temporary |
| **304** | Not Modified | the client's cached copy is still valid |
| **400** | Bad Request | invalid input: missing fields, wrong format, validation failed |
| **401** | Unauthorized | **not logged in**: missing, invalid or expired token |
| **403** | Forbidden | logged in, but **not allowed** to do this |
| **404** | Not Found | the resource or route doesn't exist |
| **409** | Conflict | the request conflicts with current data (duplicate email or connection request) |
| **429** | Too Many Requests | rate limit exceeded |
| **500** | Internal Server Error | an unexpected bug or crash on the server |
| **502** | Bad Gateway | a proxy (like Nginx) got a bad response from the app behind it ([Chapter S3 02: Nginx and Backend Node App Development](../Chapter%20S3%2002%20Nginx%20and%20Backend%20Node%20App%20Development/README.md)) |
| **503** | Service Unavailable | the server is overloaded or down for maintenance |

Each of these, with examples and a flowchart for picking the right one, is explained in [Chapter 11.1: How a Request Travels - HTTP Methods & Status Codes](../Chapter%2011.1%20-%20How%20a%20Request%20Travels%20-%20HTTP%20Methods%20%26%20Status%20Codes/README.md#status-codes-what-happened).

The **401 vs 403** difference is a favourite interview question: **401 = "who are you?"**, **403 = "I know who you are, and you can't do this."**

Setting a status in Express:

```javascript
res.status(201).json({ message: "User created" });
res.status(400).send("Invalid email");
res.sendStatus(204);   // status with its default text, no body
```

---

## Common mistakes

- **Forgetting `next()`** in a middleware that doesn't respond: the request hangs.
- **Responding and calling `next()`**: `ERR_HTTP_HEADERS_SENT`.
- **Error handler with three parameters**: it's never treated as an error handler.
- **Error handler registered before the routes**: errors from routes below it never reach it.
- **Unhandled errors in `async` handlers on Express 4**: requests hang.
- **Always answering 200**, even for errors: the frontend can't tell success from failure.

---

## Key takeaways

- **Middleware** = `(req, res, next)`: it runs in order, and must either **respond** or call **`next()`**, never both, never neither.
- Middleware types: application, route, router, built-in (`express.json`), third-party, and error-handling.
- Put shared logic like **auth checks** in middleware instead of repeating it in every route.
- `app.use(path)` matches all methods **and sub-paths**; `app.all(path)` matches all methods on the **exact** path.
- **Error handlers** have **four parameters** and go **last**. Express 5 catches async errors; Express 4 needs `try/catch` + `next(err)`.
- Use the right **status codes**: 400 bad input, 401 not logged in, 403 not allowed, 404 not found, 500 server bug.

---

## Interview questions

<details>
<summary><b>Q1.</b> What is middleware in Express?</summary>

Middleware is a function with the signature `(req, res, next)` that runs during the request–response cycle. It can execute code, modify `req` and `res`, end the cycle by sending a response, or pass control to the next middleware with `next()`. Express runs middleware in the order it's registered. Examples: `express.json()`, a logger, an authentication check.

</details>

<details>
<summary><b>Q2.</b> What happens if a middleware neither calls <code>next()</code> nor sends a response?</summary>

The request **hangs**. Express waits for the middleware to finish the request or pass it on, so the client keeps waiting until it times out. No later middleware or route runs.

</details>

<details>
<summary><b>Q3.</b> How does Express know a middleware is an error handler?</summary>

By its **arity**: it must declare exactly **four** parameters, `(err, req, res, next)`. Express checks the function's `length`. A function with three parameters is treated as normal middleware, even if the first one is named `err`. Error handlers are registered after all routes.

</details>

<details>
<summary><b>Q4.</b> How do you handle errors in async route handlers?</summary>

In **Express 5**, a rejected promise or `throw` inside an `async` handler is passed to the error handler automatically. In **Express 4**, it isn't: the request hangs. Wrap the code in `try/catch` and call `next(err)`, or use a small wrapper like `const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);`.

</details>

<details>
<summary><b>Q5.</b> What is the difference between <code>app.use()</code> and <code>app.all()</code>?</summary>

Both run for all HTTP methods. `app.use(path)` also matches every **sub-path** (`/user` matches `/user/42`) and strips the mount path from `req.url`, so it's used for middleware and routers. `app.all(path)` matches the **exact** path only, like a normal route.

</details>

<details>
<summary><b>Q6.</b> What is the difference between status codes 401 and 403?</summary>

**401 Unauthorized** means the client is **not authenticated**: no credentials, or invalid or expired ones. Logging in may fix it. **403 Forbidden** means the client **is authenticated but lacks permission** for this action; logging in again won't help.

</details>

<details>
<summary><b>Q7.</b> What are the types of middleware in Express?</summary>

**Application-level** (`app.use`), **router-level** (`router.use`), **route-level** (passed to a single route), **built-in** (`express.json`, `express.urlencoded`, `express.static`), **third-party** (`cors`, `cookie-parser`, `helmet`, `morgan`) and **error-handling** middleware (four parameters).

</details>

<details>
<summary><b>Q8.</b> What does "Cannot set headers after they are sent to the client" mean?</summary>

It's `ERR_HTTP_HEADERS_SENT`: the code tried to send a second response (or set a header) after the response was already sent. Common causes: calling `res.send` twice, responding **and** calling `next()`, or missing a `return` after an early `res.status(400).send(...)` inside an `if`.

</details>

---

## What's next

Your routes don't store anything yet. In [Chapter S2 06: Database, Schema, Models & Mongoose](../Chapter%20S2%2006%20Database%2C%20Schema%2C%20Models%20%26%20Mongoose/README.md) you'll connect the app to MongoDB with **Mongoose**, define a **schema** and **model** for users, and save your first document.
