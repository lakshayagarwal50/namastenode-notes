# Chapter S2 08: Data Sanitization & Schema Validations

Never trust data from the client. Users make typos, and attackers send garbage on purpose. In this chapter you'll protect DevTinder's database in layers: **schema validation** with Mongoose, **sanitization** that cleans values, **API-level checks** that decide which fields may change, and the **validator** library for emails, URLs and passwords.

> [!NOTE]
> **In this chapter you'll learn**
> - the difference between **validation** and **sanitization**
> - Mongoose's built-in rules: `required`, `minLength`/`maxLength`, `min`/`max`, `enum`, `default`, `lowercase`, `trim`
> - custom `validate()` functions, and `timestamps`
> - why **`unique` is not a validator**
> - why validators **don't run on updates** by default
> - API-level validation with an **allow-list** of updatable fields
> - the **validator.js** library: `isEmail`, `isURL`, `isStrongPassword`
>
> **Before you start:** read [Chapter S2 06: Database, Schema, Models & Mongoose](../Chapter%20S2%2006%20Database%2C%20Schema%2C%20Models%20%26%20Mongoose/README.md) (schemas) and [Chapter S2 07: Diving into APIs](../Chapter%20S2%2007%20Diving%20into%20APIs/README.md) (the APIs you're protecting).

---

## Validation vs sanitization

- **Validation** checks whether data is **acceptable**, and **rejects** it if not: *"age must be at least 18"*.
- **Sanitization** **cleans** data into a standard form: *"remove spaces around the email and make it lowercase"*.

You need both. Sanitization makes `"  Akshay@Gmail.COM "` and `"akshay@gmail.com"` the same value; validation then checks it's a real email.

---

## Schema-level validation with Mongoose

Here's DevTinder's user schema with all the rules. Each one is explained below.

```javascript
// src/models/user.js
const mongoose = require("mongoose");
const validator = require("validator");

const userSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: true,
      minLength: 3,
      maxLength: 50,
      trim: true,
    },
    lastName: {
      type: String,
      trim: true,
    },
    emailId: {
      type: String,
      required: true,
      unique: true,        // creates a unique INDEX (see below)
      lowercase: true,
      trim: true,
      validate(value) {
        if (!validator.isEmail(value)) {
          throw new Error("Invalid email address: " + value);
        }
      },
    },
    password: {
      type: String,
      required: true,
    },
    age: {
      type: Number,
      min: 18,
    },
    gender: {
      type: String,
      enum: {
        values: ["male", "female", "others"],
        message: "{VALUE} is not a valid gender",
      },
    },
    photoUrl: {
      type: String,
      default: "https://geographyandyou.com/images/user-profile.png",
      validate(value) {
        if (!validator.isURL(value)) {
          throw new Error("Invalid photo URL: " + value);
        }
      },
    },
    about: {
      type: String,
      default: "This is a default about of the user!",
    },
    skills: {
      type: [String],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
```

### The rules

| Option | Works on | What it does |
|---|---|---|
| `required: true` | any type | the field must be present (and not empty for strings) |
| `minLength` / `maxLength` | String | length limits |
| `min` / `max` | Number, Date | value limits |
| `enum` | String, Number | value must be one of a fixed list |
| `default` | any type | value used when none is given |
| `lowercase` / `uppercase` | String | **sanitizer**: converts the case before saving |
| `trim` | String | **sanitizer**: removes spaces at both ends |
| `validate(value)` | any type | your own check; `throw` to reject |
| `timestamps: true` | schema option | adds `createdAt` and `updatedAt`, kept up to date automatically |

We ran this schema against bad input on Mongoose 9. For:

```javascript
new User({ firstName: "  Ak  ", emailId: "  AKSHAY@Gmail.COM ", age: 15, gender: "Male" });
```

Mongoose first **sanitized** the values (`firstName` became `"Ak"`, `emailId` became `"akshay@gmail.com"`, `about` got its default, and `skills` started as an empty array `[]`), then **validation** failed with:

```
firstName → Path `firstName` (`Ak`, length 2) is shorter than the minimum allowed length (3).
age       → Path `age` (15) is less than minimum allowed value (18).
gender    → Male is not a valid gender
```

Two things to learn from this:

1. **Sanitizers run before validators.** `"  Ak  "` was trimmed to `"Ak"` first, so the length check saw 2 characters.
2. **`enum` is case-sensitive.** `"Male"` is rejected because the list has `"male"`. Add `lowercase: true` to the field if you want to accept any capitalization.

> [!CAUTION]
> **Spell option names exactly.** The original course code writes `maxLenght` (with the letters swapped). Mongoose **silently ignores** options it doesn't recognize, so that field has **no maximum length at all**, with no error anywhere. We tested it: `maxLength: 5` rejects `"abcdefgh"`, while `maxLenght: 3` accepts it.

### Custom validators with `validate`

For rules Mongoose doesn't have, write a function. `throw` an error to reject the value:

```javascript
age: {
  type: Number,
  validate(value) {
    if (!Number.isInteger(value)) {
      throw new Error("Age must be a whole number");
    }
  },
},
```

For a fixed list of values, prefer `enum` over a custom function (as `gender` does above): it's shorter, and the error message is cleaner.

---

## `unique` is not a validator

`unique: true` looks like the other rules, but it works completely differently:

- It tells Mongoose to **create a unique index** in MongoDB when the app starts ([Chapter S2 12: Logical DB Query and Compound Indexes](../Chapter%20S2%2012%20Logical%20DB%20Query%20and%20Compound%20Indexes/README.md) explains indexes).
- The **database** enforces it: a duplicate insert fails with **`E11000 duplicate key error`**, a MongoDB error with `err.code === 11000`, not a Mongoose `ValidationError`.

Consequences:

- If the collection **already contains duplicates**, the index can't be created, and duplicates keep getting in.
- Your error handling has to recognise duplicates separately:

```javascript
try {
  await user.save();
} catch (err) {
  if (err.code === 11000) {
    return res.status(409).send("Email already registered");
  }
  res.status(400).send("ERROR: " + err.message);
}
```

---

## Validators don't run on updates (by default)

Everything above runs when you call **`save()`** or **`create()`**. It is **skipped** for query updates like `updateOne`, `updateMany` and `findByIdAndUpdate`, unless you pass **`runValidators: true`**:

```javascript
await User.findByIdAndUpdate(userId, req.body, {
  returnDocument: "after",
  runValidators: true,   // without this, age: 3 would be saved
});
```

Even with `runValidators`, update validators only check the **fields in the update**, and inside a custom `validate()` function, `this` is **not** the document. In [Chapter S2 11: Diving into the APIs and Express router](../Chapter%20S2%2011%20Diving%20into%20the%20APIs%20and%20Express%20router/README.md) the profile-edit API avoids this problem by changing the fields on the loaded document and calling `save()`, which runs every validator normally.

---

## API-level validation

Schema rules protect **what** is stored. API-level checks protect **who can change what**. Right now, `PATCH /user/:userId` lets a client change `emailId` and `password`, which should go through separate, careful flows.

Use an **allow-list**: the fields this endpoint may update.

```javascript
app.patch("/user/:userId", async (req, res) => {
  const data = req.body;

  try {
    const ALLOWED_UPDATES = ["photoUrl", "about", "gender", "age", "skills"];
    const isUpdateAllowed = Object.keys(data).every((key) =>
      ALLOWED_UPDATES.includes(key)
    );
    if (!isUpdateAllowed) {
      throw new Error("Update not allowed");
    }
    if (data.skills && data.skills.length > 10) {
      throw new Error("You can add at most 10 skills");
    }

    const user = await User.findByIdAndUpdate(req.params.userId, data, {
      returnDocument: "after",
      runValidators: true,
    });
    res.send(user);
  } catch (err) {
    res.status(400).send("UPDATE FAILED: " + err.message);
  }
});
```

- `Object.keys(data)` lists the fields the client sent.
- `.every(...)` is `true` only if **every** one of them is in the allow-list.
- Extra rules that don't belong in the schema (like "max 10 skills **per request**") also go here.

---

## validator.js: ready-made checks

Writing a correct email or URL check yourself is surprisingly hard. The **validator** library has dozens of tested functions:

```bash
npm install validator
```

```javascript
const validator = require("validator");

validator.isEmail("akshay@gmail.com");        // true
validator.isURL("https://example.com/me.png"); // true
validator.isStrongPassword("Akshay@123");     // true
validator.isStrongPassword("akshay123");      // false: no uppercase letter, no symbol
```

`isStrongPassword` requires by default: at least **8 characters**, with at least **1 lowercase** letter, **1 uppercase** letter, **1 number** and **1 symbol**. You can change these: `validator.isStrongPassword(pw, { minLength: 10 })`.

In [Chapter S2 09: Encrypting Passwords](../Chapter%20S2%2009%20-%20Encrypting%20Passwords/README.md) you'll use these checks in a `validateSignupData` helper that runs before the password is hashed.

> [!CAUTION]
> **Never put the password in an error message.** Code like `throw new Error("Enter a strong password: " + value)` copies the user's password into the error, and errors usually end up in **log files** and often in the **API response**. Describe the rule instead: `"Password must be 8+ characters with upper, lower, number and symbol"`.

---

## Layers of defence

```mermaid
flowchart LR
    C(["Client sends data"]) --> A["API-level checks<br/>allow-list of fields,<br/>validator.js helpers"]
    A -- "rejected" --> E1(["400 Bad Request"])
    A -- "ok" --> S["Mongoose sanitizers<br/>trim, lowercase, defaults"]
    S --> V["Mongoose validators<br/>required, min/max, enum,<br/>custom validate()"]
    V -- "rejected" --> E2(["400 ValidationError"])
    V -- "ok" --> DB[("MongoDB<br/>unique index")]
    DB -- "duplicate" --> E3(["409 E11000 duplicate key"])
    DB -- "stored" --> OK(["201 / 200"])
```

<details>
<summary><b>Walkthrough:</b> How data is checked before it's stored</summary>

1. **The client sends data.** It may be wrong by accident or malicious on purpose, so every layer assumes nothing.
2. **API-level checks run first, in your route.** The allow-list rejects fields this endpoint shouldn't change, and validator.js checks formats like email and URL. Failing here returns `400` before touching the database.
3. **Mongoose sanitizers clean the values.** `trim` removes surrounding spaces, `lowercase` normalizes case, and `default` fills missing fields. This happens before validation, so validators see clean values.
4. **Mongoose validators enforce the schema rules**: `required`, lengths, `min`/`max`, `enum` and custom `validate()` functions. A failure throws a `ValidationError`, which you answer with `400`. Remember: on updates this layer only runs with `runValidators: true`.
5. **MongoDB enforces the unique index.** Even if two signups with the same email pass every check at the same moment, the database rejects the second with an `E11000` duplicate key error, which you answer with `409 Conflict`.
6. **Only data that passed every layer is stored**, and the API answers `201` (created) or `200`.

</details>

---

## Common mistakes

- **Misspelled options** (`maxLenght`, `minlenght`): silently ignored.
- **Expecting `unique` to give a `ValidationError`**: it's a database error, `code 11000`.
- **No `runValidators: true`** on `findByIdAndUpdate`: invalid updates are saved.
- **Case-sensitive `enum`** without `lowercase: true`: `"Male"` is rejected.
- **Echoing passwords** (or other secrets) in error messages.
- **Only validating in the frontend**: anyone can call the API directly with Postman.

---

## Key takeaways

- **Validation** rejects bad data; **sanitization** cleans it (`trim`, `lowercase`). Sanitizers run first.
- Mongoose rules: `required`, `minLength`/`maxLength`, `min`/`max`, `enum`, `default`, custom `validate()`, plus `timestamps`.
- **`unique` creates an index**; duplicates fail in MongoDB with **E11000** (`err.code === 11000`).
- Validators run on **`save()`/`create()`**, but on query updates **only with `runValidators: true`**.
- Use an **allow-list** at the API level to control which fields each endpoint may change.
- Use **validator.js** for emails, URLs and strong passwords, and never echo passwords in errors.

---

## Interview questions

<details>
<summary><b>Q1.</b> What is the difference between validation and sanitization?</summary>

**Validation** checks whether input meets the rules and rejects it if not (email format, minimum age). **Sanitization** transforms input into a safe, standard form (trimming spaces, lowercasing emails, escaping HTML). Sanitize first so validation works on normalized values, and always do both on the server.

</details>

<details>
<summary><b>Q2.</b> Is <code>unique: true</code> a validator in Mongoose?</summary>

No. It's a shortcut for creating a **unique index** in MongoDB. The database enforces it, so a duplicate causes an `E11000 duplicate key` error (`code 11000`), not a Mongoose `ValidationError`. If duplicates already exist when the index is built, the index creation fails and uniqueness isn't enforced.

</details>

<details>
<summary><b>Q3.</b> Why don't Mongoose validators run on <code>findByIdAndUpdate</code>?</summary>

Query updates send an update command straight to MongoDB without loading the document, so Mongoose's document validation doesn't run by default. Pass `{ runValidators: true }` to run validators on the fields being updated, or load the document, modify it and call `save()`, which runs full validation.

</details>

<details>
<summary><b>Q4.</b> What does <code>timestamps: true</code> do?</summary>

It adds `createdAt` and `updatedAt` fields to the schema. Mongoose sets both when a document is created, and updates `updatedAt` on every save and query update. The field names can be customized: `{ timestamps: { createdAt: 'created_at' } }`.

</details>

<details>
<summary><b>Q5.</b> Should you validate on the frontend, the backend or both?</summary>

**Both, but the backend is mandatory.** Frontend validation improves the user experience (instant feedback), but anyone can bypass it by calling the API directly. Backend validation is the real protection, and the database (unique indexes, schema validation) is the last line of defence.

</details>

<details>
<summary><b>Q6.</b> How would you restrict which fields a user can update?</summary>

Use an **allow-list**: define the updatable fields for that endpoint, check `Object.keys(req.body).every(k => allowed.includes(k))`, and reject the request otherwise. Alternatively, copy only allowed fields into a new object. Sensitive fields like email, password or roles get their own dedicated endpoints.

</details>

<details>
<summary><b>Q7.</b> How do you write a custom validator in Mongoose?</summary>

Add a `validate` function (or `validate: { validator: fn, message: "..." }`) to the field. Return `false` or throw an error to reject the value. For example, `validate(v) { if (!validator.isEmail(v)) throw new Error("Invalid email") }`. Async validators can return a Promise.

</details>

---

## What's next

The user schema is solid, but passwords are still stored as plain text, so anyone who sees the database sees every password. In [Chapter S2 09: Encrypting Passwords](../Chapter%20S2%2009%20-%20Encrypting%20Passwords/README.md) you'll **hash** passwords with bcrypt and build a proper login.
