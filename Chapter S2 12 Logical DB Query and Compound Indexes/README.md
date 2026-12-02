# DevTinder Project - Logical DB and Compound Indexes

## Code Demonstration Link

* [DevTinder Backend Repository](https://github.com/akshadjaiswal/devTinder-backend) Project

## Overview
Today's learning covers advanced concepts in MongoDB and Mongoose, including creating a connection request schema with strict validations, building an API to handle connection requests, and using `.pre` middleware for additional checks.

---

## 1. Connection Request Schema

### Key Features:
- **Schema Fields**:
  - `fromUserId`: The ID of the user sending the connection request.
  - `toUserId`: The ID of the user receiving the connection request.
  - `status`: The status of the request, restricted to specific values.

- **Status Validation**:
  - Only the following statuses are allowed:
    - `ignore`
    - `interested`
    - `accepted`
    - `rejected`
  - Any other value will throw a validation error using the `enum` type.

> [!NOTE]
> **What the schema looks like**
>
> ```javascript
> const connectionRequestSchema = new mongoose.Schema(
>   {
>     fromUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
>     toUserId:   { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
>     status: {
>       type: String,
>       required: true,
>       enum: {
>         values: ["ignored", "interested", "accepted", "rejected"],
>         message: "{VALUE} is an incorrect status type",
>       },
>     },
>   },
>   { timestamps: true }
> );
> ```
>
> Notice `ignored` here vs. `ignore` in the list above. Use **one** spelling everywhere (see the note in Chapter S2 11).


- **Custom Validators**:
  - Ensure only the predefined status values are accepted.
  - Provide meaningful error messages for invalid inputs.

---

## 2. API to Send Connection Requests

### Endpoint:
- **`POST /request/send/:status/:toUserId`**

### Key Validations:
1. **Allowed Statuses**:
   - Only "ignored" and "interested" statuses are allowed for this API.

2. **Duplicate Requests**:
   - Ensure that only one connection request can exist between two users, regardless of the direction (`fromUserId` to `toUserId` or vice versa).
   - If a request already exists, respond with a status indicating it was sent previously.

> [!TIP]
> **The duplicate check in code**
>
> ```javascript
> const existing = await ConnectionRequest.findOne({
>   $or: [
>     { fromUserId, toUserId },
>     { fromUserId: toUserId, toUserId: fromUserId },
>   ],
> });
> if (existing) {
>   return res.status(409).json({ message: "Connection request already exists" });
> }
> ```
>
> `409 Conflict` is the most fitting status code for "this already exists". Also check that `toUserId` belongs to a real user (`User.findById`), or people can send requests to random IDs.


3. **Database Operation**:
   - Adds the `fromUserId`, `toUserId`, and `status` to the database upon successful validation.

---

## 3. `.pre` Middleware in Mongoose Schema

### Key Logic:
- **Prevent Self-Requests**:
  - Use `.pre` middleware in the Mongoose schema to validate that the `fromUserId` is not the same as the `toUserId`.
  - Throw an error if the condition (`fromUserId !== toUserId`) is not met.

> [!CAUTION]
> **Bug trap: `===` / `!==` doesn't work on ObjectIds**
>
> `fromUserId` and `toUserId` are `ObjectId` **objects**. Two different objects are never `===`, even with the same value, so `fromUserId !== toUserId` is **always true** and the self-request check never fires. Compare with `.equals()`:
>
> ```javascript
> connectionRequestSchema.pre("save", function () {
>   if (this.fromUserId.equals(this.toUserId)) {
>     throw new Error("You cannot send a connection request to yourself");
>   }
> });
> ```
>
> Use a regular `function` (not an arrow) so that `this` is the document.


### Benefits of Using `.pre` Middleware:
- Centralized validation logic directly within the schema.
- Ensures the database remains consistent by preventing invalid operations at the schema level.


### Lifecycle of a connection request

```mermaid
stateDiagram-v2
    [*] --> interested: A sends "interested" to B
    [*] --> ignored: A swipes "ignore" on B
    interested --> accepted: B accepts
    interested --> rejected: B rejects
    ignored --> [*]
    accepted --> [*]
    rejected --> [*]
```

<details>
<summary><b>Walkthrough:</b> The states a connection request can be in</summary>

1. **Start: no request.** User A sees user B in the feed. There's no document between them yet.
2. **A swipes right → `interested`.** The send API creates a ConnectionRequest `{ fromUserId: A, toUserId: B, status: 'interested' }`. It now appears in B's *received requests*.
3. **A swipes left → `ignored`.** Also saved as a document, so B never appears in A's feed again. It's a **final** state: B is never notified.
4. **B reviews: `accepted`.** Only the **receiver** can review, and only while the status is `interested`. Accepting makes it a connection for both users.
5. **B reviews: `rejected`.** Also final. The request disappears from B's list.
6. **Why model it this way.** Every allowed move is a rule your API enforces: *send* accepts only `ignored` / `interested`, and *review* accepts only `accepted` / `rejected` on an `interested` request addressed to the logged-in user. Anything else is a `400`.

</details>

Only `ignored` and `interested` can be **created** (send API); only an `interested` request can be **reviewed** (accept/reject API), and only by its receiver.

## 4. Indexing in MongoDB

### What is an Index?
- An index is a data structure that improves the speed of data retrieval operations on a database table or collection.
- It acts like a "table of contents" for your database, enabling faster searches.

### Real-World Example:
- Searching for a common name like "Virat" among hundreds of entries can take significant time without an index.
- An index allows the database to find all matching entries much faster, reducing API response times.

### Automatic Indexing:
- Fields marked with `unique: true` in a schema automatically have an index created for them by MongoDB.

> [!NOTE]
> **Clarification: Mongoose creates that index, not MongoDB**
>
> MongoDB automatically indexes only the **`_id`** field. For `unique: true` (or `index: true`), **Mongoose** sends a `createIndex` command when the app starts (the `autoIndex` option, on by default). In production, teams often turn `autoIndex` off and create indexes deliberately, because building an index on a big collection is expensive.

  - Example: Unique fields like `email` or `username`.

### Custom Indexing:
- Use `index: true` in the schema to create indexes for fields that are frequently queried but not marked as unique.
- Indexing non-unique fields like `firstname` can significantly improve query performance.

---

## 5. Compound Indexes

### What are Compound Indexes?
- Compound indexes are indexes created on multiple fields in a collection.
- They improve the performance of queries that filter or sort on multiple fields.

> [!TIP]
> **The compound index for this chapter**
>
> ```javascript
> connectionRequestSchema.index({ fromUserId: 1, toUserId: 1 });
> ```
>
> **Field order matters.** This index helps queries on `fromUserId` alone, or on `fromUserId` + `toUserId`, but **not** queries on `toUserId` alone (an index is used from the left, like a phone book sorted by last name, then first name). The "requests received" API filters by `toUserId`, so it benefits from its own index: `connectionRequestSchema.index({ toUserId: 1, status: 1 })`.


### Use Cases:
- Queries involving multiple fields, such as filtering users by `city` and `age`.
- Sorting results efficiently when multiple conditions are applied.

### Benefits:
- Faster data retrieval for complex queries.
- Reduced latency in API responses.

---

## 6. Limitations and Trade-Offs of Indexing

### Why Not Create Too Many Indexes?
1. **Storage Overhead**:
   - Each index consumes additional disk space, increasing the overall size of the database.

2. **Write Performance Impact**:
   - Creating and maintaining indexes adds overhead to write operations (insert, update, delete).

3. **Index Maintenance**:
   - The database must update all relevant indexes whenever a document is modified, leading to slower write operations.

### Best Practices:
- Index only the fields that are queried frequently.
- Use compound indexes strategically to cover complex queries.
- Regularly monitor and optimize indexes to balance performance and resource usage.

---

## Conclusion
These enhancements improve the robustness of the DevTinder app by ensuring data integrity and adding meaningful validations. The use of enums, compound validations, and middleware demonstrates effective use of Mongoose and MongoDB features for scalable application development.
