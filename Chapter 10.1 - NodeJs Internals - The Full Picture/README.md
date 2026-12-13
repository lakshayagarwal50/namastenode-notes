# Chapter 10.1: Node.js Internals: The Full Picture

Over the last few chapters you took Node.js apart one piece at a time: V8, the module system, libuv, the event loop, the thread pool. Each chapter zoomed in on **one** part. This chapter zooms out. You'll see every part on **one map**, follow one small program and one HTTP request through **all** of them, and finally see how the pieces you learned separately fit together.

> [!NOTE]
> **In this chapter you'll learn**
> - the five layers of Node.js, and what each one is responsible for
> - who owns which queue: V8, Node.js or libuv
> - how one program travels through every layer, line by line
> - how one HTTP request travels from the network card to your function and back
> - the mistakes people make when they draw this picture themselves
>
> **Before you start:** this chapter connects the earlier ones, so read them first:
> - [Chapter 02: JS on the Server](../Chapter%2002%20JS%20on%20the%20Server/README.md): what V8 is and how Node.js wraps it
> - [Chapter 05: Diving in to NodeJS github repo](../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md): `lib/`, `src/` and `deps/` in Node's source code
> - [Chapter 06: libuv & async IO](../Chapter%2006%20-%20libuv%20%26%20async%20IO/README.md): sync vs async, and what libuv is
> - [Chapter 08: Deep dive into v8 JS Engine](../Chapter%2008%20-%20%20Deep%20dive%20into%20v8%20JS%20Engine/README.md): call stack, heap and garbage collection
> - [Chapter 09: libuv & event loop](../Chapter%2009%20-%20libuv%20%26%20event%20loop/README.md): the six phases and the microtask queues
> - [Chapter 10: Thread Pool in libuv](../Chapter%2010%20-%20Thread%20Pool%20in%20libuv/README.md): the thread pool and epoll / kqueue
>
> The example program is in [`Code/tour.js`](./Code/tour.js).

---

## Where we are

Let's recap the story so far in a few sentences, because this chapter is all about connecting them:

- **Chapter 02** said Node.js is a C++ program that **embeds V8**. V8 runs JavaScript, and nothing else.
- **Chapter 05** showed the Node.js source code: JavaScript in `lib/`, C++ in `src/`, and big libraries like V8 and libuv in `deps/`.
- **Chapter 06** introduced **libuv**, the C library that does the waiting (for files, networks, timers) so JavaScript doesn't have to.
- **Chapter 08** opened V8: the **call stack**, the **heap**, the compilers, and the **garbage collector**.
- **Chapter 09** explained the **event loop**: six phases, plus two microtask queues that run after every callback.
- **Chapter 10** showed **where** the waiting happens: a **thread pool** for files and heavy crypto, and the operating system's **epoll / kqueue / IOCP** for network sockets.

Each of those chapters drew its own small diagram. That's how you learn, one piece at a time. But in an interview, or when your server is slow and you need to understand why, you need the **whole** picture in your head at once.

So the question for this chapter is:

> **When I write `fs.readFile(...)` or a server receives a request, what exactly happens, in which part of Node.js, and in what order?**

By the end, you'll be able to draw the full map from memory and walk any piece of code through it.

---

## The map: Node.js in five layers

The picture has two halves. The first half is **who calls whom**: when your code asks for something, how the request travels **down** through the layers. The second half is **how results come back up**: the cycle that brings a finished job back to your JavaScript as a callback. Let's draw them one at a time. (Click any box to see what it does, or press **Step through** to go layer by layer.)

### Half 1: the layers, top to bottom

