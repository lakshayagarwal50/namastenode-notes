# Chapter S2 13: ref, populate and the Thought Process of Writing APIs

Connection requests can be sent ([Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md)). Now the receiver needs to **review** them, and see **who** sent them. In this chapter you'll build three APIs, and the most important skill in this course: **thinking an API through before writing it**. You'll also learn `ref` and `populate`, Mongoose's way of joining data from two collections.

> [!NOTE]
> **In this chapter you'll learn**
> - a step-by-step method for designing an API: who's calling, what may they do, which edge cases exist
> - the **review request** API: accept or reject, with ownership checks
> - **`ref` and `populate`**: turning stored IDs into user details
> - the **requests received** API and the **connections** API
> - returning only safe fields, and avoiding the **N+1 query problem**
>
> **Before you start:** read [Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md) (the `ConnectionRequest` model and statuses).

---

## How to think through an API

Before writing any route, answer these questions in order:

1. **Who is calling?** Which user is logged in? (Always from `req.user`, never from the request body.)
2. **What are the inputs?** Which params, query values and body fields, and which values are allowed?
3. **What must be true** for this action to be allowed? (Ownership, current state, existence.)
4. **What does the database query look like**, so that it enforces those rules?
5. **What does each outcome return?** The success response, and a status code for each failure.

The review API is a perfect example.

---

## The review request API

**Endpoint:** `POST /request/review/:status/:requestId`, where `status` is `accepted` or `rejected`.

Let's apply the method. User **B** wants to accept a request that **A** sent:

