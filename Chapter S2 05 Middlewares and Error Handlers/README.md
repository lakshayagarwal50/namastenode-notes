# DevTinder Project - Learning Notes

## Code Demonstration Link

* [DevTinder Backend Repository](https://github.com/akshadjaiswal/devTinder-backend)

## Middlewares and Error Handlers in Express

## Route Handlers in Express


### Overview
In Express, route handlers are functions that handle requests to a specific endpoint. You can use multiple route handlers for a single route, control the flow with `next`, and even wrap handlers into arrays for better modularity.

### 1. Multiple Route Handlers
- Express allows defining multiple route handlers for a single route. Each handler can execute different logic or perform different tasks before sending a response.
- Example:
  ```javascript
  app.get('/example', (req, res, next) => {
    console.log('First handler');
    next(); // Pass control to the next handler
  }, (req, res) => {
    res.send('Second handler');
  });
  ```
- In the above example:
 - The first handler logs a message and then calls next().
 - The second handler sends a response after the first one completes

## Understanding `next` and `next()` in Express

### Overview
In Express, `next` is a callback function that allows you to control the flow of middleware functions and route handlers. It helps in moving the request to the next middleware or route handler in the stack.

### 1. What is `next`?
- `next` is a function provided by Express, used to pass control to the next middleware function or route handler.
- It must be called within a middleware function for the request to proceed further.
- If not called, the request will be left hanging, and the server won't send a response.

> [!NOTE]
> **Clarification: only if the middleware also doesn't respond**
>
> A middleware must do **one** of two things: call `next()` **or** send a response (`res.send`, `res.json`, `res.end`...). The request hangs only when it does **neither**. And never do **both**: sending a response and then calling `next()` leads to `Error [ERR_HTTP_HEADERS_SENT]: Cannot set headers after they are sent to the client` when a later handler responds again.


### 2. How to Use `next()`
- **Basic Usage**:
  ```javascript
  app.get('/example', (req, res, next) => {
    console.log('First handler');
    next(); // Passes control to the next middleware function or route handler
  }, (req, res) => {
    res.send('Second handler');
  });
  ```

- In the above example:
 - The first function logs a message and then calls next() to proceed to the next handler.
 - The second function sends a response after the first handler completes

### 3.  Using `next()` to Skip Route Handlers in Express

In Express, you can use the `next()` function to pass control to the next middleware function or route handler. By passing the string `'route'` as an argument to `next()`, you can skip the remaining route handlers for a particular route.

### **How to Use `next('route')` to Skip Handlers**
- When `next('route')` is called, Express will skip the remaining handlers for the current route and move on to the next matching route handler.
- This is useful when certain conditions are met, and you want to bypass specific middleware or handlers.

- **Basic Usage**:
```javascript
app.get('/skip', (req, res, next) => {
  console.log('This handler will be skipped');
  next('route'); // Skips to the next matching route handler
}, (req, res) => {
  res.send('You will not see this response because the handler is skipped');
});

// Next matching route handler
app.get('/skip', (req, res) => {
  res.send('Skipped to this route handler');
});
```
- Here, the second handler will be skipped, and the request will be passed directly to the third handler.

> [!NOTE]
> **Two details about `next('route')`**
>
> - The log message in the first handler is misleading: that handler **does run** (it prints *"This handler will be skipped"*). It is the **second** handler in the same route that gets skipped.
> - `next('route')` only works in `app.get()`, `app.post()`, `router.get()` and the like. In `app.use()` / `router.use()` it behaves like a plain `next()`.


## Middlewares in Express.js

### 1. What is Middleware?
- **Middleware** is a function that has access to the request (`req`), response (`res`), and the next middleware function in the request-response cycle.
- Middleware functions can:
  - Execute any code.
  - Modify the request and response objects.
  - End the request-response cycle by sending a response.
  - Call the next middleware function in the stack using `next()`.

### 2. Why Do We Need Middleware?
- **Modularity**: Middleware helps in separating concerns like authentication, logging, validation, etc., into reusable functions.
- **Pre-processing**: Middleware can be used to modify or check the request before it reaches the route handler.
- **Error Handling**: Middleware is essential for catching errors and handling them gracefully without stopping the application.
- **Authorization/Authentication**: Middleware ensures that only authorized users can access certain routes.
- **Request Logging**: Middleware can log request details for monitoring or debugging.

### 3. How Express.js Handles Middlewares Behind the Scenes
- When an HTTP request is received, Express executes all middleware functions in the order they are defined.
- Each middleware function can:
  - **Pass control** to the next middleware by calling `next()`.
  - **End the request-response cycle** by sending a response.
- Middleware functions are executed sequentially unless `next()` is invoked, which passes control to the next middleware or route handler.

> [!WARNING]
> **Correction: this sentence is backwards**
>
> Express does **not** run all middlewares automatically. It runs the **first** matching one and moves to the next **only when `next()` is called**. Correct version: *"Middleware functions run one after another, and each one passes control onward by calling `next()`."*

- Behind the scenes, Express creates a **middleware stack** and processes it in order. If `next()` is not called, the request gets stuck and no further processing occurs.

### Example of Middleware Flow
```javascript
const express = require('express');
const app = express();

// Middleware 1: Request Logger
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next(); // Pass control to the next middleware
});
```
```javascript
// Middleware 2: Authorization Check
//Handle user authentication for all admin routes using middlewares
app.use("/admin", (req, res, next) => {
    const token = "999";
    const isAuthorizedAdmin = token === "999";
    if (!isAuthorizedAdmin) {
        res.status(401).send("Unauthorized Admin")
    } else {
        next();
    }
})
app.get("/admin/getAllData", (req, res) => {
    res.send("All data Generated")
})
app.get("/admin/deleteData", (req, res) => {
    res.send("Data Deleted")
})
app.listen(3000, () => console.log('Server is running on port 3000'));
```
## HTTP Status Codes

HTTP status codes are standard response codes returned by web servers to indicate the result of a client's HTTP request. These codes help both the client and server understand what happened with the request and whether it was successful or encountered an error.

### Categories of HTTP Status Codes:
- **1xx Informational**: The request was received, and the process is continuing.
- **2xx Success**: The request was successfully received, understood, and accepted.
- **3xx Redirection**: Further action is required to complete the request.
- **4xx Client Error**: The request contains bad syntax or cannot be fulfilled.
- **5xx Server Error**: The server failed to fulfill a valid request.

---

### Common HTTP Status Codes

#### **1xx Informational**
- **100 Continue**: The server has received the request headers, and the client should proceed to send the request body.

#### **2xx Success**
- **200 OK**: The request was successful, and the server responded with the requested data.
- **201 Created**: The request was successful, and a new resource was created.
- **204 No Content**: The request was successful, but there is no content to send in the response.

#### **3xx Redirection**
- **301 Moved Permanently**: The resource has been permanently moved to a new URL. All future requests should use the new URL.
- **302 Found**: The resource has been temporarily moved to a different URL, but future requests should still use the original URL.
- **304 Not Modified**: The resource has not been modified since the last request, so the client can use the cached version.

#### **4xx Client Error**
- **400 Bad Request**: The server could not understand the request due to invalid syntax.
- **401 Unauthorized**: The client must authenticate itself to get the requested response.
- **403 Forbidden**: The client does not have permission to access the requested resource.
- **404 Not Found**: The server cannot find the requested resource. This usually occurs when the URL is incorrect.

#### **5xx Server Error**
- **500 Internal Server Error**: The server encountered an unexpected condition that prevented it from fulfilling the request.
- **502 Bad Gateway**: The server, acting as a gateway, received an invalid response from the upstream server.
- **503 Service Unavailable**: The server is currently unavailable, usually due to being overloaded or down for maintenance.

---

### How to Use HTTP Status Codes in Express.js
In Express, you can send status codes using `res.status()` followed by the appropriate code:
```javascript
app.get('/example', (req, res) => {
  res.status(200).send('Success');
});

app.get('/error', (req, res) => {
  res.status(404).send('Not Found');
});
```

## Difference Between `app.use()` and `app.all()` in Express.js


| Feature             | `app.use()`                                | `app.all()`                                  |
|---------------------|--------------------------------------------|----------------------------------------------|
| **Purpose**          | Mounts middleware functions or sub-routers to all or specific routes | Matches all HTTP methods (GET, POST, PUT, DELETE, etc.) on a specific route |
| **Path Requirement** | Can be used with or without a path         | Requires a specific path                     |
| **Applies to**       | All HTTP methods by default                | All HTTP methods but only for the defined path |
| **Common Use Case**  | Applying middleware logic across multiple routes or specific paths | Handling all HTTP methods (GET, POST, etc.) on one route |
| **Functionality**    | Middleware is invoked sequentially until the next middleware or route handler is reached | Executes for any HTTP method (GET, POST, PUT, etc.) on the specified path |

---


> [!IMPORTANT]
> **The difference the table misses: prefix matching**
>
> | Request | `app.use('/user', fn)` | `app.all('/user', fn)` |
> |---|---|---|
> | `GET /user` | runs | runs |
> | `POST /user` | runs | runs |
> | `GET /user/42/photos` | **runs** (path starts with `/user`) | does **not** run (exact path only) |
>
> Also, inside `app.use('/user', fn)`, `req.url` has the `/user` part **stripped** (`/42/photos`), while `req.originalUrl` keeps the full path.

## Examples

### 1. `app.use()` Example
```javascript
// Middleware applied to all routes
app.use((req, res, next) => {
  console.log('Request received');
  next();
});

// Middleware applied to a specific path
app.use('/user', (req, res, next) => {
  console.log('User path accessed');
  next();
});
```
### 2. `app.all()` Example
```javascript
// Match all HTTP methods on '/about' route
app.all('/about', (req, res) => {
  res.send('This route handles all HTTP methods');
});
```

## Error-Handling Middleware in Express.js

Error-handling middleware in Express is used to catch and manage errors that occur during the processing of requests. It allows the application to respond with appropriate error messages and status codes.

### Defining Error-Handling Middleware
- Error-handling middleware is defined with **four** parameters: `(err, req, res, next)`.
- Express identifies it as an error handler because it includes the `err` parameter as the first argument.

> [!WARNING]
> **Correction: Express looks at the number of parameters, not the name**
>
> Express checks the function's **arity** (`fn.length === 4`). The name `err` doesn't matter, and the position alone isn't enough: if you write `(err, req, res)` with only **three** parameters, Express treats it as a **normal** middleware and your error handler never runs. Always declare all four, even if you don't use `next`. Also register it **after** all routes.
>
> **How errors reach it:**
>
> - `throw` inside a **sync** handler: caught automatically.
> - Calling `next(err)`: always works.
> - A rejected Promise / `throw` inside an **async** handler: caught automatically in **Express 5**; in **Express 4** it is *not* caught (the request hangs and Node logs an unhandled rejection) unless you wrap it in `try/catch` and call `next(err)`.


### Example of Error-Handling Middleware
```javascript
// Define error-handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack); // Log the error details
  res.status(500).send('Something went wrong!'); // Send a 500 Internal Server Error response
});
```


## Request flow through middlewares

```mermaid
flowchart LR
    R(["Request"]) --> M1["Logger<br/>app.use(...)"]
    M1 -- "next()" --> M2{"Auth middleware<br/>app.use('/admin')"}
    M2 -- "not authorized:<br/>res.status(401)" --> X(["Response sent,<br/>chain stops"])
    M2 -- "next()" --> H["Route handler<br/>app.get('/admin/getAllData')"]
    H -- "res.send()" --> OK(["200 Response"])
    H -- "throw / next(err)" --> E["Error handler<br/>(err, req, res, next)"]
    M1 -- "next(err)" --> E
    E --> ER(["500 Response"])
```

<details>
<summary><b>Walkthrough:</b> A request passing through Express middleware</summary>

1. **Request arrives.** Express builds `req` and `res` and starts at the **top of the middleware stack**, in the order you registered things.
2. **Logger (`app.use`).** Runs for every request, logs the method and URL, then calls `next()` to pass control on. Without `next()` the request would stop here.
3. **Auth middleware (`app.use('/admin')`).** Runs only for paths starting with `/admin`. It **decides**: if the user isn't authorized it sends `401` and **does not call `next()`**, so the chain stops.
4. **Authorized → `next()`.** Control moves to the route handler that matches the method and path exactly (`GET /admin/getAllData`).
5. **Route handler.** Does the real work and sends the response with `res.send()`. One response per request, no more.
6. **Something goes wrong.** If any middleware or handler throws or calls `next(err)`, Express **skips all normal middleware** and jumps straight to the **error handler**, the one with four parameters `(err, req, res, next)`.
7. **Error handler.** Logs the error and sends a friendly `500` response instead of crashing or leaking a stack trace.

</details>
