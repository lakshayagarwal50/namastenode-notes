# Chapter S2 06: Database, Schema, Models & Mongoose

So far DevTinder's routes only send back text. Now it gets a memory. In this chapter you'll connect the Express app to MongoDB with **Mongoose**, describe what a user looks like with a **schema**, create a **model**, and save your first user. You'll also learn to keep your database password out of your code.

> [!NOTE]
> **In this chapter you'll learn**
> - what Mongoose is, and why we use it on top of the MongoDB driver
> - how to connect to MongoDB **before** the server starts listening
> - how to store secrets like the connection string in **environment variables**
> - **schemas**, **models** and **documents**, and how they relate
> - how to save a document, and what the automatic `_id` and `__v` fields are
>
> **Before you start:** read [Chapter 13: Creating a database & mongodb](../Chapter%2013%20-%20Creating%20a%20database%20%26%20mongodb/README.md) (MongoDB Atlas and the driver) and [Chapter S2 05: Middlewares and Error Handlers](../Chapter%20S2%2005%20Middlewares%20and%20Error%20Handlers/README.md).

---

## What is Mongoose?

In [Chapter 13: Creating a database & mongodb](../Chapter%2013%20-%20Creating%20a%20database%20%26%20mongodb/README.md) you used the official `mongodb` driver. It works, but it accepts **anything**: a user with `age: "banana"` or a missing email is saved without complaint.

**Mongoose** is an **ODM** (Object Data Modeling) library that sits on top of the driver and adds:

