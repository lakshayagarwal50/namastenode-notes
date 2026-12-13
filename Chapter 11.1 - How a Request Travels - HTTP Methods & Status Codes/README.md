# Chapter 11.1: How a Request Travels: HTTP Methods & Status Codes

In [Chapter 11: Creating the Server](../Chapter%2011%20-%20Creating%20the%20Server/README.md) you built a server and met IP addresses, ports and HTTP messages for the first time. This chapter slows down and follows **one request** all the way from your browser to a server and back, with just enough networking to understand every step. Then it teaches you the **language** client and server speak: the HTTP **methods** (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS`...), **query strings**, and the **status codes** (`200`, `201`, `202`, `204`, the 300s, 400s and 500s). Every API you build in Season 2 is made of exactly these pieces.

> [!NOTE]
> **In this chapter you'll learn**
> - the client-server model, and the three tiers of an app like DevTinder
> - the parts of a URL, and which parts reach the server
> - the journey of a request: DNS, IP, ports, TCP, TLS, HTTP, and back
> - every HTTP method you'll use, and what **safe** and **idempotent** mean
> - the four places a request can carry data: path, query string, headers, body
> - status codes, family by family, and how to choose the right one
> - how to watch real requests with `curl` and the browser's DevTools
>
> **Before you start:** read [Chapter 11: Creating the Server](../Chapter%2011%20-%20Creating%20the%20Server/README.md) (IP, ports, the `http` module). [Chapter 10.1: NodeJs Internals - The Full Picture](../Chapter%2010.1%20-%20NodeJs%20Internals%20-%20The%20Full%20Picture/README.md) shows what happens to the request **inside** Node.js; this chapter covers everything **outside** it.

---

## Where we are

So far you've looked at the server from the inside. You know that when a request arrives, the kernel tells libuv, llhttp parses the text, and your handler runs with `req` and `res`. In Chapter 11 you wrote handlers that check `req.method` and `req.url` and answer with `res.writeHead(200, ...)`.

But a lot of questions are still open:

- How did the browser even **find** your server? It only knew a name like `devtinder.com`.
- What's actually inside that `GET` or `POST`? Why are there so many methods, and when do you use which?
- What do `200`, `201`, `204`, `404` and `500` really mean, and who decides which one to send?

That's this chapter. We'll use one running example the whole way: a small **to-do list API**. You'll build it for real in the next chapter, [Chapter 11.2](../Chapter%2011.2%20-%20A%20Todo%20API%20with%20Plain%20NodeJs%20-%20Why%20Express/README.md), so everything here is something you'll use straight away.

---

## Clients and servers: who talks to whom

Let's start with the shape of every conversation on the web, which you first met in [Chapter 02](../Chapter%2002%20JS%20on%20the%20Server/README.md#what-is-a-server).

A **client** is any program that **asks**. A **server** is a program that **answers**. The client always speaks first: a server never calls a browser out of nowhere (WebSockets, which you met in Chapter 11, are the exception, and even they start with a normal request).

Clients come in many shapes:

- a **browser** loading a page, or a React app calling your API with `fetch`
- a **mobile app**
- a tool like **Postman** or **`curl`**, which you'll use to test your APIs
- **another server**: your Node.js app is a client when it talks to MongoDB, or to a payment API

That last point is important: "client" and "server" are **roles in a conversation**, not types of machine. The same Node.js process is a server to the browser and a client to the database.

### The three tiers of an app like DevTinder

A typical web app has three tiers, each talking only to its neighbour:

```mermaid
flowchart TD
    U["User"] --> FE["1. Frontend (React app)<br/>runs in the user's browser"]
    FE -- "HTTP request: GET /user/feed" --> BE["2. Backend (Node.js + Express)<br/>runs on your server"]
    BE -- "database query" --> DB[("3. Database (MongoDB)")]
    DB -- "documents" --> BE
    BE -- "HTTP response: 200 + JSON" --> FE
    FE --> U
```

<details>
<summary><b>Walkthrough:</b> The three tiers of a web app</summary>

1. **The user** clicks something in the browser.
2. **The frontend** (the React app you'll build from [Chapter S2 15](../Chapter%20S2%2015%20DevTinder%20UI%20-%20Part%201/README.md)) runs in the browser. It can't read the database itself, so it sends an **HTTP request** to the backend.
3. **The backend** (your Node.js server) checks who the user is, applies the rules, and asks the **database** for data. Here the backend is the **client** of the database.
4. **The database** returns the data.
5. **The backend** turns it into an **HTTP response**, usually JSON, with a status code.
6. **The frontend** shows it to the user.

</details>

Why not let the browser talk to the database directly? Because the browser is in the **user's** hands. Anyone can open DevTools and send any request they like. The backend is the gatekeeper: it's the only place where you can safely check passwords, permissions and rules. Remember that sentence; it comes back in every Season 2 chapter.

---

## The parts of a URL

Every request starts with a URL. Let's take one apart:

```
https://api.devtinder.com:443/todos/42?done=true&limit=10#comments
└─┬─┘   └──────┬───────┘ └┬┘└───┬───┘ └──────┬──────────┘ └───┬───┘
scheme       host        port  path      query string        fragment
```

| Part | Example | What it's for |
|---|---|---|
| **Scheme** | `https` | which protocol to speak: `http`, or `https` (HTTP inside an encrypted TLS connection) |
| **Host** | `api.devtinder.com` | **which machine**. A name that DNS turns into an IP address |
| **Port** | `443` | **which program** on that machine. Usually left out: `http` means 80, `https` means 443 |
| **Path** | `/todos/42` | **which thing** on the server: the resource |
| **Query string** | `?done=true&limit=10` | **extra options**: filters, sorting, pages. `key=value` pairs joined with `&` |
| **Fragment** | `#comments` | a spot **inside the page**. The browser keeps it; it is **never sent to the server** |

So when your Node.js server receives this request, `req.url` is `/todos/42?done=true&limit=10`: the path plus the query string. The scheme, host and port got the request to your program; the fragment never left the browser.

### Query strings, a closer look

The query string is how a client says "the same thing, but with options". `/todos` and `/todos?done=true` ask for the **same resource** (the to-do list), but the second one asks for only the finished items.

A few rules that trip people up:

- **Everything is text.** `?limit=10` gives you the string `"10"`, not the number `10`. Convert it yourself.
- **Special characters are encoded.** A space becomes `%20` (or `+`), `&` becomes `%26`. So `?title=buy%20milk` means `title = "buy milk"`. This is called **URL encoding** or **percent-encoding**.
- **A key can appear more than once**: `?tag=work&tag=urgent`. Decide how your server handles that.
- **Don't put secrets in the query string.** URLs end up in browser history, server logs and analytics tools. Passwords and tokens go in the body or a header.

In plain Node.js, you read it with the built-in `URL` class:

```javascript
// req.url is "/todos?done=true&limit=10"
const url = new URL(req.url, "http://localhost"); // a base is needed because req.url has no host
console.log(url.pathname);                    // "/todos"
console.log(url.searchParams.get("done"));    // "true"   ← a string!
console.log(url.searchParams.get("limit"));   // "10"     ← also a string
console.log(url.searchParams.get("missing")); // null
```

What just happened: `new URL` splits the URL into its parts. `pathname` is the path without the query string, which is what you should compare in your routing. `searchParams.get` reads one query value, always as a string, or `null` if it's not there. Express will do this for you as `req.query` ([Chapter S2 04](../Chapter%20S2%2004%20Routing%20and%20Request%20handlers/README.md#query-strings-reqquery)).

---

## The journey of a request

Now the big one. You type `https://devtinder.com/feed` and press Enter. What happens between that moment and the page appearing?

This is the most famous interview question in web development, and you already know half the answer from Chapter 10.1 (what happens inside the server). Here's the other half. We'll go through it slowly: **Steps** first, then the same journey as a sequence diagram.

<!-- tabs -->
<!-- tab: Steps -->

### The journey, step by step

```mermaid
flowchart TD
    A["1. Browser reads the URL:<br/>scheme https, host devtinder.com, path /feed"] --> B["2. DNS: 'what is the IP of devtinder.com?'<br/>answer: 13.233.45.10"]
    B --> C["3. TCP: open a connection to 13.233.45.10, port 443<br/>(three-message handshake)"]
    C --> D["4. TLS: agree on encryption keys,<br/>check the server's certificate"]
    D --> E["5. HTTP: send 'GET /feed HTTP/1.1' + headers"]
    E --> F["6. The internet: packets hop from router to router"]
    F --> G["7. Server: kernel, libuv, llhttp,<br/>then YOUR handler runs"]
    G --> H["8. Response: '200 OK' + headers + body,<br/>back over the same connection"]
    H --> I["9. Browser: reads the status, renders the HTML,<br/>requests CSS, JS, images (reusing the connection)"]
```

<details>
<summary><b>Walkthrough:</b> From typing a URL to seeing the page</summary>

1. **Read the URL.** The browser splits it: `https` means "use HTTP over TLS on port 443", the host is `devtinder.com`, the path is `/feed`.
2. **DNS.** Computers connect to **IP addresses**, not names. The browser asks DNS (the internet's phone book) for the IP of `devtinder.com`. It checks its own cache first, then the operating system's, then asks a DNS **resolver** (usually run by your internet provider, or one like `8.8.8.8`), which finds the answer and remembers it for a while. You'll set up DNS for a real domain in [Chapter S3 03](../Chapter%20S3%2003%20Adding%20a%20custom%20Domain%20name/README.md).
3. **TCP connection.** The browser opens a **TCP** connection to that IP on port 443. TCP starts with a three-message **handshake** (SYN, SYN-ACK, ACK). From now on, TCP guarantees the bytes arrive **complete and in order**.
4. **TLS handshake.** Because it's `https`, the two sides agree on encryption keys, and the server proves it really is `devtinder.com` with a **certificate**. From now on nobody in between can read or change the data.
5. **HTTP request.** Finally, the actual request: a few lines of text like `GET /feed HTTP/1.1`, then headers like `Host` and `Cookie`.
6. **Across the internet.** The data is cut into small **packets**. Each one carries the destination IP address and hops from **router** to router (your Wi-Fi router, your provider, the internet backbone, the data centre) until it reaches the server.
7. **On the server.** This is Chapter 10.1: the kernel gets the bytes, epoll wakes libuv, llhttp parses the request, and your handler runs.
8. **The response** goes back over the **same** connection: a status line like `HTTP/1.1 200 OK`, headers, and a body (HTML, JSON, an image).
9. **The browser** checks the status code, reads the body, and renders the page. The HTML mentions CSS, JavaScript and images, so the browser sends more requests, **reusing** the open connection (keep-alive), so steps 2 to 4 aren't repeated.

</details>

<!-- tab: Sequence diagram -->

### The journey as a sequence diagram

```mermaid
sequenceDiagram
    participant B as Browser
    participant D as DNS resolver
    participant S as Server (devtinder.com)
    B->>D: What is the IP of devtinder.com?
    D-->>B: 13.233.45.10
    B->>S: TCP SYN (port 443)
    S-->>B: SYN-ACK
    B->>S: ACK (connection open)
    B->>S: TLS hello, agree on keys
    S-->>B: certificate + keys
    B->>S: GET /feed HTTP/1.1 (encrypted)
    Note over S: kernel, libuv, llhttp, your handler
    S-->>B: HTTP/1.1 200 OK + HTML (encrypted)
    B->>S: GET /app.js (same connection)
    S-->>B: 200 OK + JavaScript
```

<details>
<summary><b>Walkthrough:</b> The same journey, arrow by arrow</summary>

1. **Arrows 1–2: DNS.** The browser asks a DNS resolver for the IP address of the host name and gets `13.233.45.10` back (after checking its caches first).
2. **Arrows 3–5: TCP handshake.** SYN, SYN-ACK, ACK. Now there's a reliable two-way connection between the browser and port 443 on the server.
3. **Arrows 6–7: TLS handshake.** The two sides agree on encryption, and the server proves its identity with a certificate. (Real TLS has a few more messages; this is the idea.)
4. **Arrow 8: the HTTP request.** `GET /feed`, encrypted inside the TLS connection.
5. **The note: the server side.** Chapter 10.1's journey happens here: kernel, epoll, libuv, llhttp, your handler.
6. **Arrow 9: the response.** Status line, headers and body, encrypted.
7. **Arrows 10–11: more requests, same connection.** The page needs a script, so the browser asks again over the connection it already has. No DNS, TCP or TLS this time.

</details>

<!-- /tabs -->

### Layers: an envelope inside an envelope

You may have noticed that several protocols were involved: HTTP, TLS, TCP, IP. They don't compete; they **wrap** each other, like letters in envelopes:

| Layer | Protocol | Its job | Envelope analogy |
|---|---|---|---|
| Application | **HTTP** | what you're asking for: `GET /feed` | the letter itself |
| Security | **TLS** | encrypts the letter | a locked box around the letter |
| Transport | **TCP** | delivers bytes **reliably and in order** to the right **port** | an envelope with the flat number (port) |
| Network | **IP** | moves packets across networks to the right **machine** | the outer envelope with the building's address (IP) |

Each layer only cares about its own job. IP doesn't know what a `GET` is; HTTP doesn't know how packets get routed. That's why you can write a whole server knowing only HTTP, and why `http://localhost:3000` works on your laptop exactly like a real server on the internet: the lower layers are just shorter.

> [!TIP]
> **`localhost` is a shortcut.** `localhost` (IP `127.0.0.1`, or `::1` in IPv6) always means "this same machine". The request never leaves your computer, but it still goes through TCP and HTTP exactly like a real one. That's why testing on localhost is meaningful.

That's all the networking you need for this course. Let's recap it in one breath: **DNS turns the name into an IP; IP finds the machine; the port finds the program; TCP makes the connection reliable; TLS makes it private; HTTP is the conversation.**

---

## What a request and response really look like

You saw the structure in Chapter 11. Now let's see a **real** one. `curl` is a command-line client that ships with macOS, Linux and Windows 10+. With `-v` (verbose) it shows everything it sends and receives. Here's a `GET` to a little to-do server running on port 3000 (lines starting with `>` are sent, `<` are received, `*` are curl's own notes):

```
$ curl -v "http://localhost:3000/todos?done=true"

* Established connection to localhost (::1 port 3000)
> GET /todos?done=true HTTP/1.1
> Host: localhost:3000
> User-Agent: curl/8.18.0
> Accept: */*
>
< HTTP/1.1 200 OK
< Content-Type: application/json
< Date: Sun, 13 Dec 2026 07:42:31 GMT
< Connection: keep-alive
< Keep-Alive: timeout=5
< Transfer-Encoding: chunked
<
[{"id":1,"title":"Learn HTTP","done":true}]
```

And a `POST` that creates a to-do:

```
$ curl -v http://localhost:3000/todos -H "Content-Type: application/json" -d '{"title":"Buy milk"}'

> POST /todos HTTP/1.1
> Host: localhost:3000
> Content-Type: application/json
> Content-Length: 20
>
> {"title":"Buy milk"}
< HTTP/1.1 201 Created
< Content-Type: application/json
< Location: /todos/3
< Connection: keep-alive
<
{"id":3,"title":"Buy milk","done":false}
```

Read them slowly. Every request has the same four parts, and every response has the same four parts:

| Request | Response |
|---|---|
| **Method**: `GET`, `POST`... (what to do) | **Status code**: `200`, `201`... (what happened) |
| **Path** + query string: `/todos?done=true` (to what) | **Headers**: `Content-Type`, `Location`... |
| **Headers**: `Host`, `Content-Type`, `Cookie`... (extra information) | a blank line |
| an optional **body**: `{"title":"Buy milk"}` (the data) | an optional **body**: the JSON, HTML, image... |

Notice the headers Node.js added **for you**: `Date`, `Connection: keep-alive`, `Keep-Alive: timeout=5` (Node closes an idle connection after 5 seconds) and `Transfer-Encoding: chunked` (the body is sent in pieces, because we didn't say its length up front).

> [!TIP]
> You can see the same thing in your browser. Open **DevTools → Network**, reload any page and click a request. The **Headers** tab shows the method, URL, status code and all headers; **Payload** shows the request body; **Response** shows the body. You'll use this constantly once DevTinder's frontend talks to its backend.

---

## HTTP methods: what do you want to do?

The **method** is the verb of the request. The path says **which thing**; the method says **what to do with it**. Our to-do API will have just two paths, `/todos` (the whole list) and `/todos/42` (one to-do), and the methods do all the rest.

Here's the full set, then we'll go through each one with an example.

| Method | Means | Body in the request? | Safe? | Idempotent? | Usual success status |
|---|---|---|---|---|---|
| `GET` | read | no | ✅ | ✅ | `200 OK` |
| `POST` | create, or "do this action" | yes | ❌ | ❌ | `201 Created` (or `200`, `202`) |
| `PUT` | **replace** the whole thing | yes | ❌ | ✅ | `200 OK` or `204 No Content` |
| `PATCH` | **change part** of it | yes | ❌ | ❌ (can be) | `200 OK` |
| `DELETE` | delete | usually no | ❌ | ✅ | `204 No Content` or `200 OK` |
| `HEAD` | like `GET`, but headers only | no | ✅ | ✅ | `200 OK` |
| `OPTIONS` | "what am I allowed to do here?" | no | ✅ | ✅ | `204 No Content` or `200 OK` |
| `QUERY` (new, 2026) | a read that needs a body | yes | ✅ | ✅ | `200 OK` |

Two words in that table need explaining first, because they're the key to choosing a method.

### Safe and idempotent, in plain words

**Safe** means "this request **doesn't change anything** on the server". It only reads. `GET` is safe: you can load a page a thousand times and nothing changes. Browsers, search engines and caches rely on this; they send `GET` requests freely (to preload links, to crawl a site) because it's supposed to be harmless.

**Idempotent** (pronounced "eye-dem-POH-tent") means "**doing it twice has the same effect as doing it once**". Not "returns the same response", but "leaves the server in the same state".

Let's make it concrete with our to-do list:

- `DELETE /todos/42` once: to-do 42 is gone. Twice: to-do 42 is still gone. Same final state, so **idempotent**. (The second call might answer `404 Not Found`, and that's fine: the response differs, the state doesn't.)
- `PUT /todos/42` with `{ "title": "Buy milk", "done": true }` once or five times: to-do 42 ends up exactly that. **Idempotent.**
- `POST /todos` with `{ "title": "Buy milk" }` twice: now you have **two** to-dos called "Buy milk". **Not idempotent.**

Why does anyone care? Because networks fail. Imagine your phone sends a request, then the Wi-Fi drops before the response arrives. Did it work? You don't know. If the request was **idempotent**, the app can simply **send it again**, safely. If it was a `POST` (say, "pay ₹500"), sending it again might pay twice. That's why payment APIs make you send a unique "idempotency key" with each `POST`, and why browsers warn you before re-submitting a form.

Remember the two words like this: **safe = read-only; idempotent = safe to retry.** Every safe method is idempotent too (reading twice changes nothing), but not the other way round: `DELETE` changes things, yet is safe to retry.

### `GET`: read

```
GET /todos              → the whole list
GET /todos?done=false   → only unfinished to-dos (query string = options)
GET /todos/42           → just to-do 42
```

- No body. Everything the server needs is in the **path**, the **query string** and the **headers**.
- Must be **safe**. Never write `GET /todos/42/delete`. A browser prefetching links, or a crawler following them, would delete your data.
- Responses to `GET` can be **cached** by browsers and proxies.

### `POST`: create (or "do something")

```
POST /todos
Content-Type: application/json

{ "title": "Buy milk" }
```

- The client sends the **data** in the body, and the **server** decides the new ID.
- On success, answer **`201 Created`**, ideally with a `Location: /todos/3` header pointing to the new thing, and the created object in the body.
- `POST` is also the general-purpose method for **actions** that don't fit "create, read, replace, delete": `POST /login`, `POST /logout`, `POST /todos/42/share`. DevTinder's `POST /request/send/interested/:userId` is an action like that.
- Not idempotent: sending it twice creates two things.

### `PUT`: replace the whole thing

```
PUT /todos/42
Content-Type: application/json

{ "title": "Buy oat milk", "done": true }
```

- The body is the **complete new version** of to-do 42. Whatever you leave out is **gone**.
- Idempotent: the same `PUT` five times gives the same result.
- Some APIs also let `PUT` **create** a thing at a URL the **client** chose (`PUT /todos/42` when 42 doesn't exist yet). That's the main difference from `POST`, where the server picks the ID. Most APIs, including ours, just answer `404` instead.

### `PATCH`: change part of it

```
PATCH /todos/42
Content-Type: application/json

{ "done": true }
```

- The body contains **only the changes**. The title stays as it was.
- This is what most "edit" screens actually need, which is why DevTinder's profile edit is `PATCH /profile/edit`.

Here's the difference side by side. To-do 42 is stored as `{ "title": "Buy milk", "done": false }`, and you send `{ "done": true }`:

| Method | Result | Why |
|---|---|---|
| `PATCH` | `{ "title": "Buy milk", "done": true }` | only `done` changed |
| `PUT` | `{ "done": true }` (the title is gone!) | the body **is** the new to-do |

`PATCH` is "not necessarily idempotent" because it depends on what the change says. `{ "done": true }` is idempotent (twice gives the same result). A change like "add 1 to the priority" is not.

### `DELETE`: delete

```
DELETE /todos/42
```

- Usually no body. The path says what to delete.
- On success, answer **`204 No Content`** (done, nothing to show) or `200 OK` with the deleted item.
- Idempotent: deleting twice leaves the same state.

### `HEAD`: the headers of a `GET`, without the body

`HEAD /todos` asks "what **would** you send for `GET /todos`?", and the server answers with the status and headers only. It's used to check whether something exists, how big a file is (`Content-Length`), or whether it changed, without downloading it. Express handles `HEAD` for you: it runs your `GET` route and drops the body. With the plain `http` module, Node.js drops the body for you too, but `req.method` is `"HEAD"`, so a handler that only checks for `"GET"` won't match it.

### `OPTIONS`: what am I allowed to do here?

`OPTIONS /todos` asks the server which methods and headers it accepts for that path. The answer lists them in headers, such as `Allow: GET, POST, OPTIONS`.

You'll rarely send it yourself, but **browsers send it constantly**. When your React app on `http://localhost:5173` calls an API on `http://localhost:3000` (a different **origin**) with, say, `Content-Type: application/json` or a `PATCH`, the browser first sends an `OPTIONS` request called a **CORS preflight**: "is this site allowed to send a PATCH with JSON to you?". Only if your server answers yes does the real request go out. If your server doesn't handle `OPTIONS`, the real request never happens, and you get the famous CORS error in the console. [Chapter S2 16](../Chapter%20S2%2016%20DevTinder%20UI%20-%20Part%202/README.md#preflight-requests) shows this in DevTinder; you'll answer a preflight by hand in the next chapter.

### `QUERY`: a read that needs a body (new)

Sometimes a read needs more input than fits nicely in a query string: a long search with many filters, say. Until recently there were two bad options: cram it into a very long URL (which has size limits and lands in logs), or use `POST` (which works, but tells caches and clients "this might change something, don't retry it").

In **June 2026** the IETF published [RFC 10008](https://www.rfc-editor.org/rfc/rfc10008), which adds a new method, **`QUERY`**: like `GET`, it's **safe and idempotent**, and like `POST`, it carries a **body**. It's very new, so support in browsers, proxies and frameworks is still arriving. For this course you'll use `GET` with query strings for reads, and `POST` for the rare big search. But if you see `QUERY` in an API, now you know what it means.

### Methods you'll see but not use

`CONNECT` (used by proxies to open a tunnel) and `TRACE` (a debugging echo, usually disabled for security) exist too. You won't write handlers for them.

---

## Four places to carry data

A request can carry information in four places. Choosing the right one is half of designing an API:

| Where | Example | Use it for | Read it in plain Node / in Express |
|---|---|---|---|
| **Path** | `/todos/42` | **which** resource: IDs | split `url.pathname` yourself / `req.params` |
| **Query string** | `/todos?done=true&page=2` | **options** for reading: filters, sorting, pagination, search | `url.searchParams` / `req.query` |
| **Headers** | `Authorization: Bearer ...`, `Cookie: token=...`, `Content-Type: application/json` | information **about** the request: who you are, what format the body is in | `req.headers` (names are lowercase) / `req.headers`, `req.get()` |
| **Body** | `{ "title": "Buy milk" }` | the **data** you're sending: new or changed things, forms, uploads | collect the chunks yourself / `req.body` with `express.json()` |

A simple rule of thumb: **path = which, query = how, body = what, headers = about.**

And one more thing that will matter in a moment: in Node.js, the request **body doesn't arrive all at once**. It comes over the network in pieces (**chunks**), and you must collect them. That's one of the things the next chapter makes you do by hand, so you'll appreciate it when Express does it for you.

---

## Status codes: what happened?

The **status code** is the server's one-number summary of the result. It's the first thing in every response (`HTTP/1.1 201 Created`), and clients check it **before** they look at the body. A good API tells the truth in its status codes; a bad one answers `200 OK` with `{ "error": "not found" }` inside, and every client has to dig through the body to find out something went wrong.

The first digit tells you the **family**:

| Family | Meaning | Who's responsible? | One-line summary |
|---|---|---|---|
| **1xx** | Informational | nobody yet | "hold on, keep going" |
| **2xx** | Success | nobody: it worked! | "done" |
| **3xx** | Redirection | the client must look elsewhere | "it's over there" |
| **4xx** | Client error | **the client** sent something wrong | "your fault" |
| **5xx** | Server error | **the server** failed | "my fault" |

The 4xx vs 5xx split is the most useful idea in this section. **4xx means "fix your request before trying again"**: retrying the same wrong request won't help. **5xx means "the request may have been fine; the server broke"**: trying again later might work. Monitoring tools treat them very differently too: a spike in 5xx wakes someone up at night; a spike in 4xx usually means a client has a bug.

Now let's go through the codes you'll actually use, family by family.

### 1xx: informational (rarely seen directly)

- **`100 Continue`**: "your headers look fine, send the big body". Used before uploading large files.
- **`101 Switching Protocols`**: "OK, let's stop speaking HTTP and switch". This is how a **WebSocket** connection starts (Chapter 11).

You'll almost never send these yourself; Node.js and the browser handle them.

### 2xx: success

| Code | Name | Use it when | To-do example |
|---|---|---|---|
| **`200`** | OK | the general "it worked", **with** a body | `GET /todos`, `PATCH /todos/42` returning the updated to-do |
| **`201`** | Created | a **new** thing was created | `POST /todos`, plus `Location: /todos/3` and the new to-do in the body |
| **`202`** | Accepted | the request was **accepted, but not done yet**: it will happen later, in the background | `POST /todos/export` that emails you a PDF of your list in a few minutes |
| **`204`** | No Content | it worked, and there's **nothing to send back** | `DELETE /todos/42`, or answering an `OPTIONS` preflight |

Let's look closer at the two that confuse people.

**`202 Accepted`** is a promise, not a result. Imagine `POST /videos` that uploads a video which needs ten minutes of processing. You can't keep the request open for ten minutes, so the server says "**got it, I'll work on it**" and answers at once with `202`, often with a link to check the progress: `Location: /jobs/981`. The client then asks `GET /jobs/981` from time to time ("is it done yet?"). Use `202` whenever the real work happens **after** the response: sending emails, generating reports, processing uploads, queueing payments.

**`204 No Content`** means success with an **empty body**. Not "nothing was found" (that's `404`), but "done, and I have nothing to add". It's perfect for `DELETE`. One rule: a `204` response **must not** have a body. If you send JSON with it, clients will ignore it.

### 3xx: redirection

A 3xx answer says "what you want is at another URL", given in the **`Location`** header. Browsers follow it automatically.

| Code | Name | Meaning | Keeps the method? |
|---|---|---|---|
| **`301`** | Moved Permanently | moved **forever**. Browsers and search engines remember the new URL | historically no: a `POST` may turn into a `GET` |
| **`302`** | Found | moved **for now**. Keep using the old URL next time | historically no |
| **`303`** | See Other | "done; now go **GET** this other page". Used after a form `POST`, so a refresh doesn't resubmit the form | no, always becomes `GET` |
| **`304`** | Not Modified | "your cached copy is still good, use it". Sent when the browser asks "has this changed since...?" | (not a real redirect) |
| **`307`** | Temporary Redirect | like `302`, but the method and body **must stay the same** | yes |
| **`308`** | Permanent Redirect | like `301`, but the method and body **must stay the same** | yes |

Where you'll meet them: redirecting `http://` to `https://` (a `301` or `308`, set up in [Chapter S3 03](../Chapter%20S3%2003%20Adding%20a%20custom%20Domain%20name/README.md)), old URLs after a redesign (`301`), and `304` all the time in DevTools, every time the browser reuses a cached file. In a JSON API you'll rarely send a redirect yourself.

### 4xx: client errors ("fix your request")

| Code | Name | Use it when | To-do example |
|---|---|---|---|
| **`400`** | Bad Request | the request is **malformed or invalid**: broken JSON, missing fields, wrong types | `POST /todos` with `{ "title": "" }` or invalid JSON |
| **`401`** | Unauthorized | **not logged in**: no token, or an invalid or expired one. Really means "unauthenticated" | any request without a valid login cookie |
| **`403`** | Forbidden | logged in, but **not allowed** to do this | deleting **someone else's** to-do |
| **`404`** | Not Found | the resource or route **doesn't exist** | `GET /todos/999`, or `GET /todoz` |
| **`405`** | Method Not Allowed | the path exists, but **not with this method**. Send an `Allow` header listing the valid ones | `DELETE /todos` (delete the whole list) when you don't support it |
| **`409`** | Conflict | the request clashes with the **current state** | creating a user with an email that's already taken |
| **`413`** | Content Too Large | the body is **too big** | a 50 MB "to-do" |
| **`415`** | Unsupported Media Type | the body's **format** isn't accepted | sending XML when the API only reads JSON |
| **`422`** | Unprocessable Content | the JSON is valid, but the **data** breaks the rules. Some APIs use `422` here and keep `400` for broken syntax; others use `400` for both. Pick one and be consistent | `{ "title": 42 }` |
| **`429`** | Too Many Requests | the client hit a **rate limit**. Often sent with `Retry-After` | 1000 requests in a minute from one IP |

The **401 vs 403** difference is a classic interview question, so say it in your own words until it sticks: **401 = "I don't know who you are"** (log in, then retry). **403 = "I know exactly who you are, and the answer is no"** (logging in again won't help).

A related subtlety: if a to-do exists but belongs to someone else, some APIs answer `404` instead of `403`, so they don't even reveal that it exists. Both are reasonable choices.

### 5xx: server errors ("my fault")

| Code | Name | Meaning |
|---|---|---|
| **`500`** | Internal Server Error | something unexpected broke **in your code**: an uncaught exception, a `null` you didn't expect. The generic "my fault" |
| **`501`** | Not Implemented | the server doesn't support this **method at all** (rare in APIs) |
| **`502`** | Bad Gateway | a **proxy** (like Nginx, [Chapter S3 02](../Chapter%20S3%2002%20Nginx%20and%20Backend%20Node%20App%20Development/README.md)) asked your app and got a broken answer, or no answer: usually your Node.js process has **crashed** or isn't running |
| **`503`** | Service Unavailable | the server is **overloaded or under maintenance**, temporarily. Often sent with `Retry-After` |
| **`504`** | Gateway Timeout | a proxy asked your app, and your app took **too long** to answer |

Two rules for 5xx:

- **A 500 is always a bug to fix.** If a user can trigger a `500` by sending bad input, your code is missing a check that should have answered `400`.
- **Never send the error details to the client.** Stack traces and database errors show attackers your file paths and library versions. Log the details on the server; send a short, safe message. ([Chapter S2 05](../Chapter%20S2%2005%20Middlewares%20and%20Error%20Handlers/README.md#error-handling) builds this into Express.)

### Choosing a status code

When you're writing a handler and wondering what to send, first ask the big question: **did it work?** Then walk down the matching diagram.

**If it worked**, three questions pick the 2xx code:

```mermaid
flowchart TD
    A["It worked"] --> B{"Is the work done right now?"}
    B -- "no, it will happen later" --> R202["202 Accepted"]
    B -- "yes" --> C{"Was something created?"}
    C -- "yes" --> R201["201 Created<br/>+ Location header"]
    C -- "no" --> D{"Anything to send back?"}
    D -- "yes" --> R200["200 OK + body"]
    D -- "no" --> R204["204 No Content"]
```

<details>
<summary><b>Walkthrough:</b> Picking a success code</summary>

1. **Done now, or later?** If the real work will happen in the background (sending an email, processing a video), answer **202 Accepted** right away.
2. **Created something?** A new to-do, a new user: **201 Created**, with a `Location` header pointing to it.
3. **Anything to send back?** If yes, **200 OK** with the body.
4. **Nothing to add?** A delete, for example: **204 No Content**, with an empty body.

</details>

**If it failed**, go down these checks **in order** and stop at the first one that's true. This is also the order a real server usually checks things in: is it my fault, who are you, may you, does it exist, does it fit.

```mermaid
flowchart TD
    F["It failed"] --> G1["1. A bug or crash in OUR code?<br/>→ 500 Internal Server Error"]
    G1 -- "no" --> G2["2. Not logged in (on a route that needs it)?<br/>→ 401 Unauthorized"]
    G2 -- "no" --> G3["3. Logged in, but not allowed?<br/>→ 403 Forbidden"]
    G3 -- "no" --> G4["4. The thing doesn't exist?<br/>→ 404 Not Found"]
    G4 -- "no" --> G5["5. Clashes with existing data?<br/>→ 409 Conflict"]
    G5 -- "no" --> G6["6. Otherwise: the data is bad or missing<br/>→ 400 Bad Request"]
```

<details>
<summary><b>Walkthrough:</b> Picking an error code</summary>

1. **Our bug?** If the request was fine and your code broke, it's a **500**. Fix the bug. Everything below is the client's fault (4xx).
2. **Not logged in → 401.** The client should log in and try again.
3. **Logged in but not allowed → 403.** The user is known, but this isn't theirs to do. Trying again won't help.
4. **Doesn't exist → 404.** Wrong ID or wrong path.
5. **Clashes with existing data → 409.** For example, a duplicate email.
6. **Anything else wrong with the input → 400.** Missing fields, wrong types, broken JSON.

</details>

---

## HTTP is stateless (and why cookies exist)

One more idea, short but important. Each HTTP request stands **on its own**. The server doesn't automatically remember that the `GET /todos` it just received came from the same person who logged in a minute ago. That's what **stateless** means.

It sounds like a weakness, but it's what makes the web scale: any request can go to any server, and a server can restart without breaking anyone's conversation.

So how does a server know who you are? **The client sends proof with every request**, usually in a header: a **cookie** (`Cookie: token=...`) that the browser attaches automatically, or an `Authorization` header. You'll build exactly this with JWTs and cookies in [Chapter S2 10](../Chapter%20S2%2010%20Authentication%2C%20JWT%20%26%20Cookies/README.md). For now, just remember: **the server doesn't remember; the client reminds it, every time.**

---

## Headers worth knowing

You don't need to memorise headers, but these show up in every chapter of Season 2:

| Header | Sent by | Example | Meaning |
|---|---|---|---|
| `Host` | client | `Host: devtinder.com` | which website (one IP can host many) |
| `Content-Type` | both | `application/json` | the **format of the body** being sent |
| `Content-Length` | both | `20` | the size of the body in bytes |
| `Accept` | client | `application/json` | which formats the client would like back |
| `Authorization` | client | `Bearer eyJhbGci...` | proof of identity, as a token |
| `Cookie` | client | `token=eyJhbGci...` | cookies the browser stored for this site |
| `Set-Cookie` | server | `token=...; HttpOnly; Secure` | "please store this cookie" |
| `Location` | server | `/todos/3` | where the new thing is (201), or where to go (3xx) |
| `Allow` | server | `GET, POST, OPTIONS` | which methods this path accepts (405, OPTIONS) |
| `Cache-Control` | server | `no-store` | whether and how long the response may be cached |
| `Access-Control-Allow-Origin` | server | `http://localhost:5173` | which other sites may read this response (CORS, [Chapter S2 16](../Chapter%20S2%2016%20DevTinder%20UI%20-%20Part%202/README.md)) |

Header names are **case-insensitive**: `Content-Type` and `content-type` are the same header. Node.js gives them to you in lowercase: `req.headers["content-type"]`.

---

## Common mistakes

- **Using `GET` for actions that change data**, like `GET /todos/42/delete`. Crawlers and browser prefetching will happily "visit" it.
- **Answering `200 OK` for errors**, with `{ "error": ... }` in the body. Clients, monitoring and `fetch` code all look at the status first. Use 4xx/5xx.
- **Mixing up `401` and `403`.** 401: not logged in. 403: logged in, not allowed.
- **Sending `500` for bad input.** If the client's data was wrong, it's a 4xx. A 500 should only mean a bug.
- **Using `PUT` when you mean `PATCH`.** With `PUT`, fields you leave out are wiped.
- **Treating query values as numbers.** `?limit=10` is the string `"10"`.
- **Putting secrets in the URL.** URLs are logged everywhere. Use the body or a header.
- **Sending a body with `204`.** It's dropped. Use `200` if you want to return something.
- **Forgetting `OPTIONS`.** Without an answer to the preflight, the browser never sends the real cross-origin request.
- **Expecting the server to see `#fragment`.** It never leaves the browser.

---

## Key takeaways

- **Client asks, server answers.** "Client" and "server" are roles: your backend is a server to the browser and a client to the database.
- **DNS** turns the name into an IP; **IP** finds the machine; the **port** finds the program; **TCP** makes it reliable; **TLS** makes it private; **HTTP** is the conversation.
- A URL has a scheme, host, port, path, query string and fragment. The server sees the **path + query string**; the fragment never leaves the browser.
- **Methods**: `GET` reads, `POST` creates or acts, `PUT` replaces, `PATCH` changes part, `DELETE` deletes, `HEAD` gets headers only, `OPTIONS` asks what's allowed (CORS preflight), and the new `QUERY` is a safe read with a body.
- **Safe** = read-only. **Idempotent** = safe to retry. `GET`, `HEAD`, `OPTIONS`, `QUERY` are safe; those plus `PUT` and `DELETE` are idempotent; `POST` is neither.
- Data travels in four places: **path = which, query = how, body = what, headers = about.**
- **Status codes**: 2xx success (`200`, `201`, `202`, `204`), 3xx look elsewhere, **4xx the client's fault** (`400`, `401`, `403`, `404`, `409`, `429`), **5xx the server's fault** (`500`, `502`, `503`, `504`).
- HTTP is **stateless**: the client proves who it is on every request, with a cookie or a token.

---

## Interview questions

<details>
<summary><b>Q1.</b> What happens when you type a URL into the browser and press Enter?</summary>

The browser parses the URL, then resolves the host name to an IP address with **DNS** (checking its caches first). It opens a **TCP** connection to that IP on the right port (443 for HTTPS) with a three-way handshake, then does a **TLS** handshake to set up encryption and verify the server's certificate. It sends an **HTTP request** (method, path, headers). The packets travel across routers to the server, where the OS, the web server and your application code produce an **HTTP response** (status, headers, body). The browser renders the HTML and requests the CSS, JavaScript and images it references, reusing the connection.

</details>

<details>
<summary><b>Q2.</b> What's the difference between <code>PUT</code> and <code>PATCH</code>?</summary>

`PUT` **replaces** the whole resource with the request body: fields you leave out are removed. It's idempotent. `PATCH` applies a **partial** change: only the fields you send are updated. It's not guaranteed to be idempotent, because a patch like "increment by 1" gives a different result each time.

</details>

<details>
<summary><b>Q3.</b> What do "safe" and "idempotent" mean? Give examples.</summary>

A **safe** method doesn't change server state; it only reads (`GET`, `HEAD`, `OPTIONS`, `QUERY`). An **idempotent** method has the same effect whether you send it once or many times (`GET`, `HEAD`, `OPTIONS`, `QUERY`, `PUT`, `DELETE`). `POST` is neither: two identical `POST /orders` create two orders. Idempotency matters because clients can safely **retry** idempotent requests after a network failure.

</details>

<details>
<summary><b>Q4.</b> What's the difference between <code>POST</code> and <code>PUT</code> for creating something?</summary>

With `POST /todos`, the **server** decides the new resource's ID and URL, and sending it twice creates two resources. With `PUT /todos/42`, the **client** names the exact URL, and sending it twice leaves one resource with that content. Most APIs use `POST` to create, and `PUT` only to replace existing resources.

</details>

<details>
<summary><b>Q5.</b> What is the difference between 401 and 403?</summary>

**401 Unauthorized** means the client isn't authenticated: no credentials, or invalid/expired ones. Logging in may fix it. **403 Forbidden** means the server knows who the client is, but that user doesn't have permission. Logging in again won't help.

</details>

<details>
<summary><b>Q6.</b> When would you use <code>202 Accepted</code> instead of <code>201 Created</code> or <code>200 OK</code>?</summary>

When the request has been **accepted for processing but the work isn't finished** when you respond: video processing, report generation, sending emails, queued jobs. The server replies immediately with `202`, often with a `Location` header pointing to a status endpoint the client can poll. `201` means the resource already exists; `200` means the work is done.

</details>

<details>
<summary><b>Q7.</b> When do you send <code>204 No Content</code>?</summary>

When the request succeeded and there's nothing to return in the body: typically a `DELETE`, a `PUT` that doesn't echo the resource, or the answer to a CORS preflight `OPTIONS` request. A 204 response must not include a body.

</details>

<details>
<summary><b>Q8.</b> What's the difference between 4xx and 5xx errors?</summary>

**4xx** errors mean the **client's request** is the problem (bad data, not logged in, not allowed, not found, too many requests); repeating the same request won't help until the client changes it. **5xx** errors mean the **server** failed to handle a possibly valid request (a bug, a crash, overload, a timeout behind a proxy); retrying later may work. A 500 caused by bad input means the server is missing validation that should have returned a 400.

</details>

<details>
<summary><b>Q9.</b> What's the difference between 301, 302, 307 and 308?</summary>

**301** and **308** are **permanent** redirects (clients and search engines should update to the new URL); **302** and **307** are **temporary**. The difference within each pair is the method: with 301 and 302, clients have historically changed a `POST` into a `GET` when following the redirect, while **307 and 308 require keeping the same method and body**. **303 See Other** explicitly tells the client to follow up with a `GET`, typically after a form submission.

</details>

<details>
<summary><b>Q10.</b> What is an <code>OPTIONS</code> request, and why does my browser send one before my API call?</summary>

`OPTIONS` asks the server which methods and headers it allows for a URL. Browsers send it automatically as a **CORS preflight** before a cross-origin request that isn't "simple", for example one with `Content-Type: application/json`, a custom header like `Authorization`, or a method like `PUT`, `PATCH` or `DELETE`. The server must answer with the right `Access-Control-Allow-*` headers, or the browser blocks the real request.

</details>

<details>
<summary><b>Q11.</b> What does it mean that HTTP is stateless?</summary>

Each request is independent: the server doesn't keep memory of previous requests from the same client as part of the protocol. Anything the server needs to know, including who the user is, must come with each request, usually as a cookie or an `Authorization` header. Statelessness makes servers easy to scale and restart, because any server can handle any request.

</details>

<details>
<summary><b>Q12.</b> What's the difference between a path parameter and a query parameter?</summary>

A **path parameter** is part of the path and identifies **which** resource: `/todos/42`. A **query parameter** comes after `?` and gives **options** for the request, usually filters, sorting or pagination: `/todos?done=true&page=2`. Changing the query string still targets the same resource; changing the path targets a different one.

</details>

---

## What's next

You now know the language: methods, paths, query strings, bodies and status codes. Time to speak it. In [Chapter 11.2: A Todo API with Plain NodeJs - Why Express](../Chapter%2011.2%20-%20A%20Todo%20API%20with%20Plain%20NodeJs%20-%20Why%20Express/README.md) you'll build the to-do API from this chapter with **nothing but Node's `http` module**: every method, every status code, query strings, JSON bodies collected chunk by chunk, and a CORS preflight. Along the way you'll feel exactly which parts are painful, and that pain is the best explanation of why Express exists.
