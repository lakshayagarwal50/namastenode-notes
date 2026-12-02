# Understanding Node.js: V8, libuv, and File Operations

## Overview

Node.js leverages the V8 engine and libuv library to provide efficient handling of both synchronous and asynchronous operations. This document explains the fundamental concepts of V8, libuv, and their interactions with file operations, including correct and incorrect usages of `fs.readFileSync` and `fs.readFile`.

## Key Concepts

### V8 Engine

- **Purpose**: Executes JavaScript code.
- **Behavior**: Runs JavaScript synchronously in a single thread, processing one line of code at a time.

### libuv Library

- **Purpose**: Manages asynchronous operations, including I/O tasks, timers, and more.
- **Behavior**: Handles non-blocking operations and manages the event loop, allowing Node.js to perform tasks asynchronously without blocking the main thread.

## Code Breakdown

### Incorrect Usage of `fs.readFileSync`

```javascript
fs.readFileSync('./file.txt', 'utf-8', (err, data) => {
    console.log("File data fetched synchronously: ", data);
});
```

- **Issue**: `fs.readFileSync` is a synchronous method and does not accept a callback function.
- **Behavior**:
  - The file is read synchronously and its content is returned immediately.
  - The callback provided is ignored.
  - Data is not stored or printed because it is not captured.

**Correct Usage of `fs.readFileSync`**:

```javascript
try {
    const dataSync = fs.readFileSync('./file.txt', 'utf-8');
    console.log("File data fetched synchronously: ", dataSync);
} catch (err) {
    console.error("Error reading file synchronously: ", err);
}
```

- **Explanation**:
  - `fs.readFileSync` reads the file synchronously, blocking the event loop until completion.
  - The content is stored in `dataSync` and logged.

### Synchronous Operations

```javascript
console.log("Hello! Async");

function mulFn(x, y) {
    const result = x * y;
    return result;
}

var a = 1078698;
var b = 20986;
var c = mulFn(a, b);
console.log("Multiplication result is: ", c);
```

- **Execution**:
  - `console.log` prints "Hello! Async" immediately.
  - `mulFn` calculates the product of `a` and `b` and logs the result.

### Asynchronous Operations

#### `crypto.pbkdf2`

```javascript
crypto.pbkdf2("myownpassword", "salt", 5000, 50, "sha512", (err, key) => {
    console.log("Key is generated: ", key);
    console.log("Key in hex format: ", key.toString('hex'));
    console.log("Key in base64 format: ", key.toString('base64'));
});
```

- **Execution**:
  - Asynchronous operation managed by libuv.
  - `crypto.pbkdf2` performs key derivation without blocking the main thread.
  - The callback is invoked once the key is generated.

#### `https.get`

```javascript
https.get("https://dummyjson.com/products/1", (res) => {
    console.log("Fetched data successfully!");
});
```

- **Execution**:
  - Asynchronous HTTP request managed by libuv.

> [!NOTE]
> **Clarification: not everything "managed by libuv" uses the thread pool**
>
> - `https.get` (network) uses the **OS's async sockets** (epoll / kqueue). No thread pool thread is used, however many requests are in flight.
> - `crypto.pbkdf2` and `fs.readFile` use the **libuv thread pool** (4 threads by default). Run 5 `pbkdf2` calls at once and the 5th waits for a free thread.

  - The request does not block the event loop.
  - The callback is called when the data is fetched.

#### `setTimeout`

```javascript
setTimeout(() => {
    console.log("settimeout called after 5 sec");
}, 5000);
```

- **Execution**:
  - Asynchronous timer managed by libuv.
  - `setTimeout` schedules a callback to be executed after 5 seconds.
  - The event loop continues processing other tasks.

#### `fs.readFile`

```javascript
fs.readFile('./file.txt', 'utf-8', (err, data) => {
    console.log("File data is: ", data);
});
```

- **Execution**:
  - Asynchronous file read managed by libuv.
  - The file is read without blocking the main thread.
  - The callback is executed when the file read operation is complete.

### Example Code Explained

```javascript
console.log("Hello world");
var a = 1078698;
var b = 20986;

// Runs immediately when the call stack of the main thread is empty
setTimeout(() => {
    console.log("call me ASAP");
}, 0);

function mulFn(x, y) {
    const result = x * y;
    return result;
}

var c = mulFn(a, b);
console.log("multiplication result is: ", c);
```

- **Explanation**:
  - `console.log("Hello world");` executes immediately, printing "Hello world".
  - `setTimeout(() => { console.log("call me ASAP"); }, 0);` schedules a callback to be executed as soon as the call stack is empty. Even though the timeout is set to 0 milliseconds, the callback is placed in the event queue and will run after the current stack of synchronous code has completed.

> [!NOTE]
> **Clarification: what `setTimeout(fn, 0)` really guarantees**
>
> - Node treats a delay of `0` as **1 ms**. The callback is never run "immediately"; it runs in the **timers phase** of a later event loop iteration, after the call stack is empty.
> - "As soon as the call stack is empty" is a little too strong. Any `process.nextTick` callbacks and resolved Promises run **before** it, and so can other callbacks the loop reaches first. `0` means "as soon as possible after the current code", not "next".
>
> Expected output of the example:
>
> ```
> Hello world
> multiplication result is:  22637556228
> call me ASAP
> ```

  - `mulFn(x, y)` performs a synchronous multiplication of `a` and `b`, returning the result, which is then logged immediately.
  - The output of the `setTimeout` callback ("call me ASAP") appears after all the synchronous code has executed, illustrating the non-blocking nature of asynchronous operations.


### What happens step by step

```mermaid
sequenceDiagram
    participant S as Call stack (V8)
    participant L as libuv timers
    participant Q as Event loop
    S->>S: console.log("Hello world")
    S->>L: setTimeout(cb, 0) registers a 1 ms timer
    S->>S: mulFn(a, b) runs synchronously
    S->>S: console.log("multiplication result is", c)
    Note over S: Main script finished, stack is empty
    L-->>Q: timer expired, cb is ready
    Q->>S: timers phase pushes cb onto the stack
    S->>S: console.log("call me ASAP")
```

<details>
<summary><b>Walkthrough:</b> Why "call me ASAP" prints last</summary>

1. **Arrow 1.** `console.log("Hello world")` runs immediately on the call stack. It's plain synchronous code.
2. **Arrow 2.** `setTimeout(cb, 0)` doesn't run `cb`. It **registers a timer** with libuv (a 0 delay becomes 1 ms) and returns right away. The callback now waits outside the call stack.
3. **Arrows 3–4.** `mulFn(a, b)` and the second `console.log` run synchronously. Nothing can interrupt them: JavaScript runs each piece of code to completion.
4. **The stack empties.** The main script has finished. Only now can the event loop start processing queued work.
5. **Arrow 5.** The event loop reaches the **timers phase**, sees the 1 ms timer has expired, and takes its callback.
6. **Arrows 6–7.** The callback is pushed onto the now-empty call stack and prints *"call me ASAP"*. **Lesson:** `setTimeout(fn, 0)` means "after the current code and when the loop gets to timers", never "right now".

</details>

## Summary

- **Synchronous Code**: Operations like `readFileSync`, `console.log`, and `mulFn` execute sequentially and block the main thread.
- **Asynchronous Code**: Operations like `crypto.pbkdf2`, `https.get`, `setTimeout`, and `fs.readFile` are managed by libuv and do not block the event loop, allowing other operations to continue running.

The integration of V8 and libuv enables Node.js to handle multiple tasks efficiently, combining synchronous and asynchronous processing in a single-threaded environment.
EOF