```diagram
{
  "type": "layers",
  "title": "Node.js, layer by layer",
  "up": {
    "label": "callbacks come back up",
    "detail": "Calls go **down**; results come back **up**. When a timer expires, a socket is ready or a pool job finishes, libuv queues a callback, and the event loop hands it to V8 when the call stack is empty. Half 2 below shows that cycle."
  },
  "layers": [
    {
      "name": "Your code",
      "tag": "JavaScript",
      "icon": "file-code",
      "color": "blue",
      "items": [
        {
          "label": "app.js",
          "icon": "file-code"
        }
      ],
      "down": "runs in",
      "detail": "Your own files: functions, callbacks, Promises, timers, I/O calls. Plain JavaScript. On its own it can't touch files, the network or even a timer: every one of those goes through the layers below.",
      "link": {
        "label": "Chapter 03: your first Node.js program",
        "href": "../Chapter%2003%20-%20Let%27s%20Write%20the%20code/README.md"
      }
    },
    {
      "name": "V8 engine",
      "tag": "C++ · main thread",
      "icon": "cpu",
      "color": "green",
      "items": [
        {
          "label": "Call stack",
          "icon": "layers",
          "detail": "The list of functions running **right now**. There's only one, so only one piece of JavaScript runs at a time. That's what \"single-threaded\" means."
        },
        {
          "label": "Heap",
          "icon": "memory",
          "detail": "Where objects, arrays, functions and closures are stored."
        },
        {
          "label": "Garbage collector",
          "icon": "trash",
          "detail": "Frees heap objects nothing can reach any more. It's **generational**: new objects are cleaned often and fast, long-lived ones less often, mostly on background threads."
        },
        {
          "label": "Promise queue",
          "icon": "list-ordered",
          "detail": "`.then`, code after `await`, and `queueMicrotask`. The **only** queue V8 owns. Drained after every callback, right after Node's nextTick queue."
        }
      ],
      "down": "calls fs, http, setTimeout",
      "detail": "Runs your JavaScript: one call stack, a heap, a garbage collector, and the compilers that make hot code fast. V8 knows the JavaScript language and nothing else: **no timers, no files, no network, no event loop**.",
      "link": {
        "label": "Chapter 08: Deep dive into V8",
        "href": "../Chapter%2008%20-%20%20Deep%20dive%20into%20v8%20JS%20Engine/README.md"
      }
    },
    {
      "name": "Node.js core",
      "tag": "JavaScript · lib/",
      "icon": "hexagon",
      "color": "amber",
      "items": [
        {
          "label": "fs · http · crypto",
          "icon": "package",
          "detail": "The modules you `import`. They're JavaScript written by the Node.js team: they check your arguments, then call down into C++."
        },
        {
          "label": "nextTick queue",
          "icon": "zap",
          "detail": "`process.nextTick` callbacks. It belongs to **Node**, not V8, and is drained first after every callback."
        },
        {
          "label": "Immediate queue",
          "icon": "list-checks",
          "detail": "`setImmediate` callbacks. Node keeps the list; libuv's **check** phase runs it."
        }
      ],
      "down": "calls into C++",
      "detail": "The JavaScript half of Node.js. When you call `fs.readFile`, you're calling JavaScript in `lib/fs.js`, which validates your arguments and calls a C++ binding. It also owns the nextTick and setImmediate queues.",
      "link": {
        "label": "Chapter 05: Node's source code",
        "href": "../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md#a-tour-of-nodejss-source-code"
      }
    },
    {
      "name": "C++ bindings",
      "tag": "C++ · src/",
      "icon": "cable",
      "color": "cyan",
      "items": [
        {
          "label": "JS ↔ C bridge",
          "icon": "plug",
          "detail": "JavaScript can't call C functions directly. The bindings turn your call into a job for libuv, or for one of the libraries next to it."
        }
      ],
      "side": {
        "label": "uses",
        "items": [
          {
            "label": "llhttp",
            "icon": "braces",
            "detail": "Parses the raw text of HTTP requests and responses, very fast."
          },
          {
            "label": "OpenSSL",
            "icon": "lock",
            "detail": "TLS (the \"S\" in HTTPS) and the `crypto` module."
          },
          {
            "label": "zlib",
            "icon": "file-archive",
            "detail": "Compression, such as gzip."
          },
          {
            "label": "c-ares",
            "icon": "globe",
            "detail": "DNS lookups for `dns.resolve*()`."
          }
        ]
      },
      "down": "hands over async work",
      "detail": "The bridge between JavaScript and C/C++. Not to be confused with **Node-API** (N-API), which is the public C API for native add-ons.",
      "link": {
        "label": "Chapter 05: Node's source code",
        "href": "../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md#a-tour-of-nodejss-source-code"
      }
    },
    {
      "name": "libuv",
      "tag": "C library",
      "icon": "refresh",
      "color": "purple",
      "items": [
        {
          "label": "Event loop",
          "icon": "repeat",
          "detail": "Six phases, round and round: timers, pending callbacks, idle/prepare, poll, check, close. It decides which callback runs next."
        },
        {
          "label": "Timer heap",
          "icon": "alarm-clock",
          "detail": "Timers kept sorted by expiry time (a **min-heap**), so the next one to fire is always on top."
        },
        {
          "label": "Thread pool ×4",
          "icon": "users",
          "detail": "4 threads (by default) for blocking or heavy work: files, `dns.lookup`, `pbkdf2`, `scrypt`, zlib. A pool thread waits, so your main thread doesn't."
        }
      ],
      "down": "watch sockets · read files",
      "detail": "The part that **waits**. For every job it picks how to wait: the kernel watches sockets, the thread pool handles files and heavy crypto, the timer heap tracks timers. And it runs the event loop.",
      "link": {
        "label": "Chapter 06: libuv & async I/O",
        "href": "../Chapter%2006%20-%20libuv%20%26%20async%20IO/README.md"
      }
    },
    {
      "name": "OS kernel",
      "tag": "operating system",
      "icon": "server",
      "color": "slate",
      "items": [
        {
          "label": "epoll · kqueue · IOCP",
          "icon": "radar",
          "detail": "One thread can say \"watch these 10,000 sockets and wake me when any is ready\". epoll on Linux, kqueue on macOS, IOCP on Windows."
        },
        {
          "label": "Network stack",
          "icon": "network",
          "detail": "Receives packets, completes TCP handshakes, and buffers incoming data for each socket."
        },
        {
          "label": "File system",
          "icon": "folder",
          "detail": "Reads and writes the disk. Pool threads call it with ordinary blocking calls."
        }
      ],
      "detail": "The only part that really talks to hardware: the network card and the disk. Everything above it is asking the kernel to do something, then waiting to hear back.",
      "link": {
        "label": "Chapter 10: Thread pool and epoll",
        "href": "../Chapter%2010%20-%20Thread%20Pool%20in%20libuv/README.md"
      }
    }
  ]
}
```

### Half 2: the cycle that brings results back

Calls go **down**. Results come back **up**, always through the same cycle. This half is where the event loop and the microtask queues live:

```mermaid
flowchart TD
    A["Your code starts async work:<br/>setTimeout, fs.readFile, a socket..."] --> W{"Who does the waiting?"}
    W -- "a timer" --> T["libuv timer heap<br/>(soonest expiry on top)"]
    W -- "a socket" --> K["Kernel: epoll / kqueue / IOCP"]
    W -- "a file, dns.lookup,<br/>pbkdf2, zlib" --> P["libuv thread pool"]
    T -- "time is up" --> Q["A callback is ready,<br/>waiting in an event loop phase"]
    K -- "socket is ready" --> Q
    P -- "job finished" --> Q
    Q --> S["The call stack is empty:<br/>V8 runs ONE callback"]
    S --> N["Drain the process.nextTick queue (Node)"]
    N --> PR["Drain the Promise microtask queue (V8)"]
    PR --> L{"Anything still pending?"}
    L -- "yes: next callback,<br/>or wait in the poll phase" --> Q
    L -- "nothing at all" --> X(["The process exits"])
```

