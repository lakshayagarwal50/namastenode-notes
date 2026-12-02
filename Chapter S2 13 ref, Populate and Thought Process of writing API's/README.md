# DevTinder Project - ref, populate and Thought process for writing API's

## Code Demonstration Link

* [DevTinder Backend Repository](https://github.com/akshadjaiswal/devTinder-backend) Project
---

## Overview
Today's focus is on using `ref`, `populate`, and implementing a structured thought process for writing APIs. The work involves building an API to review and update the status of a connection request.


## API Details

### Endpoint:
- **POST `/request/review/:status/:requestId`**

### Purpose:
- To accept or reject a connection request by updating its status based on specific conditions.

---

## Thought Process for API Development

### Steps:

1. **Getting the Logged-In User**:
   - Identify the user making the request using authentication mechanisms (e.g., JWT or session).

2. **Retrieving Parameters**:
   - Extract `status` and `requestId` from the API parameters.

3. **Validating Input**:
   - Ensure that the `status` parameter only contains valid values:
     - Allowed values: `accepted` or `rejected`.
   - Return an error response if the `status` is invalid.

4. **Searching for the Connection Request**:
   - Query the database to find a connection request that:
     - Matches the provided `requestId`.
     - Has the `toUserId` field equal to the logged-in user's ID.
     - Has the `status` set to `interested`.

5. **Updating the Status**:
   - If a matching connection request is found, update its `status` field to the new value provided in the parameters.
   - Respond with a success message or the updated connection request data.


```javascript
    requestRouter.post(
    "/request/review/:status/:requestId",
    userAuth,
    async (req, res) => {
        try {
        const loggedInUser = req.user;
        const { status, requestId } = req.params;

        //Validate Status
        const allowedStatuses = ["accepted", "rejected"];
        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
            message: "Invalid Status or Status not allowed",
            success: false,
            });
        }

        //validating the request
        const connectionRequest = await ConnectionRequestModel.findOne({
            _id: requestId,
            toUserId: loggedInUser._id,
            status: "intrested",
        });

        if (!connectionRequest) {
            return res.status(404).json({
            message: "request not found ",
            success: false,
            });
        }

        connectionRequest.status = status;
        const data = await connectionRequest.save();

        res.status(200).json({
            message: "Connection request " + status,
            data,
            success: true,
        });
        } catch (error) {
        res.status(400).send("ERROR:" + error.message);
        }
    }
    );
```

> [!CAUTION]
> **Bug: `"intrested"` is misspelled in the query**
>
> The schema stores `"interested"`, but this query looks for `status: "intrested"`. It matches **nothing**, so every review attempt returns *404 request not found*. The same typo is in the "requests received" query below. Fix the spelling in both places (and consider a shared constant such as `STATUS.INTERESTED` so typos can't happen).

### Review flow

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

## Key Concepts

### 1. `ref` and `populate` in Mongoose
- **`ref`**:
  - Defines relationships between collections in MongoDB.
  - Used to reference documents from other collections (e.g., linking `toUserId` and `fromUserId` to the User collection).

- **`populate`**:
  - Populates referenced fields with actual document data instead of just IDs.
  - Simplifies retrieving related data in a single query.

 
## API Details (UserSide)

### Endpoint:
- **GET `/user/requests/received`**

### Purpose:
- Fetch all pending connection requests where the logged-in user is the recipient (`toUserId`) and the request status is `interested`.

---

## Thought Process for API Development

### Steps:

1. **Setting up the User Router**:
   - Create a dedicated router for user-related operations to improve modularity and organization.

2. **Authenticating the API**:
   - Apply authentication middleware to ensure the user is logged in before processing the request.
   - Use tokens (e.g., JWT) to validate and retrieve the logged-in user.

3. **Fetching Connection Requests**:
   - Query the `ConnectionRequest` collection to retrieve all requests with:
     - `toUserId` matching the logged-in user's ID.
     - `status` set to `interested`.

4. **Building Relationships Between Schemas**:
   - Use `ref` in the `ConnectionRequest` schema to reference the `User` schema for the `fromUserId` field.
   - Populate the `fromUserId` field to retrieve the related user's data.

5. **Returning Specific Fields**:
   - Use `populate` to fetch only the `firstName` and `lastName` of the `fromUserId` user.
   - Exclude unnecessary fields to optimize the response payload.

> [!NOTE]
> **Two mismatches in the code below**
>
> - The route is spelled **`/user/requests/recieved`**, but the API list says `/user/requests/received`. A frontend calling the correct spelling gets a 404.
> - The query uses `"intrested"` (see the bug note above).
>
> Also, `find()` always returns an **array** (empty if nothing matches), so `if (connectionRequests)` is always true. That's harmless here, but the check doesn't do anything.


```javascript

    //Setting Reference
    fromUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    //Popuating Data
    userRouter.get("/user/requests/recieved", userAuth, async (req, res) => {
    try {
        const loggedInUser = req.user;
        const connectionRequests = await ConnectionRequestModel.find({
        toUserId: loggedInUser._id,
        status: "intrested",
        }).populate("fromUserId", ["firstName", "lastName"]);
        if (connectionRequests) {
        return res.status(200).json({
            connectionRequests,
        });
        }
    } catch (error) {
        res.status(400).send("ERROR:" + error.message);
    }
    });
```
---

## API Details

### Endpoint:
- **GET `/user/connections`**

### Purpose:
- Fetch all accepted connection requests where the logged-in user is either the sender (`fromUserId`) or the receiver (`toUserId`).

---

## Thought Process for API Development

### Steps:

1. **Fetching Connection Requests**:
   - Query the `ConnectionRequest` collection to retrieve requests that:
     - Have `status` set to `"accepted"`.
     - Include the logged-in user’s ID in either the `toUserId` or `fromUserId` fields.

2. **Data Relationships**:
   - Use relationships between the `ConnectionRequest` and `User` schemas to retrieve additional user data if necessary.
   - Leverage Mongoose’s `populate` method to enhance the data with user details.

3. **Returning Results**:
   - Filter and return all matching connection requests as part of the response.
   - Optimize the response payload by including only relevant fields (e.g., user names, IDs).

```javascript

userRouter.get("/user/connections", userAuth, async (req, res) => {
  try {
    const loggedInUser = req.user;

    const connectionRequests = await ConnectionRequestModel.find({
      $or: [
        { toUserId: loggedInUser._id, status: "accepted" },
        { fromUserId: loggedInUser._id, status: "accepted" },
      ],
    }).populate("fromUserId", USER_SAFE_DATA);

    const data = connectionRequests.map((row) => row.fromUserId);

    res.status(200).json({
      data,
    });
  } catch (error) {
    res.status(400).send("ERROR :" + error.message);
  }
});

```


---


> [!CAUTION]
> **Bug: the connections API can return yourself instead of your connection**
>
> The query finds accepted requests where you are **either** sender or receiver, but then always returns `row.fromUserId`. For requests **you sent**, `fromUserId` is **you**, so your own profile shows up in your connection list and the other person is missing. Also `USER_SAFE_DATA` isn't defined in the snippet. Fixed version:

```javascript
const USER_SAFE_DATA = "firstName lastName photoUrl age gender about skills";

userRouter.get("/user/connections", userAuth, async (req, res) => {
  try {
    const me = req.user._id;

    const rows = await ConnectionRequestModel.find({
      status: "accepted",
      $or: [{ toUserId: me }, { fromUserId: me }],
    })
      .populate("fromUserId", USER_SAFE_DATA)
      .populate("toUserId", USER_SAFE_DATA);

    // return "the other person" in each connection
    const data = rows.map((row) =>
      row.fromUserId._id.equals(me) ? row.toUserId : row.fromUserId
    );

    res.json({ data });
  } catch (error) {
    res.status(400).send("ERROR: " + error.message);
  }
});
```

### What `populate` does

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

> [!NOTE]
> `populate` is **not a join** inside MongoDB. Mongoose runs a **second query** and stitches the results together in Node. It's convenient, but each populated path costs an extra round trip; for heavy reporting queries, MongoDB's `$lookup` aggregation does the join in the database.
