# Chapter S2 04: Routing and Request Handlers

A backend is mostly a collection of **routes**: "when a `POST` arrives at `/signup`, run this code". In this chapter you'll learn every HTTP method you'll use, how to read data from the URL, how Express matches paths (including the changes in Express 5), and how to test your API with Postman.

> [!NOTE]
> **In this chapter you'll learn**
> - the five main HTTP methods and how they map to **CRUD**
> - how to write a route handler for each method
> - **route parameters** (`req.params`) and **query strings** (`req.query`)
> - Express path patterns: what changed between Express 4 and Express 5
> - how to test APIs with **Postman**
>
> **Before you start:** read [Chapter S2 03: Creating our Express server](../Chapter%20S2%2003%20Creating%20our%20Express%20server/README.md). REST basics are in [Chapter S2 02: Features, HLD LLD and Planning](../Chapter%20S2%2002%20Features%2C%20HLD%20%20LLD%20and%20Planning/README.md).

---

## HTTP methods and CRUD

Each HTTP method expresses an **intent**. Together they cover the four **CRUD** operations from [Chapter 13: Creating a database & mongodb](../Chapter%2013%20-%20Creating%20a%20database%20%26%20mongodb/README.md):

| Method | CRUD | Has a body? | Example |
|---|---|---|---|
| `POST` | **C**reate | yes | create an account: `POST /signup` |
| `GET` | **R**ead | no | get a profile: `GET /profile/view` |
| `PUT` | **U**pdate (replace) | yes | replace a whole user: `PUT /users/42` |
| `PATCH` | **U**pdate (partial) | yes | change only the bio: `PATCH /profile/edit` |
| `DELETE` | **D**elete | usually no | delete a user: `DELETE /users/42` |