<details>
<summary><b>Walkthrough:</b> How a finished job comes back to your JavaScript</summary>

1. **Your code starts async work** and immediately moves on. Nothing waits on the main thread.
2. **Who waits depends on the job.** Timers wait in libuv's **timer heap**. Sockets wait in the **kernel** (epoll / kqueue / IOCP). Files, `dns.lookup`, `pbkdf2` and zlib wait on a **thread-pool** thread.
3. **When the wait is over**, the job's callback is queued in the right **event loop phase**: timers in the timers phase, finished I/O and pool jobs in the poll phase.
4. **One callback at a time.** Only when the call stack is **empty** does the loop hand **one** ready callback to V8, and it runs to completion. (That callback may start new async work, which starts the cycle again from the top.)
5. **Microtasks after every callback.** When it finishes, Node drains the **nextTick queue**, then V8 drains the **Promise queue**, before anything else can run.
6. **Next, or exit.** If anything is still pending (a timer, a listening server, an open socket, a job on the pool), the loop takes the next ready callback or **waits in the poll phase** for one. If nothing at all is pending, the process exits.

</details>

Those two diagrams together are the answer to "explain Node.js architecture". Everything else in this chapter is a closer look at one part of it. Let's go layer by layer, top to bottom, and connect each one to the chapter where you met it.

---

## Layer 1: your JavaScript, running in V8

Your code is plain JavaScript. **V8** runs it ([Chapter 08](../Chapter%2008%20-%20%20Deep%20dive%20into%20v8%20JS%20Engine/README.md)):

- The **call stack** keeps track of which function is running right now. There is **one** call stack, so only one piece of JavaScript runs at any moment. This is what "Node.js is single-threaded" really means.
- The **heap** stores your objects, arrays, functions and closures.
- The **garbage collector** frees heap memory that nothing points to any more. It splits the heap into a **young generation** (new objects, cleaned very often with a fast "scavenge") and an **old generation** (survivors, cleaned less often with mark-sweep-compact). Much of that work happens on background threads.
- The compilers (**Ignition, Sparkplug, Maglev, TurboFan**) make hot code fast.

Here's the part that surprises people: **V8 on its own has no `setTimeout`, no files, no network, and no event loop.** It only knows the JavaScript language. It does have **one** queue of its own: the **Promise microtask queue**, because Promises are part of the JavaScript language itself.

> [!IMPORTANT]
> Remember this split, because interviewers love it: the **Promise queue belongs to V8**. The **`process.nextTick` queue belongs to Node.js**. The **event loop and its phases belong to libuv**. Three different owners.

---

## Layer 2: Node.js's own JavaScript library

When you write:

```javascript
const fs = require("node:fs"); // or: import fs from "node:fs";
fs.readFile("notes.txt", "utf-8", (err, text) => console.log(text));
```

