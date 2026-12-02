# DevTinder Project - API Development and Express Router

## Code Demonstration Link

* [DevTinder Backend Repository](https://github.com/akshadjaiswal/devTinder-backend)

## Overview
Today's learning focused on finalizing the DevTinder API endpoints and structuring the application using Express Router for better modularity and maintainability. The APIs were categorized into different routers based on their functionality.

---

## 1. DevTinder API Endpoints

### Auth Router
Handles user authentication, including signup, login, and logout.
- **POST `/signup`**: Register a new user.
- **POST `/login`**: Authenticate a user and issue a token.
- **POST `/logout`**: Revoke the user's session.

> [!WARNING]
> **Correction: logging out does not revoke a JWT**
>
> The logout API only tells the browser to **delete its cookie**. The token itself is **still valid** until it expires (1 day here). If someone copied it earlier, it keeps working after the user "logs out". That's the trade-off of stateless JWTs. Real revocation needs server state, for example short-lived access tokens + refresh tokens stored in the DB, or a deny-list of logged-out token IDs.


---

### Profile Router
Manages user profile-related operations.
- **GET `/profile/view`**: Retrieve the profile information of the logged-in user.
- **PATCH `/profile/edit`**: Update user profile details.
- **PATCH `/profile/password`**: Change the user's password.

---

### Connection Request Router
Handles connection requests between users with various statuses:
- **Status Options**: `ignore`, `interested`, `accepted`, `rejected`.

> [!CAUTION]
> **The status names don't match across these notes, and that breaks the API**
>
> This list says `ignore`; the next chapter's API accepts `ignored`; the URL is spelled `intrested`; and the review queries in Chapter S2 13 search for `"intrested"`. Mongoose `enum` checks the **exact** string, so:
>
> - sending `ignored` to a schema whose enum has `ignore` fails with `` `ignored` is not a valid enum value ``
> - querying `status: "intrested"` when documents store `"interested"` returns **nothing**
>
> Pick one spelling for each status (for example `ignored`, `interested`, `accepted`, `rejected`) and use it in the schema enum, the allowed-status arrays and the URLs.

- **Endpoints**:
  - **POST `/request/send/intrested/:userId`**: Send a connection request to another user.
  - **POST `/request/ignored/:userId`**: Mark a request as ignored.
  - **POST `/request/review/accepted/:requestId`**: Accept a connection request.
  - **POST `/request/review/rejected/:requestId`**: Reject a connection request.

---

### User Router
Handles operations related to connections, requests, and the user feed.
- **GET `/user/connections`**: Get a list of connections for the logged-in user.
- **GET `/user/requests/received`**: Retrieve a list of received connection requests.
- **GET `/user/feed`**: Get a list of suggested users to connect with.

---

## 2. Structuring with Express Router

### Key Concepts:
1. **Creating a Routes Folder**:
   - Organize the API endpoints into separate route files for each functionality (e.g., `authRoutes.js`, `profileRoutes.js`).

2. **Using Express Router**:
   - Leverage the `express.Router()` to define routes in a modular way.
   - Each route file exports its router, which is then mounted to a specific path in the main application file.

```javascript
    const express = require("express");
    const profileRouter = express.Router();
    const { userAuth } = require("../Middlewares/auth");


    //profile API to get the profile details
    profileRouter.get("/profile", userAuth, async (req, res) => {
        const user = req.user;
        res.send(user);
    });

    module.exports = profileRouter;
```


> [!NOTE]
> **Mounting the routers, and a path mismatch**
>
> Each router file only defines routes. They are wired into the app in `app.js`:
>
> ```javascript
> const authRouter = require("./routes/auth");
> const profileRouter = require("./routes/profile");
> const requestRouter = require("./routes/request");
> const userRouter = require("./routes/user");
>
> app.use("/", authRouter);
> app.use("/", profileRouter);
> app.use("/", requestRouter);
> app.use("/", userRouter);
> ```
>
> Express tries the routers **in order** until one sends a response. Also, the example defines `GET /profile`, while the API list above says `GET /profile/view`; use `/profile/view` to match the design.

```mermaid
flowchart LR
    R(["Incoming request"]) --> APP["app.js<br/>express.json(), cookieParser()"]
    APP --> AR["authRouter<br/>/signup /login /logout"]
    APP --> PR["profileRouter<br/>/profile/view /profile/edit"]
    APP --> RR["requestRouter<br/>/request/send /request/review"]
    APP --> UR["userRouter<br/>/user/connections /user/requests /user/feed"]
    PR -. "userAuth middleware first" .-> PR
```

<details>
<summary><b>Walkthrough:</b> How Express routers divide up the app</summary>

1. **Incoming request.** Every request first enters `app.js`.
2. **Global middleware.** `express.json()` parses bodies and `cookieParser()` parses cookies **once**, for every router below.
3. **Routers are tried in order.** `app.use('/', authRouter)` and the others are checked in registration order. The first router with a matching route handles the request; non-matching routers just pass it on.
4. **authRouter** handles identity: signup, login and logout. These routes are public (no `userAuth`), since you can't be logged in before logging in.
5. **profileRouter, requestRouter, userRouter** each own one area of the app. Their routes put **`userAuth`** first, so a request without a valid JWT never reaches the handler.
6. **Why bother.** Each file stays small and focused, related routes live together, and `app.js` reads like a table of contents for the whole API.

</details>

### Benefits of Using Express Router:
- **Modularity**: Separate files for each router improve code organization and readability.
- **Scalability**: Easier to maintain and expand as the application grows.
- **Reusability**: Common middleware and logic can be reused across routes.

---

## Overview
Today's learning focuses on building key APIs for the DevTinder app:  
1. A **Logout API** to securely log users out.  
2. A **Profile/Edit API** to update user information while maintaining validation and security.

---

## 1. Logout API

### Key Features:
- **Purpose**: Log users out by clearing their authentication cookies.
- **Implementation**:
  - Use the `res.cookie` method to set the cookie storing the JWT token to `null`.
  - Ensure the cookie is securely cleared by setting appropriate attributes (e.g., `httpOnly`, `secure`).

```javascript
  authRouter.post("/logout", async (req, res) => {
    res
        .cookie("token", null, {
            expires: new Date(Date.now())
        })
        .send("User Logged out successfully")
})
```

### Benefits:
- Ensures a secure and seamless logout process.
- Prevents unauthorized access by invalidating the session.

---


> [!TIP]
> **Express has a helper for this**
>
> ```javascript
> authRouter.post("/logout", (req, res) => {
>   res.clearCookie("token").send("User logged out successfully");
> });
> ```
>
> `clearCookie` must be called with the same `path`/`domain` options the cookie was set with, or the browser keeps it. The text also says to set `httpOnly`/`secure` here, but the original code doesn't; with `clearCookie` you just repeat the options used in `res.cookie`.

## 2. Profile/Edit API

### Key Features:
- **Purpose**: Allow users to update their profile information.
- **Validation**:
  - Implement checks to ensure only specific fields (e.g., `firstName`, `about`, `profileURL` etc) can be updated.
  - Prevent updates to sensitive or immutable fields like `password` or `_id`.
- **Security**:
  - Validate all incoming data to ensure it meets predefined criteria (e.g., length, format).
  - Sanitize inputs to prevent injection attacks or unintended updates.

```javascript
  profileRouter.patch("/profile/edit", userAuth, async (req, res) => {
    try {
        if (!validateEditFields(req)) {
            throw new Error("Invalid Edit request")
        }
        const loggedInUser = req.user;
        Object.keys(req.body).forEach(key => (loggedInUser[key] = req.body[key]))
        await loggedInUser.save();
        res.json({
            message: ` ${loggedInUser.firstName}, your profile updated successfully`,
            data: loggedInUser
        })
    }
    catch (err) {
        res.status(400).send("ERROR : " + err.message);
    }
})
```

### Benefits:
- Maintains data integrity by restricting updates to allowable fields.
- Provides a secure mechanism for users to manage their profile information.

---


> [!TIP]
> **Why this edit API uses `save()` instead of `findByIdAndUpdate`**
>
> Assigning fields to `req.user` and calling `save()` runs **all schema validators** (`minLength`, `enum`, custom `validate`...) automatically, which `findByIdAndUpdate` skips without `runValidators: true`. Combined with `validateEditFields` (which blocks `emailId`, `password` and `_id`), it's a good pattern.

## Conclusion
This structured approach to API development ensures that the DevTinder backend is organized, maintainable, and scalable. Using Express Router and clearly defined endpoints simplifies future feature additions and debugging.
