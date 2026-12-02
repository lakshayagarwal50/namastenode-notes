# Thread pool in libuv

Whenever there's an asynchronous task, V8 offloads it to libuv. For example, when reading a file, libuv uses one of the threads in its thread pool. The file system (fs) call is assigned to a thread in the pool, and that thread makes a request to the OS. While the file is being read, the thread in the pool is fully occupied and cannot perform any other tasks. Once the file reading is complete, the engaged thread is freed up and becomes available for other operations. For instance, if you're performing a cryptographic operation like hashing, it will be assigned to another thread. There are certain functions for which libuv uses the thread pool.

> [!NOTE]
> **Clarification: V8 doesn't know about libuv**
>
> V8 only runs JavaScript; it has no idea what a file or a socket is. When you call `fs.readFile`, the call goes from JavaScript into **Node.js's C++ bindings**, and **Node** hands the work to libuv. "V8 offloads to libuv" is a handy shortcut, but the real chain is JavaScript → Node bindings → libuv.
>
> Only some async work uses the thread pool:
>
> | Uses the **thread pool** | Uses **OS async I/O** (no pool thread) |
> |---|---|
> | `fs.*` (except `fs.watch`) | TCP / HTTP / HTTPS, `net`, sockets |
> | `dns.lookup()` (used by `http.get('hostname')`) | `dns.resolve*()` |
> | `crypto.pbkdf2`, `scrypt`, `randomBytes` (async) | timers (handled by the loop itself) |
> | `zlib` async compression | child process pipes |


` In Node.js, the default size of the thread pool is 4 threads:`
```
    UV_THREADPOOL_SIZE=4
```


> [!TIP]
> **Changing the pool size**
>
> The pool size is read once, when the pool is first used, so set it **before** starting Node:
>
> ```bash
> UV_THREADPOOL_SIZE=8 node app.js
> ```
>
> The maximum is 1024. Raising it helps when you run many `fs` or `crypto` jobs at once; it does nothing for network-heavy apps.

## Q: Suppose you have a server with many incoming requests, and users are hitting APIs. Do these APIs use the thread pool?
 A : No.

 In the libuv library, when it interacts with the OS for networking tasks, it uses sockets. Networking operations occur through these sockets. Each socket has a socket descriptor, also known as a file descriptor (although this has nothing to do with the file system). 
 
 When an incoming request arrives on a socket, and you want to write data to this connection, it involves blocking operations. To handle this, a thread is created for each request. However, creating a separate thread for each connection is not practical, especially when dealing with thousands of requests.

> [!WARNING]
> **Correction: Node does not create a thread per request**
>
> The paragraph above describes the **naive approach** that older servers used, and that Node specifically avoids. It is not what libuv does. Read it as: *"If we handled sockets with blocking calls, we would need one thread per connection, which doesn't scale."* The next paragraph explains what libuv does instead.

 
  Instead, the system uses efficient mechanisms provided by the OS, such as `epoll` (on Linux) or `kqueue` on macOS. These mechanisms handle multiple file descriptors (sockets) without needing a thread per connection:

  Here How it works:
  - `epoll` (**Linux**) and `kqueue` (**macOS**) are notification mechanisms used to manage many connections efficiently.
  -  When you create an `epoll` or `kqueue` descriptor, it monitors multiple file descriptors (sockets) for activity.
  -  The OS kernel manages these mechanisms and notifies libuv of any changes or activity on the sockets.
  -  This approach allows the server to handle a large number of connections efficiently without creating a thread for each one.

  The kernel-level mechanisms, like epoll and kqueue , provide a scalable way to manage multiple connections, significantly improving performance and resource utilization in a high-concurrency environment.


### Thread pool vs. epoll, side by side

```mermaid
flowchart LR
    subgraph Main["Main thread"]
        A["fs.readFile()"]
        B["https.get()"]
        CB["Your callbacks"]
    end
    A --> TP["libuv thread pool<br/>T1 T2 T3 T4"]
    TP -- "blocking read()<br/>on a pool thread" --> DISK[("Disk")]
    B --> EP["epoll / kqueue<br/>watches 1000s of sockets"]
    EP -- "socket readable" --> CB
    TP -- "done" --> CB
```

<details>
<summary><b>Walkthrough:</b> Thread pool vs. epoll: two ways libuv waits</summary>

1. **Two different calls.** `fs.readFile()` (file) and `https.get()` (network) are both async, but libuv handles them very differently.
2. **Files go to the thread pool.** Reading a file has no reliable async OS API on every platform, so libuv gives the job to one of its **4 pool threads** (T1–T4).
3. **The pool thread blocks, not you.** That worker makes a normal blocking `read()` call to the disk and waits. Your main thread keeps running JavaScript the whole time. If all 4 threads are busy, the next file job queues up.
4. **Sockets go to epoll / kqueue.** Network sockets *do* have an efficient OS mechanism. libuv registers the socket with **epoll** (Linux) or **kqueue** (macOS), which can watch **thousands of sockets** without a thread for each.
5. **The OS notifies.** When data arrives, the kernel marks the socket as *readable* and epoll reports it to libuv during the event loop's **poll phase**.
6. **Both end the same way.** Whether a pool thread finished or epoll reported an event, libuv queues your **callback**, and it runs on the **main thread**. That's why heavy `crypto` or `fs` work can be limited by pool size, while 10,000 open connections aren't.

</details>

## Important points to follow:

 1 **DON'T BLOCK THE MAIN THREAD**
 - Don't use `sync` methods
 - Don't do operations on `heavy JSON Object` it will make load on main thread.
 - Avoid complex `Regular Expression`.
 - Avoid `Complex calculations` and big or `infine loops`.

 2 **Data Structures is important**
 - `epoll `- *Red Balck tree*
 - `timers` -*min heap*

 3 **Naming is very Important**

 4 **There's is always lots to learn**