the `readFile` you're calling is **JavaScript too**. It lives in Node's source code in `lib/fs.js` ([Chapter 05](../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md#a-tour-of-nodejss-source-code)). It checks your arguments ("is the path a string? is the callback a function?"), prepares a request object, and then calls into C++.

This layer also owns two things the event loop needs:

- the **`process.nextTick` queue** (written in JavaScript, in `lib/internal/process/task_queues.js`)
- the **`setImmediate` queue** and the bookkeeping for **timers**, which libuv then drives

So when you see "Node.js APIs" in a diagram, picture **two** halves: a JavaScript half (this layer) and a C++ half (the next layer).

---

## Layer 3: the C++ bindings, the bridge

JavaScript can't call a C function directly. The **bindings** in Node's `src/` folder are the bridge. When `lib/fs.js` needs to open a file, it calls a binding (for example in `src/node_file.cc`), which builds a libuv request and hands it over.

The bindings also connect Node to the other C/C++ libraries in `deps/`:

| Library | What it does for you |
|---|---|
| **V8** | runs your JavaScript |
| **libuv** | event loop, timers, async I/O, thread pool |
| **llhttp** | parses the raw text of HTTP requests and responses, very fast |
| **OpenSSL** | TLS (the "S" in HTTPS) and the `crypto` module |
| **zlib** | compression (`gzip`) |
| **c-ares** | DNS lookups for `dns.resolve*()` |

> [!NOTE]
> You may see these bindings called the "Node API". Careful: **Node-API** (also written N-API) is a **different** thing. It's a stable C API for people who write **native add-ons** (npm packages with C/C++ code). The internal bindings Node uses for `fs` and `http` are not Node-API.

---

## Layer 4: libuv, the part that waits

**libuv** ([Chapter 06](../Chapter%2006%20-%20libuv%20%26%20async%20IO/README.md)) is where "asynchronous" actually happens. For every job it gets, it chooses **how to wait** ([Chapter 10](../Chapter%2010%20-%20Thread%20Pool%20in%20libuv/README.md)):

| Job | How libuv waits | Uses a pool thread? |
|---|---|---|
| **Timers** (`setTimeout`, `setInterval`) | keeps them sorted by expiry time, soonest on top (a **min-heap**), and checks them in the **timers** phase | no |
| **Network sockets** (HTTP, TCP, database connections) | registers them with the kernel's **epoll** (Linux), **kqueue** (macOS) or **IOCP** (Windows) and asks "tell me when any of these is ready" | no |
| **Files**, `dns.lookup`, `crypto.pbkdf2` / `scrypt` / `randomBytes`, async `zlib` | runs the blocking call on one of its **4 pool threads** | yes |

And libuv runs the **event loop** ([Chapter 09](../Chapter%2009%20-%20libuv%20%26%20event%20loop/README.md)): the loop that collects finished work and decides which callback runs next.

> [!NOTE]
> **About the timer heap.** Node.js groups your timers in JavaScript (timers with the same duration share a list, and the lists are kept in a priority queue sorted by expiry). It then asks libuv for **one** native timer, set to the soonest expiry. libuv keeps its own timers in a **min-heap**, a structure where the smallest value, the soonest expiry, is always on top. Either way the idea is the same: finding "the next timer to fire" is instant, no matter how many timers you have.

---

## Layer 5: the operating system kernel

At the bottom is the **kernel**, the core of the operating system. It's the only part that really talks to hardware:

- The **network stack** receives packets from the network card, completes TCP handshakes, and puts incoming data into a buffer for each socket.
- **epoll / kqueue** let one thread say "watch these 10,000 sockets and wake me when any of them has data". **IOCP** on Windows works slightly differently (it reports "this operation **finished**" rather than "this socket is **ready**"), but libuv hides that difference from you.
- The **file system** and disk drivers read and write files. A pool thread calls them with ordinary blocking calls like `read()`; the pool thread waits, your main thread doesn't.

---

## Who owns which queue?

Now that you know the layers, let's put every queue in its proper home. This table is worth memorising:

| Queue | Owner | What goes in it | When it runs |
|---|---|---|---|
| **`process.nextTick` queue** | Node.js (JavaScript side) | `process.nextTick(fn)` | after **every** callback, **first** |
| **Promise microtask queue** | **V8** | `.then`, `.catch`, `.finally`, code after `await`, `queueMicrotask` | after every callback, right after the nextTick queue |
| **Timers** | libuv (plus Node's timer lists) | `setTimeout`, `setInterval` | **timers** phase, once their time has passed |
| **Pending callbacks** | libuv | a few I/O callbacks deferred from the previous turn, such as some TCP errors (`ECONNREFUSED`) | **pending callbacks** phase |
| **I/O callbacks** | libuv | finished file reads, data on a socket, finished pool jobs | **poll** phase |
| **Immediates** | Node.js, driven by libuv | `setImmediate` | **check** phase |
| **Close callbacks** | libuv | `socket.on("close")`, closed handles | **close callbacks** phase |

---

## Zooming in: one turn of the event loop

The cycle above showed the event loop as one box. Here it is opened up: the six phases, and the check at the end that decides whether Node.js keeps running.

```diagram
{
  "type": "cycle",
  "title": "One turn of the event loop",
  "color": "purple",
  "link": {
    "label": "Chapter 09: libuv & the event loop",
    "href": "../Chapter%2009%20-%20libuv%20%26%20event%20loop/README.md"
  },
  "phases": [
    {
      "name": "timers",
      "sub": "setTimeout",
      "icon": "alarm-clock",
      "detail": "Runs callbacks of timers whose delay has passed. The delay is a **minimum**, never an exact time."
    },
    {
      "name": "pending",
      "sub": "deferred I/O",
      "icon": "hourglass",
      "detail": "A few I/O callbacks libuv put off from the previous turn, such as some TCP errors (`ECONNREFUSED`). You'll rarely notice this phase."
    },
    {
      "name": "idle, prepare",
      "sub": "libuv internals",
      "icon": "settings",
      "detail": "libuv's own housekeeping. None of your code runs here."
    },
    {
      "name": "poll",
      "sub": "I/O · waits here",
      "icon": "inbox",
      "detail": "The busiest phase: finished file reads, data on sockets, finished pool jobs. If nothing else is due, the loop **waits here** without using the CPU, until an event arrives or the next timer is due."
    },
    {
      "name": "check",
      "sub": "setImmediate",
      "icon": "zap",
      "detail": "`setImmediate` callbacks. It comes right after poll, which is why `setImmediate` inside an I/O callback always beats `setTimeout(0)`."
    },
    {
      "name": "close",
      "sub": "'close' events",
      "icon": "door-closed",
      "detail": "Callbacks for closed handles, like `socket.on(\"close\")`. Then, if anything is still pending, the loop goes round again. If nothing is, the process exits."
    }
  ],
  "center": {
    "name": "Microtasks",
    "sub": "nextTick → Promises\nafter EVERY callback",
    "icon": "list-ordered",
    "color": "green",
    "detail": "Not a phase. After **every single callback** in any phase (and once after your main script), Node drains the whole `process.nextTick` queue, then the whole Promise queue, and only then moves on. That's why `.then` beats `setTimeout(0)`."
  },
  "footer": "Nothing pending after a full turn (no timers, servers, sockets or I/O)? The process exits."
}
```

And here's what happens **inside** any one of those phases. This is the "Node.js 11+ rule" from [Chapter 09](../Chapter%2009%20-%20libuv%20%26%20event%20loop/README.md#microtasks-processnexttick-and-promises): microtasks are drained after **every single callback**, not just between phases.

```mermaid
flowchart TD
    A["A phase has callbacks waiting"] --> B["Run ONE callback on the call stack"]
    B --> C["Stack is empty again:<br/>drain the whole process.nextTick queue"]
    C --> D["Drain the whole Promise microtask queue"]
    D --> E{"Did those add new<br/>nextTick callbacks?"}
    E -- "yes" --> C
    E -- "no" --> F{"More callbacks<br/>in this phase?"}
    F -- "yes" --> B
    F -- "no" --> G["Move to the next phase"]
```

<details>
<summary><b>Walkthrough:</b> What happens inside a phase</summary>

1. **One callback at a time.** The loop takes **one** callback from the current phase's queue and runs it on the call stack. It runs **to completion**; nothing interrupts it.
2. **nextTick queue first.** As soon as the stack is empty, Node runs **every** callback in the nextTick queue, including ones added while it's draining.
3. **Then the Promise queue.** Then V8 runs **every** Promise callback, including Promises resolved while it's draining.
4. **Round again if needed.** If a Promise callback called `process.nextTick`, Node goes back and drains the nextTick queue again, then Promises again, until **both** are empty.
5. **Next callback.** Only then does the loop take the **next** callback of this phase. When the phase's queue is empty (or a safety limit is reached), the loop moves to the next phase.

</details>

> [!WARNING]
> Because microtasks are drained **completely**, a `nextTick` or Promise callback that keeps scheduling more of itself **starves** the event loop: no timer, no request, no file read ever gets a turn. The whole server freezes, even though no single function is slow.

---

## Following one program through every layer

Time to use the map. Here's one small program that touches almost every part of Node.js: synchronous code, both microtask queues, a timer, a file read, `setImmediate` and a CPU-heavy crypto job.

```javascript
// tour.js: one small program that visits every part of Node.js.
const fs = require("node:fs");
const crypto = require("node:crypto");

console.log("sync: start");

// A timer. libuv keeps it, sorted by "which timer expires first?"
setTimeout(() => console.log("timers phase: setTimeout 0"), 0);

// A file read. A thread-pool thread does the reading; the callback comes back in the poll phase.
fs.readFile(__filename, () => {
  console.log("poll phase: file read finished");

  // Scheduled from INSIDE an I/O callback, so this order is guaranteed:
  setTimeout(() => console.log("timers phase (next turn): setTimeout 0"), 0);
  setImmediate(() => console.log("check phase: setImmediate"));
  process.nextTick(() => console.log("microtask: nextTick inside the I/O callback"));
});

// CPU-heavy work. This also goes to the thread pool.
crypto.pbkdf2("secret", "salt", 300000, 32, "sha512", () => {
  console.log("poll phase: pbkdf2 finished (slow, so it comes last)");
});

// Microtasks. They run as soon as the current piece of JavaScript finishes.
Promise.resolve().then(() => console.log("microtask: promise"));
process.nextTick(() => console.log("microtask: nextTick"));

console.log("sync: end");
```

Before reading the output, try to predict it using the map. Then check:

```
sync: start
sync: end
microtask: nextTick
microtask: promise
timers phase: setTimeout 0
poll phase: file read finished
microtask: nextTick inside the I/O callback
check phase: setImmediate
timers phase (next turn): setTimeout 0
poll phase: pbkdf2 finished (slow, so it comes last)
```

### What just happened, layer by layer

Let's walk through it slowly. This is the most important part of the chapter.

**Phase 0: the main script runs (V8, call stack).**

1. `console.log("sync: start")` runs right away.
2. `setTimeout(..., 0)` goes down through Node's timers code into **libuv**, which records "run this in at least 1 ms" (Node turns a 0 ms delay into 1 ms). Nothing waits; the next line runs immediately.
3. `fs.readFile(...)` goes from `lib/fs.js` through the **C++ bindings** to **libuv**, which hands the job to a **thread-pool thread**. That thread now does the opening and reading. Your main thread doesn't wait.
4. `crypto.pbkdf2(...)` takes the same path to **another** pool thread. Now two pool threads are busy, and two are free.
5. `Promise.resolve().then(...)` puts a callback in **V8's Promise queue**.
6. `process.nextTick(...)` puts a callback in **Node's nextTick queue**.
7. `console.log("sync: end")` runs. The script is finished; the call stack is empty.

**The microtask checkpoint.**

8. The stack is empty, so Node drains the **nextTick queue** first: `microtask: nextTick`.
9. Then V8 drains the **Promise queue**: `microtask: promise`.

**The event loop starts.**

10. **Timers phase:** the 1 ms has passed, so `timers phase: setTimeout 0` runs.
11. **Poll phase:** a pool thread has finished reading the file (reading a small file is fast). libuv runs the `readFile` callback: `poll phase: file read finished`. Inside it, we schedule a timer, an immediate and a nextTick.
12. The callback finishes, so microtasks run: `microtask: nextTick inside the I/O callback`.
13. **Check phase** comes right after poll: `check phase: setImmediate`.
14. **Next turn, timers phase:** `timers phase (next turn): setTimeout 0`.
15. Meanwhile, the other pool thread is still hashing. pbkdf2 with 300,000 rounds is **deliberately slow**. The loop **waits in the poll phase** until the pool thread reports it's done, then runs the callback: `poll phase: pbkdf2 finished`.
16. Nothing is pending any more (no timers, no I/O, no servers), so **the process exits**.

> [!TIP]
> Notice how the same rule from Chapter 09 shows up again: **inside an I/O callback, `setImmediate` always runs before `setTimeout(0)`**, because check comes right after poll, while timers only come around on the next turn. Now you can see *why* on the map: poll → check → close → (next turn) timers.

### Which parts of that order are guaranteed?

It's worth being honest here, because this is exactly what tricky interview questions test:

- **Guaranteed:** synchronous code first. Then **all** nextTicks, then **all** Promise callbacks. Inside an I/O callback: nextTick, then `setImmediate`, then the new `setTimeout`.
- **Not guaranteed:** whether the top-level `setTimeout(0)` runs before the file read finishes. On a normal machine the timer wins easily (1 ms vs a file read through the thread pool), but it's a race between a timer and real I/O. On a heavily loaded machine the order could change. And `pbkdf2` comes last only because we made it slow on purpose.

### What changes in an ES Module?

If you save the same program as `tour.mjs` (with `import` instead of `require`, and `import.meta.filename` instead of `__filename`), the output is the same on Node.js 26. That's new.

On **Node.js 20 to 24**, the top-level `.then` ran **before** the top-level `nextTick` in an ES Module, because Node evaluated ES Modules as part of the Promise queue. Since **Node.js 26.14**, Node loads most ES Modules **synchronously**, just like CommonJS, so the normal rule applies. The old behaviour still appears when the module (or anything it imports) uses **top-level `await`**. [Chapter 09](../Chapter%2009%20-%20libuv%20%26%20event%20loop/README.md#es-modules-and-the-top-level-order) shows both cases.

---

## Following one HTTP request through every layer

The program above was a script. But you're learning Node.js to build **servers**, so let's follow the thing a server does all day: answer a request. Say a server is running this:

```javascript
const http = require("node:http");
const fs = require("node:fs");

const server = http.createServer((req, res) => {
  // runs once per request, on the main thread
  fs.readFile("./profile.json", "utf-8", (err, json) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(json);
  });
});

