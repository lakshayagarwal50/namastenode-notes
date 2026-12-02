# DevTinder Project -Authentication, JWT & Cookies

## Code Demonstration Link

* [DevTinder Backend Repository](https://github.com/akshadjaiswal/devTinder-backend)

## Overview
This document details the authentication process in the DevTinder app, focusing on JSON Web Tokens (JWT), cookie management, and security best practices. Understanding these concepts ensures secure user authentication and efficient session management.

---

## 1. Authentication

### Key Concepts:
- Authentication verifies the user's identity by matching the email and password with database records.
- Upon successful login:
  1. The server generates a **JWT token**.
  2. The token is sent back to the client and stored in a **cookie**.
  3. Subsequent requests use the token for validation.

---


### The whole authentication flow

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as Express API
    participant DB as MongoDB
    B->>A: POST /login {emailId, password}
    A->>DB: find user, bcrypt.compare
    A->>A: jwt.sign({ _id }, SECRET, { expiresIn: "1d" })
    A-->>B: 200 + Set-Cookie: token=eyJ..., HttpOnly, Secure, SameSite
    Note over B: Browser stores the cookie,<br/>JS can't read it (HttpOnly)
    B->>A: GET /profile/view (cookie sent automatically)
    A->>A: cookie-parser fills req.cookies
    A->>A: userAuth: jwt.verify(token, SECRET)
    A->>DB: User.findById(_id)
    A-->>B: 200 profile data
    B->>A: GET /profile/view with expired or forged token
    A-->>B: 401 Unauthorized
```

<details>
<summary><b>Walkthrough:</b> JWT authentication with cookies, end to end</summary>

1. **Arrows 1–2: login.** The browser sends email and password. The API finds the user and checks the password with bcrypt.
2. **Arrow 3: `jwt.sign`.** The server creates a token: `header.payload.signature`. The payload holds `{ _id, iat, exp }`. The signature is an HMAC made with the server's **secret**, so only the server can produce valid tokens.
3. **Arrow 4: `Set-Cookie`.** The token goes back in a cookie with `HttpOnly` (JavaScript can't read it), `Secure` (HTTPS only) and `SameSite` (not sent from other sites). The browser stores it.
4. **Arrow 5: automatic sending.** On every later request to the same site, the browser **attaches the cookie by itself**. Your frontend code doesn't handle the token at all.
5. **Arrows 6–7: verify.** `cookie-parser` puts the token in `req.cookies`. The `userAuth` middleware calls `jwt.verify`, which recomputes the signature with the secret and checks `exp`. Any change to the payload breaks the signature.
6. **Arrows 8–9: load the user.** The verified `_id` is used to fetch the user, which is attached as `req.user`, and the handler responds. There's no server-side session store: the token itself proves identity (*stateless*).
7. **Arrows 10–11: rejection.** An expired, forged or missing token fails verification and the API returns `401`. The frontend then redirects to the login page.

</details>

## 2. Cookies

### What are Cookies?
- Cookies are small pieces of data stored on the client-side and sent to the server with every request.

### JWT in Cookies
- Storing JWT tokens in cookies ensures that the server can validate user sessions without relying on client-side storage like `localStorage`.

> [!NOTE]
> **Clarification: a cookie is also client-side storage**
>
> Cookies live in the browser too. The real advantage over `localStorage` is the **`HttpOnly`** flag: an `HttpOnly` cookie **can't be read by JavaScript**, so an XSS bug on your page can't steal the token, while anything in `localStorage` can be read by any script on the page. Without `HttpOnly` the cookie gives no such protection.

- **Validation**:
  - Every request includes the token stored in cookies, allowing the server to verify its authenticity.

### Cookie Expiry
- Cookies can have an expiration time to enforce session time limits, improving security and user control.

---

## 3. JWT (JSON Web Tokens)

### Key Steps in Authentication Using JWT:
1. **Password Validation**:
   - After verifying the email and password, proceed to generate a JWT.
   
2. **Token Creation**:
   - A JWT token is created using the `jsonwebtoken` package with `jwt.sign`.
   - The token includes:
     - **Header**: Information about the token type and signing algorithm.
     - **Payload**: Contains user-specific data (e.g., user ID).
     - **Signature**: Ensures the token’s integrity.

```javascript
 //create a jwt token
    const token = await jwt.sign({ _id: user._id }, "999@Akshad", { expiresIn: "1d" })
```

> [!CAUTION]
> **Never hardcode the JWT secret**
>
> Anyone who knows `"999@Akshad"` can **sign their own tokens** for any user ID and log in as anyone. This code is public on GitHub, so this secret is effectively public. Use a long random value from an environment variable:
>
> ```bash
> # generate once, put in .env as JWT_SECRET=...
> node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
> ```
>
> ```javascript
> const token = jwt.sign({ _id: user._id }, process.env.JWT_SECRET, { expiresIn: "1d" });
> ```
>
> Also, `jwt.sign` and `jwt.verify` are **synchronous** when you don't pass a callback, so the `await` in front of them does nothing (harmless, but misleading).

3. **Sending Token in Cookies**:
   - The generated token is added to cookies and sent back to the user as part of the response.

---

## 4. `res.cookie` Method

### Cookie Setup:
- The `res.cookie` method is used to send cookies from the server to the client.
- **Setup**:
  - Install `cookie-parser` middleware to parse and manage cookies easily.

> [!WARNING]
> **Correction: `res.cookie()` doesn't need `cookie-parser`**
>
> - **Setting** a cookie with `res.cookie()` is **built into Express**.
> - **Reading** cookies from the request needs `cookie-parser`. Without it, `req.cookies` is `undefined`.
>
> ```javascript
> const cookieParser = require("cookie-parser");
> app.use(cookieParser());   // now req.cookies.token works
> ```

- Cookies can include settings like:
  - **Expiration Time**: Defines when the cookie will expire.
  - **HTTPOnly**: Ensures cookies are inaccessible via client-side scripts, reducing XSS risks.

```javascript
    res.cookie("token", token, { expires: new Date(Date.now() + 8 * 3600000) })
```

---


> [!IMPORTANT]
> **The code above doesn't set the security flags it describes**
>
> As written, the cookie is readable by JavaScript and sent over plain HTTP. A safer version:
>
> ```javascript
> res.cookie("token", token, {
>   httpOnly: true,                                  // JS can't read it (blocks XSS theft)
>   secure: process.env.NODE_ENV === "production",   // HTTPS only in production
>   sameSite: "lax",                                 // not sent on cross-site POSTs (CSRF)
>   maxAge: 24 * 60 * 60 * 1000,                     // match the JWT's 1 day expiry
> });
> ```
>
> Also note the mismatch in the original: the **cookie** expires in **8 hours** but the **JWT** in **1 day**. Keep them the same so behaviour is predictable.

## 5. JWT.io

### Understanding JWT Components:
1. **Header (Red)**:
   - Contains metadata about the token, such as type (`JWT`) and signing algorithm (e.g., `HS256`).

2. **Payload (Purple)**:
   - Contains claims, which are statements about the user (e.g., user ID).

3. **Signature (Blue)**:
   - Verifies that the token was not tampered with and is signed by the server.

> [!WARNING]
> **A JWT is signed, not encrypted: anyone can read the payload**
>
> The header and payload are just **Base64URL-encoded JSON**. Paste any token into jwt.io, or run `atob(token.split(".")[1])` in the browser console, and you see its contents. The signature only proves **nobody changed it**. So:
>
> - Put only an ID and non-secret claims in the payload, never passwords, emails you want private, or other secrets.
> - Anyone who has the token string **is** that user until it expires. Treat it like a password.


---

## 6. Security Concepts

### Cookie Hijacking or Stealing
- **Definition**:
  - Attackers can intercept or steal cookies via network vulnerabilities or client-side attacks.
- **Mitigation**:
  - Use `Secure` and `HTTPOnly` attributes for cookies.
  - Implement HTTPS to encrypt cookie transmission.
  - Rotate tokens periodically to limit exposure.

> [!NOTE]
> **One more attack to know with cookies: CSRF**
>
> Because the browser sends cookies **automatically**, a malicious site can make your browser submit a form to `devtinder.com/request/send/...` and your login cookie goes with it. **`SameSite=Lax`** (or `Strict`) stops the cookie being sent on those cross-site requests, which blocks most CSRF. (Chrome treats cookies without a `SameSite` attribute as `Lax` by default, but set it explicitly.)


---

## 7. Middleware: `UserAuthentication`

### Purpose:
- Verifies the JWT token sent in cookies for every protected route.
- Ensures only authenticated users can access restricted resources.

### Process:
- The middleware uses `jwt.verify` to validate the token.
- If the token is invalid or missing, the request is denied with an appropriate error response.

```javascript
const jwt = require("jsonwebtoken")
const User = require("../Models/user")
const userAuth = async (req, res, next) => {
    try {
        const { token } = req.cookies
        if (!token) {
            throw new Error("Not a Vaid token !!")
        }

        const deocodedObj = await jwt.verify(token, "999@Akshad")
        const { _id } = deocodedObj;

        const user = await User.findById(_id);
        if (!user) {
            throw new Error("User Not Found")
        }
        req.user= user;
        next();
    } catch (err) {
        res.status(400).send("ERROR : " + err.message)
    }
}
module.exports = {
    userAuth
}
```

> [!NOTE]
> **Use 401 for authentication failures**
>
> A missing, expired or invalid token means *"you are not authenticated"*, which is **`401 Unauthorized`**. `400 Bad Request` tells the frontend the request was malformed, so it won't know to send the user to the login page. Use **`403 Forbidden`** when the user *is* logged in but not allowed to do the action.
>
> ```javascript
> } catch (err) {
>   res.status(401).send("Please login");
> }
> ```

## What are `Schema.methods` in Mongoose?

### Definition:
- `Schema.methods` is an object where you can define custom instance methods for a schema.
- These methods are available on all documents created with the schema.

> [!CAUTION]
> **Use `function`, not an arrow function, for schema methods**
>
> Inside a schema method, `this` is the document. Arrow functions don't have their own `this`, so with `userSchema.methods.getJWT = async () => {...}` the value of `this` is `undefined` and `this._id` crashes. Always write `async function () { ... }`, as the example below does.


### Use Cases:
1. **Password Management**:
   - Use methods to hash passwords, compare hashed passwords during login, or perform other password-related operations.
   
2. **Token Generation**:
   - Attach functions to generate JWT tokens for authentication directly to the schema.

3. **Custom Business Logic**:
   - Add reusable methods for specific operations on schema instances, such as calculating derived data or formatting outputs.
```javascript
// for jwt
    userSchema.methods.getjwt = async function () {
    const user = this;
    const token = await jwt.sign({ _id: this._id }, "999@Akshad", { expiresIn: "1d" })

    return token;
}

// for password validation
userSchema.methods.validatePassword = async function (passwordInputByUser) {
    const user = this;
    const passwordHash = user.password;
    const isValidPassword = await bcrypt.compare(passwordInputByUser, passwordHash);
    return isValidPassword;

}
```

---

## Advantages of Using `Schema.methods`

1. **Encapsulation**:
   - Encapsulate document-specific logic within the schema for better modularity and readability.

2. **Reusability**:
   - Define functions once and reuse them across all instances of the schema.

3. **Integration with Mongoose Models**:
   - Work seamlessly with Mongoose's querying and data manipulation features.

---

## Common Use Cases in DevTinder

1. **Authentication**:
   - Attach methods to hash passwords during signup and compare passwords during login.

2. **JWT Integration**:
   - Add a method to generate JWT tokens after successful password validation.

3. **Data Transformation**:
   - Create methods to sanitize or format data before sending it to the client.

---

---