- **schemas**: a description of what each document must look like
- **validation**: rejecting bad data before it reaches the database ([Chapter S2 08: Data Sanitization & Schema Validations](../Chapter%20S2%2008%20Data%20Sanitization%20%26%20Schema%20Validations/README.md))
- **type casting**: `"22"` becomes the number `22` when the schema says `Number`
- **models** with handy methods (`User.find`, `User.findById`...)
- **middleware/hooks** (`pre("save")`: [Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md)) and relationships with `populate` ([Chapter S2 13: ref, Populate and Thought Process of writing API's](../Chapter%20S2%2013%20ref%2C%20Populate%20and%20Thought%20Process%20of%20writing%20API%27s/README.md))

```bash
npm install mongoose
```

---

## Step 1: Keep the connection string secret

Your connection string contains your database username and password ([Chapter 13: Creating a database & mongodb](../Chapter%2013%20-%20Creating%20a%20database%20%26%20mongodb/README.md)). It must never be written into code that goes to GitHub. Use an **environment variable**: a value given to the program from **outside** the code.

Create a `.env` file in the project root:

```bash
# .env
MONGODB_URI=mongodb+srv://devUser:MyS3cretPass@cluster0.ab1cd.mongodb.net/devTinder
PORT=3000
```

Add it to `.gitignore` right away:

```
node_modules/
.env
```

Then load it. Two options:

```bash
# Option 1: Node.js 20.6+ can read .env itself
node --env-file=.env src/app.js
```

```javascript
// Option 2: the dotenv package (npm install dotenv), first line of app.js
require("dotenv").config();
```

Either way, the values are now available as `process.env.MONGODB_URI` and `process.env.PORT`.

> [!TIP]
> Commit a `.env.example` file with the variable **names** but fake values, so teammates know what to set up: `MONGODB_URI=your-connection-string-here`.

---

## Step 2: Connect to MongoDB

Keep the connection logic in its own file:

```javascript
// src/config/database.js
const mongoose = require("mongoose");

const connectDB = async () => {
  await mongoose.connect(process.env.MONGODB_URI);
};

module.exports = connectDB;
```

And start the server **only after** the database is connected:

```javascript
// src/app.js
const express = require("express");
const connectDB = require("./config/database");

const app = express();

connectDB()
  .then(() => {
    console.log("Database connection established");
    app.listen(process.env.PORT || 3000, () => {
      console.log("Server is listening on port 3000");
    });
  })
  .catch((err) => {
    console.error("Database cannot be connected:", err.message);
    process.exit(1); // no database = no app; stop with an error code
  });
```

Why connect first? If the server starts listening before the database is ready, the first requests arrive, try to read users, and fail. Connecting first means that by the time anyone can reach the API, the database works.

> [!WARNING]
> Older tutorials (and the original lectures) pass options like `{ useNewUrlParser: true, useUnifiedTopology: true }` to `mongoose.connect`. They were needed in Mongoose 5, did nothing in Mongoose 6–8, and in **Mongoose 9** (the current version) they make the connection **fail**: `MongoParseError: options usenewurlparser, useunifiedtopology are not supported`. Leave them out.

---

## Step 3: Schema, model and document

These three words come up constantly. Here's how they relate:

| Term | What it is | Analogy |
|---|---|---|
| **Schema** | a description of the fields, their types and rules | an **architect's blueprint** for a house |
| **Model** | a class built from the schema, tied to one collection; you use it to query and create documents | the **construction company** that builds and finds houses from that blueprint |
| **Document** | one record: one instance of the model | **one actual house** |

### The schema

```javascript
// src/models/user.js
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  firstName: { type: String },
  lastName: { type: String },
  emailId: { type: String },
  password: { type: String },
  age: { type: Number },
  gender: { type: String },
});
```

Each key is a field; `type` says what kind of value it holds. Common types: `String`, `Number`, `Boolean`, `Date`, `Array` (`[String]`), `mongoose.Schema.Types.ObjectId` (a reference to another document). In [Chapter S2 08: Data Sanitization & Schema Validations](../Chapter%20S2%2008%20Data%20Sanitization%20%26%20Schema%20Validations/README.md) you'll add rules like `required`, `unique`, `minLength` and custom validation.

### The model

```javascript
const User = mongoose.model("User", userSchema);
module.exports = User;
```

`mongoose.model("User", ...)` creates the model **and** decides the collection name: Mongoose **lowercases and pluralizes** the model name, so `"User"` is stored in the **`users`** collection (and `"ConnectionRequest"` in `connectionrequests`). That's why you'll see `users` in Compass, not `User`. By convention, model names are **singular** and **capitalized**.

---

## Step 4: Save your first user

A signup route that saves a hardcoded user (in [Chapter S2 07: Diving into APIs](../Chapter%20S2%2007%20Diving%20into%20APIs/README.md) the data will come from the request body):

```javascript
// src/app.js
const User = require("./models/user");

app.post("/signup", async (req, res) => {
  // create a document (an instance of the model)
  const user = new User({
    firstName: "Akshay",
    lastName: "Saini",
    emailId: "akshay@saini.com",
    password: "akshay@123",
    age: 22,
  });

  try {
    await user.save(); // insert it into the users collection
    res.send("User added successfully");
  } catch (err) {
    res.status(400).send("Error saving the user: " + err.message);
  }
});
```

- `new User({...})` creates the document **in memory**. Mongoose already gives it an `_id` and casts the values to the schema types.
- `user.save()` sends it to MongoDB. It returns a **Promise**, so `await` it, and wrap it in `try/catch` because it can fail (validation errors, duplicate emails, network problems).
- **Never store a plain-text password** like this in a real app. It's only here until [Chapter S2 09: Encrypting Passwords](../Chapter%20S2%2009%20-%20Encrypting%20Passwords/README.md), where you'll hash it.

Send a POST to `/signup` with Postman, then open Compass: the user is in `devTinder → users`.

```mermaid
flowchart LR
    S["new mongoose.Schema({...})<br/>fields, types, rules"] --> M["mongoose.model('User', schema)<br/>Model = class for the 'users' collection"]
    M --> D["new User({...})<br/>document in memory,<br/>_id already created"]
    D --> V{"save():<br/>validation passes?"}
    V -- "no" --> ERR(["ValidationError"])
    V -- "yes" --> DB[("MongoDB<br/>users collection<br/>{_id, ..., __v: 0}")]
```

<details>
<summary><b>Walkthrough:</b> From schema to a saved document</summary>

1. **Schema.** `new mongoose.Schema({...})` describes the **shape** of a document: field names, types, defaults and rules like `required` or `minLength`. MongoDB itself doesn't enforce this; Mongoose does, in your app.
2. **Model.** `mongoose.model('User', schema)` creates a **class** tied to the `users` collection. Queries like `User.find()` live on the model.
3. **Document.** `new User({...})` creates an **instance in memory**. Mongoose already generates the `_id` here, before anything goes to the database, and casts values to the schema types (for example `"22"` becomes `22` for a Number).
4. **`save()` validates first.** Mongoose checks every rule in the schema. Nothing is sent to MongoDB until validation passes.
5. **Invalid → `ValidationError`.** The promise rejects with details for each failing field. Catch it and return a `400` to the client.
6. **Valid → stored.** The document is written to the `users` collection with its `_id` and `__v: 0` (Mongoose's version key).

</details>

---

## The automatic fields: `_id` and `__v`

Your saved document looks like this:

```json
{
  "_id": "6702a1f4c3e9b8a1d2f4e5a6",
  "firstName": "Akshay",
  "lastName": "Saini",
  "emailId": "akshay@saini.com",
  "password": "akshay@123",
  "age": 22,
  "__v": 0
}
```

You didn't define `_id` or `__v`. Where did they come from?

### `_id`

- Every MongoDB document must have a **unique `_id`**: its primary key ([Chapter 12: Databases SQL and NoSQL](../Chapter%2012%20-%20Databases%20%20SQL%20and%20NoSQL/README.md)).
- If you don't provide one, it's generated as an **ObjectId** ([Chapter 13: Creating a database & mongodb](../Chapter%2013%20-%20Creating%20a%20database%20%26%20mongodb/README.md)). With Mongoose, it's created on **your side** the moment you call `new User(...)`, so `user._id` exists even before `save()`.
- Inserting two documents with the same `_id` fails with a **duplicate key error**.

### `__v`

- `__v` is the **version key**, added by **Mongoose** (not by MongoDB; plain driver inserts don't have it).
- It does **not** count every update. It changes only when you `save()` a document after modifying an **array** in a way that could conflict with someone else's change at the same time (like removing an item, which shifts the positions of the others).
- Query-style updates such as `updateOne` and `findByIdAndUpdate` never change it.

If you want "reject my save if anyone changed this document since I loaded it" for every field, Mongoose offers `optimisticConcurrency: true` in the schema options. For DevTinder, you can simply ignore `__v`.

---

## Recommended folder structure

```
devTinder-backend/
├── .env                 ← secrets (in .gitignore)
├── .gitignore
├── package.json
└── src/
    ├── app.js           ← creates the app, connects the DB, starts listening
    ├── config/
    │   └── database.js  ← connectDB()
    ├── models/
    │   └── user.js      ← schemas and models
    ├── middlewares/
    │   └── auth.js      ← userAuth (chapter S2 10)
    ├── routes/          ← routers (chapter S2 11)
    └── utils/
        └── validation.js
```

Separating **config**, **models**, **routes** and **middlewares** keeps each file small and easy to find.

---

## Common mistakes

- **Hardcoding the connection string** (and pushing it to GitHub). Use `.env` + `.gitignore`.
- **Calling `app.listen` before the database connects**: early requests fail.
- **Passing old connect options** (`useNewUrlParser`...) on Mongoose 9: the connection fails.
- **Forgetting `await`** on `save()`: the response is sent before the save finishes, and errors aren't caught.
- **Looking for a `User` collection** in Compass: it's called `users`.

---

## Key takeaways

- **Mongoose** is an **ODM** on top of the MongoDB driver: schemas, validation, casting, models, hooks and `populate`.
- Keep secrets in **environment variables** (`.env`, loaded with `--env-file` or `dotenv`), never in code.
- **Connect to the database first**, then start the server.
- **Schema** = blueprint, **model** = class tied to a collection, **document** = one record.
- Model `"User"` → collection **`users`**.
- `_id` is a unique ObjectId created on your side; `__v` is Mongoose's version key, changed only by certain array updates on `save()`.

---

## Interview questions

<details>
<summary><b>Q1.</b> What is Mongoose, and why use it instead of the MongoDB driver?</summary>

Mongoose is an **ODM** (Object Data Modeling) library for MongoDB and Node.js. On top of the driver it adds **schemas** (structure and types), **validation**, type **casting**, **models** with query helpers, **middleware hooks** (`pre`/`post`), **virtuals** and **population** of references. The driver is lighter and more flexible; Mongoose gives structure and safety for application data.

</details>

<details>
<summary><b>Q2.</b> What is the difference between a schema and a model in Mongoose?</summary>

A **schema** defines the **shape** of documents: fields, types, defaults, validators, indexes. A **model** is a class **compiled from a schema** and bound to a collection; you use it to create documents and run queries (`User.find()`, `new User({...}).save()`). One schema can be used to build a model; the model is what you interact with.

</details>

<details>
<summary><b>Q3.</b> What is the <code>__v</code> field?</summary>

It's Mongoose's **version key**. Mongoose increments it on `save()` when array changes could conflict with concurrent updates (for example, removing array items), so a conflicting save can be detected. It isn't incremented on every update, and query updates like `updateOne`/`findByIdAndUpdate` don't touch it. It can be renamed or disabled with the `versionKey` schema option.

</details>

<details>
<summary><b>Q4.</b> Why should you connect to the database before calling <code>app.listen()</code>?</summary>

So the API never accepts requests it can't serve. If the server listens first, early requests may hit routes that query the database before the connection is ready and fail. Connecting first (and exiting if it fails) also makes deployment errors obvious immediately.

</details>

<details>
<summary><b>Q5.</b> How do you manage environment variables in Node.js?</summary>

Read them from `process.env`. In development, keep them in a `.env` file (git-ignored) and load it with `node --env-file=.env` (Node 20.6+) or the `dotenv` package. In production, set them through the hosting platform, the process manager or a secrets manager. Commit a `.env.example` with variable names only.

</details>

<details>
<summary><b>Q6.</b> How does Mongoose decide a model's collection name?</summary>

It **lowercases and pluralizes** the model name: `mongoose.model("User", schema)` uses the `users` collection, and `"ConnectionRequest"` uses `connectionrequests`. You can set a name explicitly with a third argument, `mongoose.model("User", schema, "my_users")`, or the `collection` schema option.

</details>

<details>
<summary><b>Q7.</b> What does <code>save()</code> do, and what's the difference from <code>Model.create()</code>?</summary>

`doc.save()` validates the document and inserts it (or updates it if it already exists in the database). `Model.create(data)` is a shortcut that creates a new document from `data` and calls `save()` for you. Both run validation and `save` middleware, and both return Promises.

</details>

---

## What's next

The signup route saves a hardcoded user. In [Chapter S2 07: Diving into APIs](../Chapter%20S2%2007%20Diving%20into%20APIs/README.md) you'll make it **dynamic**: read the user from the request body, and build the APIs to fetch, update and delete users.
