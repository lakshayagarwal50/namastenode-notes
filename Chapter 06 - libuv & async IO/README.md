# Episode-06 libuv and async IO

# Understanding `Synchronous `and `Asynchronous`

## Overview

## libuv

Libuv is a library written in the programming language C that helps nodejs to improve efficiency while running tasks parallelly. However, nodejs already have async API's. It uses Libuvs's thread pools if async API is not available in nodejs and processes are blocking the operations. Libuv doesn't perform the task itself, it only manages the operations.

> [!WARNING]
> **Correction: what libuv actually does**
>
> The paragraph above has the relationship backwards. Node.js does not have its own async I/O "already" with libuv as a fallback. **Node's async APIs are built on top of libuv.** And libuv does real work; it is not only a manager.
>
> - **Network I/O** (TCP, HTTP, sockets): libuv uses the operating system's async notification system (`epoll` on Linux, `kqueue` on macOS, IOCP on Windows). **No thread pool is used.** One thread can watch thousands of sockets.
> - **Work the OS can't do asynchronously** (file system calls, `dns.lookup`, `crypto.pbkdf2`, `zlib` compression): libuv runs these on its **thread pool** (4 threads by default).
> - libuv also runs the **event loop** itself, and provides timers, child processes and signals.
>
> So JavaScript still runs on **one main thread**. libuv is what lets the waiting happen elsewhere.


- Event-driven asynchronous I/O model is integrated.
- It allows the CPU and other resources to be used simultaneously while still performing I/O operations, thereby resulting in efficient use of resources and network.
- It facilitates an event-driven approach wherein I/O and other activities are performed using callback-based notifications.

## Synchronous Javascript
In synchronous programming, operations are performed one after the other, in sequence. So, basically each line of code waits for the previous one to finish before proceeding to the next. This means that the program executes in a predictable, linear order, with each task being completed before the next one starts.

## Asynchronous Javascript
Asynchronous programming, on the other hand, allows multiple tasks to run independently of each other. In asynchronous code, a task can be initiated, and while waiting for it to complete, other tasks can proceed. This non-blocking nature helps improve performance and responsiveness, especially in web applications.


## How the pieces fit together

```mermaid
flowchart LR
    subgraph Main["Main thread"]
        JS["Your JavaScript"] --> V8["V8 engine<br/>runs JS"]
        V8 --> B["Node.js bindings<br/>(fs, net, crypto...)"]
        EL["Event loop<br/>(libuv)"] -- "runs your callback" --> V8
    end
    B --> L["libuv"]
    L -- "sockets, timers" --> OS["OS async I/O<br/>epoll / kqueue / IOCP"]
    L -- "fs, dns.lookup,<br/>crypto, zlib" --> TP["Thread pool<br/>(4 threads)"]
    OS -- "event ready" --> EL
    TP -- "work done" --> EL
```

> [!TIP]
> **Rule of thumb**
>
> JavaScript never runs in parallel inside one Node process. What runs "in the background" is **waiting** (handled by the OS) and a few **blocking C++ tasks** (handled by the thread pool). Your callbacks always come back to the single main thread, one at a time.
