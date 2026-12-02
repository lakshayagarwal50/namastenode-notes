# DevTinder Project - API Development: Feed API and Pagination

## Code Demonstration Link

* [DevTinder Backend Repository](https://github.com/akshadjaiswal/devTinder-backend) Project
---

## Overview
Today's focus is on enhancing the **Get /user/feed** API by implementing pagination. The API is designed to retrieve user profiles while filtering out specific users and limiting the number of results per request.

---

## API Details

### Endpoint:
- **GET `/user/feed`**

### Purpose:
- Fetch profiles of other users while excluding:
  - The logged-in user.
  - Existing connections.
  - Ignored users.
  - Users who have already received a connection request.

---

## Thought Process for API Development

### 1. Filtering Out Unwanted Users
- Use a **Set data structure** to collect and store the following user IDs:
  - `fromUserId` and `toUserId` from all connection requests associated with the logged-in user.
  - This prevents duplicate filtering and ensures an optimized query.

- Use **MongoDB operators**:
  - **$nin**: Exclude multiple user IDs in a single query.
  - **$ne**: Ensure the logged-in user's profile is not included in the query results.

### 2. Implementing Pagination
- **Why Pagination?**
  - If there are **1000+ users**, returning all users at once would be inefficient.
  - Pagination ensures that only a specific number of users are retrieved per request.

- **Fetching `page` and `limit` from Request Parameters**:
  - `page`: Determines which page of users the client is requesting.
  - `limit`: Defines the maximum number of users to be returned.

> [!NOTE]
> **Validate `page` and `limit`**
>
> `parseInt("abc")` is `NaN` and `page=0` or `page=-3` gives a negative `skip`, which makes MongoDB throw an error. Clamp both:
>
> ```javascript
> const page = Math.max(parseInt(req.query.page) || 1, 1);
> const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50);
> ```


- **Calculating the Skip Value**:
  - The formula for calculating skipped records:
    ```
    skip = (page - 1) * limit
    ```
  - `skip`: Number of users to ignore before returning results.

- **Applying Skip and Limit in the Query**:
  - `skip()` is used to move past the number of users from previous pages.
  - `limit()` ensures only the requested number of users is retrieved.

---

## Key Concepts

### 1. **Set-Based Filtering for Efficient Querying**
- Using a **Set** prevents duplicates and ensures only valid user IDs are excluded from the query.
- This helps in maintaining fast query performance.

> [!NOTE]
> **Clarification: the `Set` removes duplicates, it doesn't speed up the query**
>
> The `Set` is useful: one user can appear in many requests, and the `Set` keeps each ID once, so the `$nin` list is shorter. But that's all it does; it runs in Node, not in MongoDB. Query speed comes from **indexes** (`_id` is always indexed) and from keeping the `$nin` list reasonable. For very active users with thousands of requests, `$nin` with a huge list gets slow, and an aggregation pipeline is a better fit.


### 2. **MongoDB Query Optimization**
- **$nin**: Excludes all users in the filter list.
- **$ne**: Ensures the logged-in user's profile does not appear in the results.

### 3. **Pagination for Better Performance**
- **Pagination prevents excessive data loading**, reducing server response time.
- Allows for smooth user experience with "Load More" or infinite scrolling features.

---

```javascript
   userRouter.get("/user/feed", userAuth, async (req, res) => {
  try {
    const loggedInUser = req.user;

    const page = parseInt(req.query.page || 1);
    let limit = parseInt(req.query.limit || 10);
    limit = limit > 50 ? 50 : limit;
    const skip = (page - 1) * limit;

    const connectionRequest = await ConnectionRequestModel.find({
      $or: [{ fromUserId: loggedInUser._id }, { toUserId: loggedInUser._id }],
    }).select("fromUserId toUserId");

    const hideUsersFromFeed = new Set();
    connectionRequest.forEach((req) => {
      hideUsersFromFeed.add(req.fromUserId.toString());
      hideUsersFromFeed.add(req.toUserId.toString());
    });

    const users = await User.find({
      $and: [
        { _id: { $nin: Array.from(hideUsersFromFeed) } },
        { _id: { $ne: loggedInUser._id } },
      ],
    })
      .select(USER_SAFE_DATA)
      .skip(skip)
      .limit(limit);

    res.send(users);
  } catch (error) {
    res.status(400).send("ERROR: " + error.message);
  }
});
module.exports = userRouter;

```


> [!WARNING]
> **Pagination without `.sort()` is not reliable**
>
> MongoDB doesn't guarantee result order without a sort, so page 2 can repeat users from page 1 or skip some, especially as data changes. Always sort on something unique before `skip`/`limit`:
>
> ```javascript
> const users = await User.find({ _id: { $nin: [...hideUsersFromFeed, loggedInUser._id] } })
>   .select(USER_SAFE_DATA)
>   .sort({ _id: 1 })
>   .skip(skip)
>   .limit(limit);
> ```
>
> (Adding the logged-in user to the `$nin` list also replaces the separate `$ne` condition.) Inside `forEach((req) => ...)` the variable `req` also **shadows** Express's `req`; name it `row` to avoid confusion.
>
> For very deep pages, `skip(100000)` still makes MongoDB walk past 100,000 documents. Large apps use **cursor pagination** instead: "give me 10 users with `_id` greater than the last one I saw".

### How the feed is built

```mermaid
flowchart TD
    A["GET /user/feed?page=2&limit=10"] --> B["userAuth: req.user"]
    B --> C["Find all ConnectionRequests<br/>where I am sender OR receiver"]
    C --> D["Collect fromUserId + toUserId<br/>into a Set (no duplicates)"]
    D --> E["Add my own _id to the Set"]
    E --> F["User.find({ _id: { $nin: Set } })<br/>.sort({ _id: 1 })"]
    F --> G["skip = (2 - 1) * 10 = 10<br/>limit = 10"]
    G --> H(["Users 11 to 20<br/>I haven't interacted with"])
```

<details>
<summary><b>Walkthrough:</b> How the feed API decides who to show</summary>

1. **Request.** `GET /user/feed?page=2&limit=10` asks for the second page of 10 suggestions.
2. **`userAuth`** identifies the logged-in user, so the feed is personal.
3. **Find past interactions.** Load every ConnectionRequest where I'm the **sender or the receiver**, whatever its status. Anyone in those requests shouldn't appear again.
4. **Collect IDs in a Set.** Add both `fromUserId` and `toUserId` from each request. The `Set` removes duplicates, since the same person can appear in several requests.
5. **Exclude myself.** Add my own `_id` so I never appear in my own feed.
6. **Query with `$nin` and sort.** `User.find({ _id: { $nin: [...] } })` returns everyone **not** in the set. `.sort({ _id: 1 })` gives a stable order so pages don't overlap.
7. **Paginate.** `skip = (page - 1) × limit = 10` jumps past page 1, and `limit(10)` returns the next 10. The client asks for `page=3` to load more.

</details>

## Benefits of This Approach

1. **Improved Performance**:
   - Querying a subset of users per request optimizes response times.

2. **Scalability**:
   - Ensures that the API remains efficient even with a large number of users.

3. **Better User Experience**:
   - Users receive paginated data, making the browsing experience smooth.

---

## Conclusion
The **Get /user/feed** API now supports **pagination**, ensuring that user profiles are efficiently retrieved while maintaining a smooth and scalable user experience. Filtering with **MongoDB queries** and **pagination techniques** enhances the performance and usability of the DevTinder app.