1. **Who's calling?** B, from `req.user`.
2. **Inputs:** `status` must be `accepted` or `rejected` (a receiver can't set `interested`). `requestId` must be a valid ID.
3. **What must be true?**
   - the request **exists**
   - it was sent **to B**: A must not be able to accept their own request, and nobody else may touch it
   - it's still **`interested`**: an `ignored` request was never sent to B, and an already-reviewed request can't be reviewed again
4. **Query:** all three conditions fit into **one** `findOne`:
   `{ _id: requestId, toUserId: B, status: "interested" }`
5. **Outcomes:** found → update status, `200`; not found → `404`; bad status → `400`.

```javascript
// src/routes/request.js
requestRouter.post("/request/review/:status/:requestId", userAuth, async (req, res) => {
  try {
    const loggedInUser = req.user;
    const { status, requestId } = req.params;

    // 2. only these two statuses can be set by the RECEIVER
    const allowedStatus = ["accepted", "rejected"];
    if (!allowedStatus.includes(status)) {
      return res.status(400).json({ message: "Status not allowed: " + status });
    }

    // 3 + 4. one query checks existence, ownership and current state
    const connectionRequest = await ConnectionRequest.findOne({
      _id: requestId,
      toUserId: loggedInUser._id,
      status: "interested",
    });
    if (!connectionRequest) {
      return res.status(404).json({ message: "Connection request not found" });
    }

    // 5. update and respond
    connectionRequest.status = status;
    const data = await connectionRequest.save();
    res.json({ message: "Connection request " + status, data });
  } catch (err) {
    res.status(400).send("ERROR: " + err.message);
  }
});
```

> [!IMPORTANT]
> The status in the query must be spelled exactly like the schema's `enum`: **`"interested"`**. The original course notes misspell it here as `"intrested"`. Since no document has that value, the query would find **nothing** and every review would return 404. One shared spelling, everywhere ([Chapter S2 11: Diving into the APIs and Express router](../Chapter%20S2%2011%20Diving%20into%20the%20APIs%20and%20Express%20router/README.md)).

Why one combined query instead of `findById` followed by `if` checks? It's fewer lines, it's one round trip, and the response doesn't reveal **which** check failed. "Not found" is the same whether the ID is wrong or the request belongs to someone else, so nobody can probe other people's request IDs.

```mermaid
sequenceDiagram
    participant B as B (receiver)
    participant API as POST /request/review/:status/:requestId
    participant DB as MongoDB
    B->>API: status = accepted, requestId = 66ab...
    API->>API: userAuth sets req.user = B
    API->>API: is status in [accepted, rejected]?
    API->>DB: findOne({ _id: requestId, toUserId: B, status: "interested" })
    alt request found
        DB-->>API: the request
        API->>DB: request.status = accepted, save()
        API-->>B: 200 Connection request accepted
    else not found (wrong id, not B's request, or already reviewed)
        API-->>B: 404 request not found
    end
```

<details>
<summary><b>Walkthrough:</b> Reviewing a request: who may do what</summary>

1. **Arrow 1.** User B calls `POST /request/review/accepted/66ab...` with the action and the request ID in the URL.
2. **Arrow 2: `userAuth`.** The JWT cookie proves the caller is **B**. The logged-in user comes from the token, never from the URL or body, so it can't be faked.
3. **Arrow 3: validate the status.** Only `accepted` or `rejected` are allowed here. Anything else stops with `400` before touching the database.
4. **Arrow 4: one query, three checks.** `findOne({ _id: requestId, toUserId: B, status: 'interested' })` checks that the request exists, is **addressed to B** (A can't accept their own request) and is **still pending**.
5. **Arrows 5–7: found.** Update the status, `save()` (which also runs the enum validator) and return `200`.
6. **Arrow 8: not found.** A wrong ID, someone else's request, or one already reviewed all give the same `404`, which doesn't reveal which check failed.

</details>

---

## `ref` and `populate`

A connection request stores only IDs:

```json
{ "fromUserId": "6702a1f4...", "toUserId": "6702b7c9...", "status": "interested" }
```

To show B a list of requests, the frontend needs the **sender's name and photo**, not an ID. In SQL you'd use a JOIN ([Chapter 12: Databases SQL and NoSQL](../Chapter%2012%20-%20Databases%20%20SQL%20and%20NoSQL/README.md)). In Mongoose you use **`ref`** and **`populate`**.

### `ref`: say what the ID points to

You already added it in [Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md):

```javascript
fromUserId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "User",          // this ID belongs to a document of the User model
  required: true,
},
```

### `populate`: replace the ID with the document

```javascript
const requests = await ConnectionRequest.find({ toUserId: me, status: "interested" })
  .populate("fromUserId", "firstName lastName photoUrl age gender about skills");
```

- The first argument is the **path** to populate (`"fromUserId"`).
- The second is the **fields to include** from the user: a space-separated string (an array also works). Without it, Mongoose fetches the **entire** user document, including the **password hash**.

```mermaid
flowchart LR
    Q["ConnectionRequest.find(...)"] --> R1["{ fromUserId: ObjectId('66a1'),<br/>toUserId: ObjectId('66b2'),<br/>status: 'accepted' }"]
    R1 -- ".populate('fromUserId', 'firstName lastName')" --> Q2["second query:<br/>User.find({ _id: { $in: [...] } })"]
    Q2 --> R2["{ fromUserId: { _id: '66a1',<br/>firstName: 'Akshay', lastName: 'Saini' },<br/>toUserId: ObjectId('66b2'), ... }"]
```

<details>
<summary><b>Walkthrough:</b> What populate() actually does</summary>

1. **The query.** `ConnectionRequest.find(...)` returns request documents.
2. **Raw result.** `fromUserId` and `toUserId` are just **ObjectIds**: references, like foreign keys, with no name or photo.
3. **`.populate('fromUserId', 'firstName lastName')`.** Because the schema says `ref: 'User'`, Mongoose knows these IDs point to the `users` collection.
4. **A second query.** Mongoose collects every `fromUserId` and runs **one** extra query, `User.find({ _id: { $in: [...] } })`, selecting only the requested fields.
5. **Stitched together.** It replaces each ID with the matching user object in memory. Your API can now return names and photos without writing the join yourself.
6. **Cost.** Each populated path is one more database round trip. That's fine for a page of results; for heavy reports, use MongoDB's `$lookup` to join inside the database.

</details>

### Only return safe fields

Define the safe fields **once** and reuse them everywhere:

```javascript
// src/routes/user.js
const USER_SAFE_DATA = "firstName lastName photoUrl age gender about skills";
```

Never include `password` or `emailId` in data you send about **other** users.

---

## The requests-received API

**Endpoint:** `GET /user/requests/received`: all pending requests sent **to** the logged-in user.

Thinking it through: the caller is `req.user`; "pending" means status `interested`; the frontend needs sender details, so populate `fromUserId` with safe fields.

```javascript
// src/routes/user.js
const express = require("express");
const { userAuth } = require("../middlewares/auth");
const ConnectionRequest = require("../models/connectionRequest");

const userRouter = express.Router();
const USER_SAFE_DATA = "firstName lastName photoUrl age gender about skills";

userRouter.get("/user/requests/received", userAuth, async (req, res) => {
  try {
    const connectionRequests = await ConnectionRequest.find({
      toUserId: req.user._id,
      status: "interested",
    }).populate("fromUserId", USER_SAFE_DATA);

    res.json({ message: "Data fetched successfully", data: connectionRequests });
  } catch (err) {
    res.status(400).send("ERROR: " + err.message);
  }
});
```

`find` always returns an array (possibly empty), so there's no need for an `if (connectionRequests)` check.

---

## The connections API

**Endpoint:** `GET /user/connections`: everyone the logged-in user is connected with.

Thinking it through:

- A connection is an **`accepted`** request.
- I'm connected whether **I** sent the request **or** received it, so the query needs **`$or`** ([Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md)).
- For each connection, return **the other person**, not me.

That last point is easy to get wrong. The original course version returns `row.fromUserId` for every row. For requests **I sent**, `fromUserId` is **me**, so my own profile appears in my connection list and the actual connection is missing. Populate **both** sides and pick the one that isn't me:

```javascript
userRouter.get("/user/connections", userAuth, async (req, res) => {
  try {
    const loggedInUser = req.user;

    const connectionRequests = await ConnectionRequest.find({
      status: "accepted",
      $or: [{ toUserId: loggedInUser._id }, { fromUserId: loggedInUser._id }],
    })
      .populate("fromUserId", USER_SAFE_DATA)
      .populate("toUserId", USER_SAFE_DATA);

    const data = connectionRequests.map((row) =>
      row.fromUserId._id.equals(loggedInUser._id) ? row.toUserId : row.fromUserId
    );

    res.json({ data });
  } catch (err) {
    res.status(400).send("ERROR: " + err.message);
  }
});

module.exports = userRouter;
```

Note `.equals()` again: comparing ObjectIds with `===` would always be false ([Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md)).

---

## populate isn't free: the N+1 problem

`populate` is **not** a join inside MongoDB. Mongoose runs the main query, collects all the referenced IDs, then runs **one extra query per populated path** (`User.find({ _id: { $in: [...] } })`) and stitches the results together in Node.js.

That's efficient: one extra query per **path**, not per document. Compare it with the trap it saves you from, the **N+1 query problem**:

```javascript
// ❌ N+1: one query for the requests, then one more query PER request
const requests = await ConnectionRequest.find({ toUserId: me });
for (const r of requests) {
  r.sender = await User.findById(r.fromUserId); // 100 requests = 101 queries
}
```

For heavy reporting queries, MongoDB's **`$lookup`** aggregation stage can do the join **inside** the database in a single round trip.

## Try it on its own

`ref` and `populate` are easiest to see with a classic example: books that point to their author. Nothing here depends on DevTinder.

It uses **mongodb-memory-server**, which starts a throwaway MongoDB inside the script, so you need no Atlas account and no local install:

```bash
mkdir try-it && cd try-it
npm init -y
npm install mongoose mongodb-memory-server
```

(The first run downloads a MongoDB binary, so it takes a minute.)

```javascript
// populate-demo.js: ref + populate with authors and books
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

const Author = mongoose.model("Author", new mongoose.Schema({ name: String, country: String }));

const Book = mongoose.model(
  "Book",
  new mongoose.Schema({
    title: String,
    // store only the author's _id, and tell Mongoose which model it points to
    author: { type: mongoose.Schema.Types.ObjectId, ref: "Author" },
  })
);

async function main() {
  const mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());

  const ruskin = await Author.create({ name: "Ruskin Bond", country: "India" });
  await Book.create({ title: "The Blue Umbrella", author: ruskin._id });

  // without populate: author is just an ObjectId
  const plain = await Book.findOne().lean();
  console.log("plain:    ", plain.author);

  // with populate: Mongoose runs a second query and swaps the id for the document
  const full = await Book.findOne().populate("author").lean();
  console.log("populated:", full.author);

  // pick only the fields you need (always do this for user data)
  const slim = await Book.findOne().populate("author", "name").lean();
  console.log("slim:     ", slim.author);

  await mongoose.disconnect();
  await mongo.stop();
}

main();
```

Run `node populate-demo.js` (your ids will differ):

```
plain:     new ObjectId('6b122e5e90d318b5e4a804dc')
populated: {
  _id: new ObjectId('6b122e5e90d318b5e4a804dc'),
  name: 'Ruskin Bond',
  country: 'India',
  __v: 0
}
slim:      { _id: new ObjectId('6b122e5e90d318b5e4a804dc'), name: 'Ruskin Bond' }
```

- The book stores **only the author's `_id`**. That's the "reference" in `ref`: like a library card that says "see shelf 12", not a copy of the whole book.
- **`populate("author")`** tells Mongoose: "look in the `Author` model (from `ref`) for this id and put the document here." Behind the scenes that's a second query.
- **`populate("author", "name")`** returns only the fields you list (plus `_id`). In DevTinder this is why `fromUserId` is populated with a safe field list, never with the password hash.

---

## Common mistakes

- **Typos in status values** in queries (`"intrested"`): the query silently matches nothing.
- **Reviewing with only `_id`**: anyone could accept anyone's request. Always include `toUserId: me` and `status: "interested"`.
- **Populating without a field list**: you leak password hashes and emails.
- **Returning `fromUserId` for every connection**: shows yourself instead of the other person.
- **Querying inside a loop** (N+1) instead of using `populate` or `$in`.

---

## Key takeaways

- Think an API through: **who** is calling, **what inputs** are allowed, **what must be true**, **how the query enforces it**, **what each outcome returns**.
- Put ownership and state checks **in the query** (`_id` + `toUserId` + `status`), and return the same 404 for every failure.
- **`ref`** says which model an ID belongs to; **`populate(path, fields)`** replaces the ID with selected fields of that document.
- Always populate with a **safe field list**.
- In the connections list, return **the other user**, compared with `.equals()`.
- `populate` costs **one extra query per path**; avoid N+1 loops; use `$lookup` for heavy joins.

---

## Interview questions

<details>
<summary><b>Q1.</b> What do <code>ref</code> and <code>populate</code> do in Mongoose?</summary>

`ref` in a schema tells Mongoose which model an `ObjectId` field refers to. `populate(path, select)` then replaces those IDs in query results with the referenced documents (optionally only selected fields). It's Mongoose's way of resolving relationships between collections, similar to a JOIN.

</details>

<details>
<summary><b>Q2.</b> Is <code>populate</code> a database join?</summary>

No. Mongoose runs the main query, then issues an **additional query per populated path** (`find({ _id: { $in: ids } })`) and merges the results in application memory. A true server-side join in MongoDB is the **`$lookup`** stage of the aggregation pipeline.

</details>

<details>
<summary><b>Q3.</b> What is the N+1 query problem?</summary>

Fetching a list with one query (1), then running another query for **each** item (N) to load related data. It produces N+1 round trips, which gets slow as N grows. Fix it by batching: `populate`, an `$in` query for all related IDs, or a `$lookup`/JOIN.

</details>

<details>
<summary><b>Q4.</b> How do you make sure a user can only accept requests sent to them?</summary>

Never trust IDs from the client to establish identity. Take the user from the authenticated token (`req.user`), and include ownership in the query: `findOne({ _id: requestId, toUserId: req.user._id, status: "interested" })`. If no document matches, return 404, without revealing whether the request exists but belongs to someone else.

</details>

<details>
<summary><b>Q5.</b> What is IDOR?</summary>

**Insecure Direct Object Reference**: an API that lets a user act on an object just by changing its ID in the request (`/request/review/accepted/<someone-else's-request>`), without checking ownership. It's one of the most common API vulnerabilities. Prevent it by checking ownership on the server for every object access, as the review query does with `toUserId: req.user._id`.

</details>

<details>
<summary><b>Q6.</b> How do you populate multiple paths, or nested paths?</summary>

Chain calls (`.populate("fromUserId", fields).populate("toUserId", fields)`) or pass an array/object: `.populate([{ path: "fromUserId", select: fields }, { path: "toUserId", select: fields }])`. For nested population, use `{ path: "author", populate: { path: "company" } }`.

</details>

---

## What's next

Users can send, review and list requests. The last backend piece is the **feed**: which profiles should a user see? In [Chapter S2 14: Building Feed API and Pagination](../Chapter%20S2%2014%20Building%20Feed%20API%20and%20Pagination/README.md) you'll build it, excluding everyone they've already interacted with, and add **pagination**.
