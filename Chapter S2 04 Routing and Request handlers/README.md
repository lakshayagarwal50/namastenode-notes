# Routing and Request Handlers

# DevTinder Backend 

## Project Overview

DevTinder is a MERN application for developers to connect and collaborate. This repository contains the backend code for the project.

## Repository Link

* [DevTinder Backend Repository](https://github.com/akshadjaiswal/devTinder-backend)

## HTTP Methods

### 1. POST

* Used to create a new resource
* Request body contains the data to be created
* Example: Creating a new user account

### 2. GET

* Used to retrieve a resource
* Request query parameters can be used to filter or sort data
* Example: Retrieving a list of users

### 3. PATCH

* Used to partially update a resource
* Request body contains the changes to be made
* Example: Updating a user's profile information

### 4. DELETE

* Used to delete a resource
* Example: Deleting a user account

### 5. PUT

* Used to replace a resource entirely
* Request body contains the new data
* Example: Updating a user's entire profile information

## Notes

* HTTP methods can be used to perform CRUD (Create, Read, Update, Delete) operations on resources
* Understanding the differences between these methods is crucial for building a robust and scalable backend

## API Testing with Postman

### What is Postman?

* Postman is a popular API testing tool that allows you to send HTTP requests and view responses in a user-friendly interface.

### Why use Postman?

* Postman provides an easy way to test and debug APIs, making it an essential tool for backend development.

### How to use Postman?

* Download and install Postman from the official website
* Create a new request by selecting the HTTP method (e.g., GET, POST, PUT, DELETE) and entering the API endpoint URL
* Add request headers, query parameters, and body data as needed
* Send the request and view the response in the Postman interface

# Advanced Routing in Node.js

## Overview
Routing in Node.js allows you to define how the server responds to various HTTP requests. Advanced routing techniques can be used to create dynamic and flexible routes by using special characters like `+`, `?`, `*`, and regular expressions.

> [!CAUTION]
> **These patterns are Express 4 only, and `npm install express` now gives you Express 5**
>
> Express 5 has been the default (`latest`) on npm since 2025. It uses a stricter route syntax, and the examples below behave like this:
>
> | Pattern | Express 4 | Express 5 |
> |---|---|---|
> | `/ab+c` | matches `/abc`, `/abbc` | **throws at startup**: `Unexpected + at index 3` |
> | `/ab?c` | matches `/abc`, `/ac` | **throws at startup**: `Unexpected ? at index 3` |
> | `/a*cd` | matches `/acd`, `/abcd` | no error, but **means something else**: `/a` followed by *anything* (a wildcard named `cd`), so it also matches `/abc` and `/a/b/c` |
> | `/a/` (RegExp) | matches any path containing "a" | same, RegExp routes still work |
>
> Express 5 equivalents:
>
> ```javascript
> app.get("/files/*filepath", handler);   // wildcard must have a name
> app.get("/ab{c}", handler);             // optional part in braces: /ab or /abc
> app.get(/^\/ab+c$/, handler);           // need +, ?, * ? use a real RegExp
> ```
>
> To follow the course exactly, install Express 4: `npm install express@4`.


## Special Characters in Routing

### 1. `+` (Plus)
- The `+` character matches one or more occurrences of the preceding character.
- Example:
  ```
  app.get('/ab+c', (req, res) => {
    res.send('Route matched: /ab+c');
  });
  ```

#### The route /ab+c would match:
- /abc
- /abbc
- /abbbc, and so on.

###  `?` (Question Mark)
- The `?` character makes the preceding character optional in an Express route pattern.
- Example:
```
app.get('/ab?c', (req, res) => {
  res.send('Route matched: /ab?c');
});
```
#### This route will match:
- /abc
- /ac (since b is optional).

### `*` (Asterisk)
- The `*` character matches any sequence of characters in an Express route.
- Example:
```
app.get('/a*cd', (req, res) => {
  res.send('Route matched: /a*cd');
});
```
#### This route will match:
- /acd
- /abcd
- /axyzcd, etc.

### Regular Expressions
- Regular expressions (regex) can be used in Express routing to match complex patterns.
- Examples:
```
app.get(/a/, (req, res) => {
  res.send('Route matched any path containing "a"');
});
```
#### This route will match:
- /abc
- /a123
- /123a, etc.

> [!TIP]
> **Route parameters: the pattern you'll use most**
>
> ```javascript
> app.get("/user/:userId", (req, res) => {
>   res.send(req.params.userId);   // GET /user/42 -> "42"
> });
>
> app.get("/search", (req, res) => {
>   res.send(req.query.q);         // GET /search?q=node -> "node"
> });
> ```
>
> `req.params` comes from the path, `req.query` from the `?key=value` part, and `req.body` from the request body (needs `express.json()`).