server.listen(3000);
```

and a browser asks for `http://localhost:3000/profile`. Here's the journey, in two views: the **Steps** view first, then the exact sequence diagram.

<!-- tabs -->
<!-- tab: Steps -->

### The request journey, step by step

```mermaid
flowchart TD
    S1["1. server.listen(3000):<br/>libuv opens a listening socket<br/>and registers it with epoll"] --> S2["2. Browser connects:<br/>the KERNEL completes the TCP handshake"]
    S2 --> S3["3. epoll reports: listening socket is ready"]
    S3 --> S4["4. Poll phase: libuv accepts the connection<br/>and starts watching the new socket"]
    S4 --> S5["5. Request bytes arrive:<br/>epoll reports the socket readable"]
    S5 --> S6["6. Poll phase: libuv reads the bytes,<br/>llhttp parses the HTTP text"]
    S6 --> S7["7. Node builds req and res,<br/>V8 runs YOUR handler"]
    S7 --> S8["8. Handler calls fs.readFile:<br/>job goes to a pool thread, handler returns"]
    S8 --> S9["9. Main thread is free:<br/>other requests are handled meanwhile"]
    S9 --> S10["10. Pool thread finishes:<br/>libuv queues the readFile callback"]
    S10 --> S11["11. Poll phase: V8 runs the callback,<br/>res.end(json) writes to the socket"]
    S11 --> S12["12. Kernel sends the response bytes;<br/>connection stays open (keep-alive)"]
```

