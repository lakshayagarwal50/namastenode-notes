# Chapter S2 02: Features, HLD, LLD and Planning

Good engineers don't open the code editor first. They decide **what** to build and **how**, so the code is easy to write. In this chapter you'll plan DevTinder like a real team: requirements, high-level design, database design and the complete list of APIs.

> [!NOTE]
> **In this chapter you'll learn**
> - how to turn an idea into a feature list (requirements)
> - what **HLD** and **LLD** are, and what goes in each
> - how to design DevTinder's database collections
> - what **REST** is, and the rules for designing REST APIs
> - `PUT` vs `PATCH`, **idempotency** and **stateless** APIs
> - the full list of DevTinder APIs you'll build in Season 2
>
> **Before you start:** read [Chapter S2 01: Microservices vs Monolith - How to build a project](../Chapter%20S2%2001%20Microservices%20vs%20Monolith%20-%20How%20to%20build%20a%20project/README.md) (the SDLC).

---

## Step 1: Requirements: what are we building?

**DevTinder** is like Tinder, but for developers: you browse other developers' profiles and **connect** with the ones you'd like to collaborate with.

### Features (functional requirements)

1. **Accounts:** sign up, log in, log out.
2. **Profile:** view and edit your profile (name, age, gender, photo, about, skills), change password.
3. **Feed:** see developer profiles one at a time, excluding people you've already interacted with.
4. **Connection requests:** on a profile, choose **Interested** (send a request) or **Ignore** (skip them).
5. **Review requests:** see requests sent to you; **accept** or **reject** them.
6. **Connections:** see everyone you're connected with (requests that were accepted).

### Non-functional requirements

- Passwords must be stored securely (hashed: [Chapter S2 09: Encrypting Passwords](../Chapter%20S2%2009%20-%20Encrypting%20Passwords/README.md)).
- Only logged-in users can use the app (authentication: [Chapter S2 10: Authentication, JWT & Cookies](../Chapter%20S2%2010%20Authentication%2C%20JWT%20%26%20Cookies/README.md)).
- The feed must stay fast with many users (pagination: [Chapter S2 14: Building Feed API and Pagination](../Chapter%20S2%2014%20Building%20Feed%20API%20and%20Pagination/README.md)).

---

## Step 2: High-Level Design (HLD)

The **HLD** is the big picture: which parts the system has, which technologies they use, and how they talk to each other. A non-engineer should be able to follow it.

### Tech stack: MERN

- **M**ongoDB: database ([Chapter 12: Databases SQL and NoSQL](../Chapter%2012%20-%20Databases%20%20SQL%20and%20NoSQL/README.md), [Chapter 13: Creating a database & mongodb](../Chapter%2013%20-%20Creating%20a%20database%20%26%20mongodb/README.md))
- **E**xpress: backend framework on Node.js ([Chapter S2 03: Creating our Express server](../Chapter%20S2%2003%20Creating%20our%20Express%20server/README.md))
- **R**eact: frontend ([Chapter S2 15: DevTinder UI - Part 1](../Chapter%20S2%2015%20DevTinder%20UI%20-%20Part%201/README.md))
- **N**ode.js: runs the backend

### Architecture

Two separate applications: a **React frontend** in the browser and a **Node.js/Express backend** API. The frontend never touches the database; it calls the backend's APIs, and the backend talks to MongoDB. (As [Chapter S2 01: Microservices vs Monolith - How to build a project](../Chapter%20S2%2001%20Microservices%20vs%20Monolith%20-%20How%20to%20build%20a%20project/README.md) explained, this is a client–server split; the backend itself is a monolith.)

```mermaid
flowchart LR
    B["Browser<br/>React app"] -- "HTTP + JSON<br/>cookie with JWT" --> API["Node.js + Express API"]
    API --> AUTH["/signup /login /logout"]
    API --> PROF["/profile ..."]
    API --> REQ["/request/send<br/>/request/review"]
    API --> USER["/user/connections<br/>/user/requests<br/>/user/feed"]
    AUTH & PROF & REQ & USER --> DB[("MongoDB<br/>User,<br/>ConnectionRequest")]
```