`PUT` vs `PATCH`, idempotency, and the less common methods (`HEAD`, `OPTIONS`) are explained in [Chapter 11.1: How a Request Travels - HTTP Methods & Status Codes](../Chapter%2011.1%20-%20How%20a%20Request%20Travels%20-%20HTTP%20Methods%20%26%20Status%20Codes/README.md#http-methods-what-do-you-want-to-do). You also built every one of them by hand in [Chapter 11.2](../Chapter%2011.2%20-%20A%20Todo%20API%20with%20Plain%20NodeJs%20-%20Why%20Express/README.md); compare how much shorter they are below.

Express has a function for each method:

```javascript
const express = require("express");
const app = express();

app.get("/user", (req, res) => {
  res.send({ firstName: "Akshay", lastName: "Saini" }); // objects are sent as JSON
});

app.post("/user", (req, res) => {
  // save the user to the database (Season 2 chapters S2-06, S2-07)
  res.send("User saved successfully");
});

app.patch("/user", (req, res) => {
  res.send("User updated");
});

app.delete("/user", (req, res) => {
  res.send("User deleted");
});

app.listen(3000);
```

Same path, four different handlers. Express picks one based on the **method** of the request.

---

## Reading data from the request

A client can send data in three places. You'll use all three in DevTinder:

| Where | Looks like | Read it with | Typical use |
|---|---|---|---|
| **Route parameter** | `/user/42` | `req.params` | identify **which** resource: an ID |
| **Query string** | `/user/feed?page=2&limit=10` | `req.query` | optional filters, sorting, pagination |
| **Body** | JSON sent with POST/PATCH | `req.body` (needs `express.json()`) | the data itself: a signup form |

### Route parameters: `req.params`

A path segment starting with `:` is a **placeholder** that matches any value:

```javascript
app.get("/user/:userId", (req, res) => {
  console.log(req.params);            // { userId: "42" }
  res.send(`You asked for user ${req.params.userId}`);
});

// several parameters
app.get("/user/:userId/:name", (req, res) => {
  console.log(req.params);            // { userId: "42", name: "akshay" }
  res.send(req.params);
});
```

> [!NOTE]
> Parameter values are always **strings**: `"42"`, not `42`. Convert them when you need a number: `Number(req.params.userId)`.

You'll use this pattern in DevTinder's `POST /request/send/:status/:toUserId` ([Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md)).

### Query strings: `req.query`

Everything after `?` in the URL is the **query string**: `key=value` pairs joined with `&`. Express parses it for you:

```javascript
// GET /user/feed?page=2&limit=10
app.get("/user/feed", (req, res) => {
  console.log(req.query);             // { page: "2", limit: "10" }  ← strings again
  res.send(req.query);
});
```

Query parameters don't change which route matches: `/user/feed` and `/user/feed?page=2` both reach the same handler. You'll use them for pagination in [Chapter S2 14: Building Feed API and Pagination](../Chapter%20S2%2014%20Building%20Feed%20API%20and%20Pagination/README.md).

### The request body: `req.body`

The body arrives as raw text, in pieces. Express parses JSON bodies once you add its built-in middleware:

```javascript
app.use(express.json()); // put this BEFORE your routes

app.post("/signup", (req, res) => {
  console.log(req.body); // { firstName: "Akshay", emailId: "akshay@example.com", ... }
  res.send("Received!");
});
```

Without `express.json()`, `req.body` is `undefined`. Middleware is the topic of [Chapter S2 05: Middlewares and Error Handlers](../Chapter%20S2%2005%20Middlewares%20and%20Error%20Handlers/README.md); using `req.body` with a database comes in [Chapter S2 07: Diving into APIs](../Chapter%20S2%2007%20Diving%20into%20APIs/README.md).

---

## Path patterns: Express 4 vs Express 5

The lectures show special characters in route paths. These are **Express 4** features. Since **Express 5** (what `npm install express` gives you today) uses a stricter path syntax, it's worth seeing both:

| Pattern | In Express 4 | In Express 5 |
|---|---|---|
| `/ab+c` | `+` = one or more `b`: matches `/abc`, `/abbbc` | **crashes at startup**: `Unexpected + at index 3` |
| `/ab?c` | `?` = `b` is optional: matches `/abc`, `/ac` | **crashes at startup**: `Unexpected ? at index 3` |
| `/a*cd` | `*` = anything in between: `/acd`, `/abcd`, `/axyzcd` | no error, but now means **`/a` + a wildcard named `cd`**: it matches `/abc` and `/a/b/c` too |
| `/ab(cd)?e` | groups | **crashes at startup** |
| `/user/:userId` | parameter | parameter, unchanged ✅ |
| `/a/` (a real RegExp) | any path containing `a` | same ✅ |

The Express 5 way to write these:

```javascript
// optional part: wrap it in braces
app.get("/ab{c}", handler);            // matches /ab and /abc
app.get("/user{/:id}", handler);       // /user and /user/42 (id is optional)

// wildcard: must have a name, and comes back as an ARRAY of path segments
app.get("/files/*filepath", (req, res) => {
  console.log(req.params.filepath);    // /files/a/b.txt → ["a", "b.txt"]
  res.send("ok");
});

// need +, ? or * semantics? use a real regular expression
app.get(/^\/ab+c$/, handler);          // /abc, /abbc, /abbbc...
```

In practice, real APIs rarely need these patterns: plain paths and `:params` cover almost everything.

> [!TIP]
> If you follow the lectures with Express 4 (`npm install express@4`), the original patterns work. If you're on Express 5 and your server crashes at startup with `TypeError: Unexpected ...`, a route path with `+`, `?`, `(` or `)` is the reason.

---

## Multiple handlers for one route

You can pass **more than one** function to a route. Each one calls `next()` to hand over to the next. This is the first glimpse of **middleware**, covered fully in [Chapter S2 05: Middlewares and Error Handlers](../Chapter%20S2%2005%20Middlewares%20and%20Error%20Handlers/README.md):

```javascript
app.get(
  "/user",
  (req, res, next) => {
    console.log("Handler 1");
    next();                       // pass control to the next function
  },
  (req, res) => {
    console.log("Handler 2");
    res.send("Response from handler 2");
  }
);
```

---

## Testing APIs with Postman

A browser address bar can only send **GET** requests. To test POST, PATCH and DELETE, use an API client:

- **[Postman](https://www.postman.com/downloads/)**: the most popular
- alternatives: Thunder Client (a VS Code extension), Insomnia, or `curl` in the terminal

Testing a request in Postman:

1. Create a new request; choose the **method** (POST) and enter the URL (`http://localhost:3000/signup`).
2. For a body: **Body → raw → JSON**, then type the JSON (shown below the list). Choosing **JSON** also sets the `Content-Type: application/json` header, which `express.json()` needs.
3. Click **Send** and read the **status code**, **headers** and **body** of the response.
4. Save requests into a **collection** to reuse them later.

The JSON body for step 2:

```json
{ "firstName": "Akshay", "emailId": "akshay@example.com" }
```

The same request with `curl`:

```bash
curl -X POST http://localhost:3000/signup \
  -H "Content-Type: application/json" \
  -d '{"firstName":"Akshay","emailId":"akshay@example.com"}'
```

---

## Common mistakes

- **Using `app.use` for endpoints**: it answers every method and every sub-path ([Chapter S2 03: Creating our Express server](../Chapter%20S2%2003%20Creating%20our%20Express%20server/README.md)).
- **Treating params as numbers**: `req.params.id === 42` is always false; it's the string `"42"`.
- **Sending a body with GET**: many clients and proxies drop it. Use params or a query string.
- **Forgetting `express.json()`**, or putting it **after** the routes: `req.body` is `undefined`.
- **Express 4 path patterns on Express 5**: the server crashes on startup.

---

## Key takeaways

- **POST** creates, **GET** reads, **PUT** replaces, **PATCH** partially updates, **DELETE** deletes.
- `app.get/post/patch/put/delete(path, handler)` routes by **method and path**.
- Data comes from **`req.params`** (`/user/:id`), **`req.query`** (`?page=2`) and **`req.body`** (needs `express.json()`). Params and query values are **strings**.
- Express 5 removed `+`, `?`, `()` in string paths; use `{optional}`, named wildcards (`/*name`) or real regular expressions.
- Test non-GET routes with **Postman** (or curl).

---

## Interview questions

<details>
<summary><b>Q1.</b> What is the difference between <code>req.params</code>, <code>req.query</code> and <code>req.body</code>?</summary>

`req.params` holds **route parameters** from the path (`/user/:id` → `{ id: "42" }`), used to identify a resource. `req.query` holds the parsed **query string** (`?page=2` → `{ page: "2" }`), used for optional filters and pagination. `req.body` holds the parsed **request body** (JSON from POST/PUT/PATCH), which requires body-parsing middleware like `express.json()`.

</details>

<details>
<summary><b>Q2.</b> What is routing in Express?</summary>

Routing decides which code handles a request, based on its **HTTP method** and **path**. In Express you define routes with `app.METHOD(path, ...handlers)` (or on a `Router`), and Express runs the first matching route's handlers in the order they were defined.

</details>

<details>
<summary><b>Q3.</b> What changed about route paths in Express 5?</summary>

Express 5 upgraded its path-matching library: the characters `?`, `+`, `*`, `(` and `)` are no longer special in string paths; using `?`, `+`, `(` or `)` throws an error at startup. Wildcards must be named (`/*splat`) and their value is an array of segments, and optional parts use braces (`/user{/:id}`). Regular expression routes still work. Express 5 also forwards rejected promises from async handlers to the error handler automatically.

</details>

<details>
<summary><b>Q4.</b> How do you handle a route that should work for every HTTP method?</summary>

Use `app.all(path, handler)` for an exact path, or `app.use(path, fn)` to also cover all sub-paths (typically for middleware). For example `app.all("/secret", ...)` runs for GET, POST, DELETE... on `/secret` only.

</details>

<details>
<summary><b>Q5.</b> What is Postman used for?</summary>

Postman is an API client for building and sending HTTP requests with any method, headers, query parameters and body, and inspecting the responses (status, headers, body, timing). Teams use it to test and debug APIs, save requests in collections, use environment variables (like a base URL), and write automated tests.

</details>

<details>
<summary><b>Q6.</b> Why are route parameters always strings?</summary>

They come from the URL, which is just text. Express doesn't know whether `42` is meant as a number, an ID or a name. Convert explicitly (`Number(req.params.id)`), and validate the value before using it, for example check that an ID is a valid MongoDB ObjectId.

</details>

---

## What's next

You've used `next()` to chain two handlers. In [Chapter S2 05: Middlewares and Error Handlers](../Chapter%20S2%2005%20Middlewares%20and%20Error%20Handlers/README.md) you'll learn the full idea behind it: **middleware**, the most important concept in Express, plus error handling and HTTP status codes.