<details>
<summary><b>Walkthrough:</b> One HTTP request, through every layer</summary>

1. **Listening.** `server.listen(3000)` goes through `lib/net.js` and the bindings to libuv, which opens a socket on port 3000 and registers it with **epoll** (or kqueue). Because a listening server is always "pending", the event loop never runs out of work, and the process keeps running.
2. **The handshake happens in the kernel.** The browser's TCP handshake (SYN, SYN-ACK, ACK) is completed by the **operating system**, not by your JavaScript. The finished connection waits in a queue called the **backlog**.
3. **epoll wakes the loop.** The event loop was waiting in the **poll** phase. epoll reports "the listening socket has a new connection".
4. **Accept.** Still in poll, libuv **accepts** the connection: the kernel creates a new socket just for this client, and libuv registers that socket with epoll too.
5. **Bytes arrive.** The browser sends `GET /profile HTTP/1.1` plus headers. The kernel stores the bytes in the socket's buffer, and epoll reports "this socket is readable".
6. **Parse.** In the poll phase, libuv reads the bytes. Node's **llhttp** parser (C code) turns the raw text into a method, a URL and headers.
7. **Your handler runs.** Node creates the `req` and `res` objects and emits the `request` event. **V8 runs your function** on the call stack. This is the only step where your code is running.
8. **Async work.** Your handler calls `fs.readFile`. That job goes to a **pool thread**, and your handler returns immediately. The call stack is empty again.
9. **The main thread is free.** While the disk is being read, the event loop goes on serving other connections. This is the whole point of Node.js.
10. **The pool thread finishes.** It tells libuv, which wakes the loop and queues your `readFile` callback for the **poll** phase.
11. **Respond.** V8 runs your callback. `res.end(json)` formats the status line and headers and hands the bytes to libuv, which writes them to the socket **without blocking** (if the kernel's send buffer is full, libuv waits for epoll to say "writable" and continues later).
12. **Send and keep alive.** The kernel sends the bytes over the network. With HTTP/1.1, the connection usually stays open (**keep-alive**), so the browser's next request skips steps 2 to 4.

</details>

<!-- tab: Sequence diagram -->

### The request journey as a sequence diagram

```mermaid
sequenceDiagram
    participant B as Browser
    participant K as OS kernel (epoll)
    participant L as libuv event loop
    participant P as Thread pool
    participant J as Your JS (V8)
    B->>K: TCP handshake to port 3000
    K->>L: listening socket ready (poll phase)
    L->>K: accept() and watch the new socket
    B->>K: GET /profile HTTP/1.1
    K->>L: socket readable (poll phase)
    L->>J: llhttp parses, Node runs your handler(req, res)
    J->>P: fs.readFile("./profile.json")
    Note over J,L: handler returns, main thread is free for other requests
    P->>L: file read done
    L->>J: run the readFile callback (poll phase)
    J->>K: res.end(json), non-blocking write
    K->>B: HTTP/1.1 200 OK + JSON body
```

<details>
<summary><b>Walkthrough:</b> The same journey, arrow by arrow</summary>

1. **Arrow 1: handshake.** The browser opens a TCP connection to port 3000. The kernel completes the handshake by itself.
2. **Arrow 2: wake-up.** epoll tells the waiting event loop that the listening socket has a new connection.
3. **Arrow 3: accept.** libuv accepts it and asks epoll to watch the new client socket.
4. **Arrow 4: request.** The request text arrives in the kernel's buffer for that socket.
5. **Arrow 5: readable.** epoll reports the socket readable during the poll phase.
6. **Arrow 6: your code.** libuv reads the bytes, **llhttp** parses them, and Node calls your handler with `req` and `res`.
7. **Arrow 7: async file read.** Your handler starts a file read on the thread pool and returns. The note shows the key moment: the main thread is now free.
8. **Arrow 8: job done.** The pool thread finishes and notifies the event loop.
9. **Arrow 9: callback.** In the poll phase, V8 runs your `readFile` callback.
10. **Arrows 10 and 11: response.** `res.end` hands the bytes to the kernel without blocking, and the kernel delivers `200 OK` with the JSON to the browser.

</details>

<!-- /tabs -->

Look at how little of that journey is **your** code: only step 7 and step 11. Everything else is the kernel, libuv, llhttp and the thread pool. That's why one Node.js process can keep thousands of connections open: an idle connection is just an entry in epoll's list, not a thread and not a running function.

And it also shows the danger. Steps 7 and 11 run on **the one main thread**. If your handler spends 2 seconds in a loop, **no other request** can reach step 7 or 11 during those 2 seconds. The waiting is shared out; the JavaScript is not.

You'll build servers like this in [Chapter 11: Creating the Server](../Chapter%2011%20-%20Creating%20the%20Server/README.md), and in [Chapter 11.1](../Chapter%2011.1%20-%20How%20a%20Request%20Travels%20-%20HTTP%20Methods%20%26%20Status%20Codes/README.md) you'll follow the **same** request from the browser's side: DNS, IP addresses, ports and the HTTP message itself.

---

## Why the picture matters: three rules that come out of it

Everything in this chapter boils down to three practical rules. You've seen each of them before; here's why they're true, using the map.

1. **Never block the main thread.** There's **one** call stack. Your callbacks for **every** user run there, one after another. A slow `for` loop, a `readFileSync`, a huge `JSON.parse` or a bad regular expression holds the stack, and the event loop can't hand over the next callback. Use async APIs, streams and worker threads ([Chapter 10](../Chapter%2010%20-%20Thread%20Pool%20in%20libuv/README.md#the-golden-rule-dont-block-the-main-thread)).
2. **Know which waiting room you're in.** Network I/O waits in the **kernel** (epoll), which scales to thousands of sockets. Files, `dns.lookup`, `pbkdf2` and zlib wait in the **thread pool**, which has only **4** threads by default. Five slow password hashes at once means the fifth one queues, and so does any file read behind it.
3. **Microtasks can starve everything.** nextTick and Promise queues are drained **completely** after every callback. A callback that keeps adding to them never lets the loop move on.

Say them again in one breath: **one stack, two kinds of waiting, microtasks first.** That's Node.js.

---

## Common mistakes when drawing this picture

If you draw this diagram yourself while learning (and you should), these are the mistakes that creep in. Each one is a real misunderstanding worth fixing.

- **Putting the `process.nextTick` queue inside V8.** V8 only owns the **Promise** queue. The nextTick queue is Node.js code (`lib/internal/process/task_queues.js`). They're drawn next to each other because they run at the same moment, but they have different owners.
- **Saying microtasks run "between phases".** That was true before **Node.js 11**. Since then they run after **every single callback**, inside a phase as well as between phases.
- **Calling the GC just "mark and sweep".** The basic idea is mark-and-sweep, but V8's collector is **generational**: a fast "scavenge" for young objects and mark-sweep-compact for old ones, mostly on background threads.
- **Labelling the bindings "Node API".** The internal C++ bindings are not **Node-API** (N-API), which is the public C API for native add-ons.
- **Drawing your code calling the bindings directly.** In between is Node's own **JavaScript library** (`lib/`), which validates arguments and manages the nextTick, immediate and timer queues.
- **Leaving out the other libraries.** HTTP parsing is done by **llhttp**, HTTPS and crypto by **OpenSSL**, `dns.resolve` by **c-ares**. They're part of the picture.
- **"All crypto uses the thread pool."** Only the **async** heavy functions do (`pbkdf2`, `scrypt`, `randomBytes`, `randomFill`, `generateKeyPair`...). `crypto.createHash("sha256").update(...).digest()` runs right on the main thread.
- **"The event loop pushes callbacks onto the stack whenever they're ready."** It hands over a callback **only when the stack is empty**, and each callback runs to completion. Nothing ever interrupts running JavaScript.
- **"Pending callbacks are for system errors."** It's a phase for I/O callbacks that libuv **deferred from the previous turn**. Some TCP errors (like `ECONNREFUSED`) are the usual example, but "errors" isn't the definition.
- **"Close callbacks close the database connection."** The phase runs callbacks for handles that were **closed**, such as `socket.on("close")`. A database driver's close event only runs here if it's built on a socket close; its own cleanup logic can run in any phase.
- **"Node.js is single-threaded."** Your **JavaScript** runs on one thread. Node.js as a process also has the thread pool, V8's background GC and compiler threads, and more.

---

## The short version

- Node.js has **five layers**: your JavaScript, Node's JavaScript library (`lib/`), the C++ bindings (`src/`), libuv plus other C libraries (`deps/`), and the operating system kernel.
- **V8** runs your JavaScript on **one call stack**, stores objects on the **heap**, cleans up with a **generational GC**, and owns the **Promise microtask queue**. It knows nothing about files, timers or the network.
- **Node.js** owns the **`process.nextTick` queue**, the `setImmediate` queue and timer bookkeeping, and connects JavaScript to C/C++ libraries: libuv, llhttp, OpenSSL, zlib, c-ares.
- **libuv** runs the **event loop** and decides how to wait: the **kernel's epoll / kqueue / IOCP** for sockets, a **thread pool** (4 threads) for files, `dns.lookup`, async crypto and zlib, a **min-heap** for timers.
- The **event loop** runs six phases: timers, pending callbacks, idle/prepare, poll, check, close. It waits in **poll** when there's nothing to do, and exits when nothing is pending.
- After **every** callback: drain **nextTick**, then **Promises**, then the next callback.
- A request's journey is mostly the kernel, libuv and llhttp. **Your code runs only in short bursts** on the one main thread. Keep those bursts short.

---

## Key takeaways

- **One stack, two kinds of waiting, microtasks first.**
- The Promise queue belongs to **V8**, the nextTick queue to **Node.js**, the event loop to **libuv**.
- Network I/O never uses the thread pool; files and heavy crypto do.
- Since Node.js 11, microtasks run after **every callback**, not only between phases.
- In ES Modules on Node.js 26.14+, top-level code follows the same nextTick-then-Promise order as CommonJS, unless top-level `await` is involved.

---

## Interview questions

<details>
<summary><b>Q1.</b> Explain the architecture of Node.js, end to end.</summary>

Node.js is a C++ program built from several parts. **V8** runs JavaScript: one call stack, a heap, a generational garbage collector, JIT compilers, and the Promise microtask queue. **Node's core library** (JavaScript in `lib/`) provides modules like `fs` and `http` and the `process.nextTick` queue. **C++ bindings** (`src/`) connect that JavaScript to C/C++ libraries: **libuv** (event loop, timers, async I/O, thread pool), **llhttp** (HTTP parsing), **OpenSSL** (TLS/crypto), **zlib** and **c-ares**. libuv waits for network I/O with the OS's **epoll/kqueue/IOCP**, and runs blocking work (files, `dns.lookup`, `pbkdf2`, zlib) on a **4-thread pool**. Finished work becomes callbacks in the event loop's phases; the loop hands them to V8 one at a time when the call stack is empty, draining nextTick and Promise microtasks after each.

</details>

<details>
<summary><b>Q2.</b> Where do the microtask queues live?</summary>

The **Promise** microtask queue is part of **V8**, because Promises are part of the JavaScript language. The **`process.nextTick`** queue is part of **Node.js** (JavaScript in `lib/internal/process/task_queues.js`). After every callback, Node drains the nextTick queue first, then asks V8 to run its microtasks, and repeats until both are empty.

</details>

<details>
<summary><b>Q3.</b> Walk me through what happens when you call <code>fs.readFile</code>.</summary>

`fs.readFile` in `lib/fs.js` validates the arguments and calls a C++ binding. The binding creates a libuv request, and libuv puts the job on its **thread pool**, because there's no portable async file API. A pool thread makes blocking open/read/close calls while the main thread keeps running JavaScript. When it finishes, the pool notifies the event loop, which runs the callback in the **poll** phase on the main thread, followed by the microtask queues.

</details>

<details>
<summary><b>Q4.</b> How does an incoming HTTP request reach your route handler?</summary>

The kernel completes the TCP handshake and queues the connection. epoll/kqueue tells libuv, waiting in the **poll** phase, that the listening socket is ready; libuv accepts the connection and watches the new socket. When the request bytes arrive, epoll reports the socket readable, libuv reads the data, **llhttp** parses it, and Node emits the `request` event, which calls your handler with `req` and `res`. Your handler runs on the main thread. `res.end` then hands the response bytes back to the kernel with a non-blocking write.

</details>

<details>
<summary><b>Q5.</b> Is Node.js single-threaded?</summary>

Your **JavaScript** runs on a single thread with one call stack, so only one callback runs at a time. But the Node.js **process** uses more threads: libuv's thread pool (4 by default), V8's background threads for garbage collection and compilation, and any **worker threads** you create. Network I/O needs no extra threads at all, because the kernel watches sockets with epoll/kqueue/IOCP.

</details>

<details>
<summary><b>Q6.</b> What's the difference between the event loop's phases and the microtask queues?</summary>

The **phases** (timers, pending callbacks, idle/prepare, poll, check, close) belong to **libuv** and hold "macrotasks": callbacks for timers, I/O, immediates and closes. The **microtask queues** (nextTick from Node, Promises from V8) don't belong to any phase. They are drained after **every** callback, in every phase, and once after the main script finishes. So the rule is: one macrotask, then all microtasks, then the next macrotask.

</details>

<details>
<summary><b>Q7.</b> Why can one Node.js process hold 10,000 open connections, but get stuck on 5 <code>pbkdf2</code> calls?</summary>

Open connections wait in the **kernel**: epoll/kqueue watches all their sockets at once, and an idle connection costs only a small kernel entry. `pbkdf2` is CPU-heavy work that runs on libuv's **thread pool**, which has only 4 threads by default, so a fifth call waits for a free thread (and so does any file read queued behind it). Different kinds of work wait in different places.

</details>

---

## What's next

You've now seen the inside of Node.js from top to bottom. Next, let's put it to work. In [Chapter 11: Creating the Server](../Chapter%2011%20-%20Creating%20the%20Server/README.md) you'll build the kind of HTTP server whose journey you just followed, using nothing but the built-in `http` module, and learn what servers, IP addresses, ports and sockets are.