<details>
<summary><b>Walkthrough:</b> DevTinder's high-level design</summary>

1. **Browser.** The React app runs in the user's browser. It only shows UI and calls APIs. It never talks to the database directly.
2. **HTTP + JSON with a cookie.** Every API call carries JSON data, and the browser automatically attaches the **JWT cookie** that identifies the logged-in user.
3. **Express API.** One Node.js application receives every request and routes it to a group of endpoints.
4. **Four API groups.** **Auth** (signup/login/logout), **Profile** (view/edit), **Requests** (send/review a connection) and **User** (connections, received requests, feed). These become the four Express routers in Chapter S2 11.
5. **MongoDB.** Every group reads and writes two collections: **User** (profiles) and **ConnectionRequest** (who sent what to whom, and the status). That's the whole data model, which is why the LLD fits on one page.

</details>

---

## Step 3: Low-Level Design (LLD)

The **LLD** zooms in: exact database schemas, API endpoints with their inputs and outputs, and the main logic. It's what developers follow while coding.

### Database design

DevTinder needs just **two collections**.

**`users`**: one document per person:

| Field | Type | Notes |
|---|---|---|
| `firstName` | String | required, 3–50 characters |
| `lastName` | String | |
| `emailId` | String | required, **unique**, lowercase |
| `password` | String | required; stores a **hash**, never the real password |
| `age` | Number | minimum 18 |
| `gender` | String | one of `male`, `female`, `others` |
| `photoUrl` | String | a valid URL, with a default image |
| `about` | String | short bio, with a default |
| `skills` | Array of Strings | e.g. `["Node.js", "React"]` |
| `createdAt`, `updatedAt` | Date | added automatically |

**`connectionrequests`**: one document per request between two users:

| Field | Type | Notes |
|---|---|---|
| `fromUserId` | ObjectId → `users` | who sent it |
| `toUserId` | ObjectId → `users` | who received it |
| `status` | String | one of `ignored`, `interested`, `accepted`, `rejected` |
| `createdAt`, `updatedAt` | Date | added automatically |

Why a separate collection for requests instead of an array inside each user? A user could receive thousands of requests. Unbounded arrays make documents huge, and a request involves **two** users, so neither "owns" it. A separate collection with references to both users is cleaner. You'll build these schemas in [Chapter S2 06: Database, Schema, Models & Mongoose](../Chapter%20S2%2006%20Database%2C%20Schema%2C%20Models%20%26%20Mongoose/README.md) and [Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md).

The `status` field moves through a small set of states:

- `interested` or `ignored`: set by the **sender** when swiping
- `accepted` or `rejected`: set by the **receiver** when reviewing an `interested` request

---

## Step 4: API design with REST

### What is a REST API?

An **API** (Application Programming Interface) is a set of rules for how two programs talk to each other. A **web API** lets a client (the React app, Postman, a mobile app) talk to your server over HTTP.

**REST** (REpresentational State Transfer) is the most common **style** for designing web APIs. Its main ideas:

1. **Resources** are the things in your app (users, requests, connections), each identified by a **URL**: `/users/42`.
2. **HTTP methods** say what to do with them (`GET` reads, `POST` creates...).
3. **Stateless:** every request carries everything the server needs to handle it (including who you are, usually as a token). The server doesn't remember earlier requests. This makes servers easy to scale: any server can handle any request.
4. **Representations:** data travels in a standard format, almost always **JSON**.
5. **Status codes** tell the client what happened (`200` OK, `201` Created, `404` Not Found...; every code you'll use is explained in [Chapter 11.1: How a Request Travels - HTTP Methods & Status Codes](../Chapter%2011.1%20-%20How%20a%20Request%20Travels%20-%20HTTP%20Methods%20%26%20Status%20Codes/README.md#status-codes-what-happened)).

### HTTP methods

A quick reminder of the methods from [Chapter 11.1](../Chapter%2011.1%20-%20How%20a%20Request%20Travels%20-%20HTTP%20Methods%20%26%20Status%20Codes/README.md#http-methods-what-do-you-want-to-do), now with DevTinder examples:

| Method | Meaning | Example |
|---|---|---|
| `GET` | read data | `GET /profile/view` |
| `POST` | create something / perform an action | `POST /signup` |
| `PUT` | **replace** a resource completely | `PUT /users/42` with the full user |
| `PATCH` | **partially update** a resource | `PATCH /profile/edit` with `{ "about": "..." }` |
| `DELETE` | delete | `DELETE /users/42` |

### `PUT` vs `PATCH`

Imagine the stored profile `{ name: "Akshay", city: "Dehradun", age: 30 }`, and you send `{ age: 31 }`:

- with **`PATCH`**, the result is `{ name: "Akshay", city: "Dehradun", age: 31 }`: only `age` changed.
- with **`PUT`**, the body **is** the new resource: `{ age: 31 }`; `name` and `city` are gone.

So `PUT` expects the **complete** resource; `PATCH` sends just the changes. DevTinder's profile edit is a `PATCH`.

### Idempotency

An operation is **idempotent** if doing it **many times has the same effect as doing it once**.

- `GET`, `PUT` and `DELETE` are idempotent: deleting user 42 twice leaves user 42 deleted.
- `POST` is **not**: sending `POST /signup` twice tries to create two accounts.
- `PATCH` can go either way: `{ age: 31 }` is idempotent, but "add 1 to age" is not.

This matters for **retries**: if a network error hides whether a request succeeded, a client can safely resend an idempotent request.

### REST naming conventions

- Use **nouns** for resources, not verbs: `/users`, not `/getUsers` (the method already says "get").
- Use **plural** collection names: `/users`, `/users/42`.
- Nest to show relationships: `/users/42/connections`.
- Use **query strings** for filtering and pagination: `/user/feed?page=2&limit=10`.

(DevTinder's routes, like `/request/send/:status/:toUserId`, follow the course's style rather than strict REST naming. That's common in real projects too; consistency matters more than purity.)

---

## Step 5: DevTinder's API list

These are the APIs you'll build in Season 2, grouped by feature. Each group becomes an **Express router** ([Chapter S2 11: Diving into the APIs and Express router](../Chapter%20S2%2011%20Diving%20into%20the%20APIs%20and%20Express%20router/README.md)).

**authRouter**

| Method & path | What it does | Chapter |
|---|---|---|
| `POST /signup` | create an account | [Chapter S2 07: Diving into APIs](../Chapter%20S2%2007%20Diving%20into%20APIs/README.md), [Chapter S2 09: Encrypting Passwords](../Chapter%20S2%2009%20-%20Encrypting%20Passwords/README.md) |
| `POST /login` | check email + password, set a JWT cookie | [Chapter S2 10: Authentication, JWT & Cookies](../Chapter%20S2%2010%20Authentication%2C%20JWT%20%26%20Cookies/README.md) |
| `POST /logout` | clear the cookie | [Chapter S2 11: Diving into the APIs and Express router](../Chapter%20S2%2011%20Diving%20into%20the%20APIs%20and%20Express%20router/README.md) |

**profileRouter**

| Method & path | What it does |
|---|---|
| `GET /profile/view` | get the logged-in user's profile |
| `PATCH /profile/edit` | update allowed profile fields |
| `PATCH /profile/password` | change password |

**requestRouter**

| Method & path | What it does | Chapter |
|---|---|---|
| `POST /request/send/:status/:toUserId` | `status` = `interested` or `ignored` | [Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md) |
| `POST /request/review/:status/:requestId` | `status` = `accepted` or `rejected` | [Chapter S2 13: ref, Populate and Thought Process of writing API's](../Chapter%20S2%2013%20ref%2C%20Populate%20and%20Thought%20Process%20of%20writing%20API%27s/README.md) |

**userRouter**

| Method & path | What it does | Chapter |
|---|---|---|
| `GET /user/requests/received` | pending requests sent to me | [Chapter S2 13: ref, Populate and Thought Process of writing API's](../Chapter%20S2%2013%20ref%2C%20Populate%20and%20Thought%20Process%20of%20writing%20API%27s/README.md) |
| `GET /user/connections` | everyone I'm connected with | [Chapter S2 13: ref, Populate and Thought Process of writing API's](../Chapter%20S2%2013%20ref%2C%20Populate%20and%20Thought%20Process%20of%20writing%20API%27s/README.md) |
| `GET /user/feed` | profiles to show me, paginated | [Chapter S2 14: Building Feed API and Pagination](../Chapter%20S2%2014%20Building%20Feed%20API%20and%20Pagination/README.md) |

`:status`, `:toUserId` and `:requestId` are **route parameters**: placeholders filled from the URL, which you'll read with `req.params` ([Chapter S2 04: Routing and Request handlers](../Chapter%20S2%2004%20Routing%20and%20Request%20handlers/README.md)).

---

## Key takeaways

- Start with **requirements** (functional and non-functional) before code.
- **HLD** = the big picture (architecture, tech stack); **LLD** = the details (schemas, endpoints, logic).
- DevTinder uses **MERN** and two collections: **`users`** and **`connectionrequests`**.
- **REST**: resources as URLs, HTTP methods as actions, **stateless** requests, JSON, status codes.
- **PATCH** updates part of a resource; **PUT** replaces it completely.
- **Idempotent** = repeating it has the same effect: GET, PUT, DELETE yes; POST no.

---

## Interview questions

<details>
<summary><b>Q1.</b> What is a REST API?</summary>

A REST API is a web API designed in the **REST** architectural style: resources are identified by URLs, clients act on them with standard HTTP methods (GET, POST, PUT, PATCH, DELETE), requests are **stateless** (each carries all needed information), data is exchanged in a standard format (usually JSON), and responses use HTTP status codes.

</details>

<details>
<summary><b>Q2.</b> What is the difference between PUT and PATCH?</summary>

`PUT` **replaces** the whole resource with the request body; fields you leave out are removed. `PATCH` **partially updates** the resource, changing only the fields sent. `PUT` is idempotent; `PATCH` may or may not be, depending on the operation.

</details>

<details>
<summary><b>Q3.</b> What does idempotent mean? Which HTTP methods are idempotent?</summary>

An operation is idempotent if performing it several times has the same effect on the server as performing it once. `GET`, `HEAD`, `PUT`, `DELETE` and `OPTIONS` are idempotent; `POST` is not; `PATCH` is not guaranteed to be. Idempotency makes retries after network failures safe.

</details>

<details>
<summary><b>Q4.</b> What does "stateless" mean in REST?</summary>

The server keeps **no client session state between requests**. Each request must include everything needed to process it, including authentication (for example a JWT in a cookie or header). Stateless servers are easier to scale, since any server instance can handle any request.

</details>

<details>
<summary><b>Q5.</b> What is the difference between HLD and LLD?</summary>

**High-Level Design** describes the overall architecture: main components, how they interact, technology choices, data flow. **Low-Level Design** describes how each component is built: database schemas, API contracts, classes and functions, validation rules and edge cases.

</details>

<details>
<summary><b>Q6.</b> How would you design the database for a Tinder-like app?</summary>

A `users` collection for profiles, and a separate `connectionRequests` collection with `fromUserId`, `toUserId` (references to users) and a `status` restricted to a fixed set of values (`interested`, `ignored`, `accepted`, `rejected`), plus timestamps. Add a **compound index** on `fromUserId` + `toUserId` for fast duplicate checks ([Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md)). Keeping requests separate avoids huge, ever-growing arrays inside user documents.

</details>

<details>
<summary><b>Q7.</b> What are good REST URL naming practices?</summary>

Use plural **nouns** for resources (`/users`, `/users/42`), not verbs; let the HTTP method express the action; nest for relationships (`/users/42/orders`); use query parameters for filtering, sorting and pagination (`?page=2&limit=10`); keep URLs lowercase and consistent; and version public APIs (`/api/v1/...`).

</details>

---

## What's next

The plan is ready. In [Chapter S2 03: Creating our Express server](../Chapter%20S2%2003%20Creating%20our%20Express%20server/README.md) you'll create the backend project: `npm init`, `package.json`, installing Express, and your first Express server.
