# Chapter 09: libuv & the Event Loop

The **event loop** is the heart of Node.js. It's the loop inside libuv that decides **which callback runs next**. Once you understand it, you can predict the output of any async puzzle an interviewer throws at you, and you'll know why some code makes a server slow.

> [!NOTE]
> **In this chapter you'll learn**
> - what the event loop is and what it's waiting for
> - the **six phases** of each loop iteration, and what runs in each
> - **microtasks**: `process.nextTick` and Promises, and why they jump the queue
> - how ES Modules can change the top-level order of `nextTick` and Promises, and what changed in Node.js 26
> - `setImmediate` vs `setTimeout(0)`
> - when the event loop waits, and when the Node.js process exits
> - how to predict the output of tricky async code, step by step
>
> **Before you start:** read [Chapter 06: libuv & async IO](../Chapter%2006%20-%20libuv%20%26%20async%20IO/README.md) (libuv) and [Chapter 07: sync async, setTimeout Zero - Code](../Chapter%2007%20-%20sync%20async%2C%20setTimeout%20Zero%20-%20Code/README.md) (sync vs async in code). The examples are in [`Code/`](./Code/).

---

## What is the event loop?

Remember the rule from [Chapter 07: sync async, setTimeout Zero - Code](../Chapter%2007%20-%20sync%20async%2C%20setTimeout%20Zero%20-%20Code/README.md): **synchronous code runs first; callbacks run later, when the call stack is empty.** The event loop is the part that makes "later" happen.

In simple terms, it's a loop that keeps asking:

> *"Is the call stack empty? Then, is any callback ready to run? If so, run it. Repeat."*

The callbacks don't all wait in one line. libuv keeps **separate queues** for different kinds of callbacks, and the event loop visits them in a fixed order, called **phases**.

![Event loop phases](./images/Event%20loop%20Phases.png)

---

## The six phases

Every turn of the event loop (one **iteration**, or **tick**) goes through these phases in order:

| # | Phase | What runs here |
|---|---|---|
| 1 | **timers** | `setTimeout` and `setInterval` callbacks whose time has come |
| 2 | **pending callbacks** | a few system-level I/O callbacks deferred from the last iteration (for example some TCP errors) |
| 3 | **idle, prepare** | internal libuv housekeeping; none of your code runs here |
| 4 | **poll** | **I/O callbacks**: a file was read, data arrived on a socket, a database replied. If nothing else is scheduled, the loop **waits here** for new events |
| 5 | **check** | `setImmediate` callbacks |
| 6 | **close callbacks** | close events, such as `socket.on("close", ...)` |

In day-to-day work you only deal with four of them: **timers, poll, check and close**. That's why you'll often see the event loop drawn with four phases (including in the original course lectures). It's a useful simplification, but in an interview, mention all six.

A few details worth knowing:

- In the **timers** phase, the expired callbacks are **run directly**, one after another. Each phase has its own queue, and the loop works through that queue while it's in the phase.
- The `setTimeout` delay is a **minimum**: the callback runs in the first timers phase **after** the delay has passed, possibly later if the thread was busy.
- The **poll** phase is where most of a server's work happens: incoming requests, database results and file reads all arrive here.

```mermaid
flowchart TD
    T["timers<br/>setTimeout / setInterval"] --> PC["pending callbacks"]
    PC --> IP["idle, prepare<br/>(internal)"]
    IP --> P["poll<br/>I/O callbacks, may wait here"]
    P --> C["check<br/>setImmediate"]
    C --> CL["close callbacks"]
    CL -- "anything left to do?" --> T
    CL -- "nothing pending" --> X(["process exits"])
    subgraph Micro["Runs after EVERY callback in every phase"]
        direction LR
        NT["1. process.nextTick queue"] --> PR["2. Promise microtask queue"]
    end
    X ~~~ Micro
```

<details>
<summary><b>Walkthrough:</b> One full turn of the event loop</summary>

1. **timers.** The loop runs callbacks from `setTimeout` / `setInterval` whose time has passed. The delay is a **minimum**, not an exact time.
2. **pending callbacks.** A few system-level I/O callbacks that were deferred from the previous turn (for example some TCP error reports) run here. You rarely notice this phase.
3. **idle, prepare.** Internal bookkeeping for libuv. No user code runs here.
4. **poll.** The heart of the loop. It runs I/O callbacks (file reads finished, data arrived on a socket). If nothing else is scheduled, the loop **waits here** for new events instead of spinning the CPU.
5. **check.** Runs `setImmediate` callbacks. Because check comes right after poll, `setImmediate` inside an I/O callback always runs before a `setTimeout(..., 0)` set at the same time.
6. **close callbacks.** Cleanup handlers such as `socket.on('close')` run here.
7. **Loop or exit.** If timers, sockets, servers or pending operations remain, the loop goes back to **timers**. If nothing is pending, **the process exits**.
8. **Microtasks (the box at the top).** After **every single callback** in any phase, Node first empties the `process.nextTick` queue, then the Promise queue. That's why `nextTick` and `.then` run before the next timer or I/O callback.

</details>

---

## Microtasks: `process.nextTick` and Promises

There are two more queues, and they're special. They don't belong to any phase. Node.js empties them **after every single callback** (and after the main script finishes), before moving on:

1. the **`process.nextTick` queue**, emptied completely first
2. the **Promise microtask queue** (`.then`, `.catch`, `await` continuations), emptied completely next

So within any phase, the order is:

> **one callback → all nextTicks → all Promise callbacks → the next callback → ...**

This is why a resolved Promise always beats a `setTimeout(fn, 0)`: the Promise callback runs as soon as the current code finishes, without waiting for the event loop to reach the timers phase.

> [!NOTE]
> Before Node.js 11, microtasks ran only **between phases**, not after each callback. That's why some old blog posts show different output for the same code. Since Node.js 11, Node behaves like browsers: microtasks run after every callback.

### `process.nextTick` vs `Promise.then`

Both are "run as soon as possible", but `nextTick` goes first:

```javascript
Promise.resolve().then(() => console.log("promise"));
process.nextTick(() => console.log("nextTick"));
console.log("sync");
```

```
sync
nextTick
promise
```

> [!CAUTION]
> Because the nextTick queue is emptied **completely** before anything else, a `nextTick` callback that keeps scheduling more `nextTick`s will **starve** the event loop: timers and I/O never get a turn. Prefer `setImmediate` or Promises unless you specifically need `nextTick`.

### ES Modules and the top-level order

Everything in this chapter's examples (and in `Code/`) is **CommonJS**. What happens if you run the same three lines as an **ES Module** (`order.mjs`, or a `.js` file with `"type": "module"`)?

```javascript
// order.mjs
Promise.resolve().then(() => console.log("promise"));
process.nextTick(() => console.log("nextTick"));
console.log("sync");
```

The answer depends on your Node.js version, and it changed recently, so it's worth knowing both.

**On Node.js 26.14 and later** (the current LTS line), you get the same order as CommonJS:

```
sync
nextTick
promise
```

**On Node.js 20, 22 and 24** (and Node.js 26 before 26.14), the last two lines **flip**:

```
sync
promise
nextTick
```

Why did it ever flip? An ES Module's top-level code used to be run through **Promises**: Node evaluated every module asynchronously, because a module **might** use top-level `await` (see [Chapter 05](../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md#how-es-modules-are-loaded-no-wrapper-at-all)). So when your top-level code finished, Node was already **in the middle of emptying the Promise queue**, and it kept going: your `.then` callback ran first. The `nextTick` queue was checked only after the Promise queue was empty.

Since **Node.js 26.14** (released November 2026), Node loads and runs most ES Modules **synchronously**, like CommonJS, so the normal rule applies: `nextTick` first, then Promises. The exception is a module graph that uses **top-level `await`**: if your file, or anything it imports, has an `await` at the top level, Node still evaluates it asynchronously, and you'll see the old order (`sync, promise, nextTick`) even on Node.js 26.

> [!NOTE]
> These are real outputs, checked on Node.js 20.19, 22.22, 24.11 and 26.15. If you're on a different version, run `order.mjs` yourself: it takes one second, and it's the honest way to answer any "which runs first?" question.

Whatever the version, the difference only ever affects code **at the top level of an ES Module**. Inside any callback (a timer, an I/O callback, a request handler), the normal rule applies in both systems: `nextTick` first, then Promises.

```javascript
// still order.mjs
setTimeout(() => {
  Promise.resolve().then(() => console.log("promise (in timer)"));
  process.nextTick(() => console.log("nextTick (in timer)"));
}, 10);
```

```
nextTick (in timer)
promise (in timer)
```

> [!TIP]
> The strong interview answer to "nextTick or Promise first?": *"`nextTick` first, after every callback. The one exception is the top level of an ES Module that's evaluated asynchronously: that's every ES Module before Node.js 26.14, and modules using top-level `await` after it. There, Promise callbacks run first, because module evaluation itself runs as part of the Promise queue."*

---

## `setImmediate` vs `setTimeout(0)`

Both mean "run soon", but in different phases: `setTimeout` in **timers**, `setImmediate` in **check** (right after poll).

**Inside an I/O callback**, the order is always the same: `setImmediate` first. The loop is in the poll phase, and **check** comes right after poll, while timers only come around in the next iteration.

**At the top level of a script**, the order is **not guaranteed**. It depends on whether the 1 ms timer has already expired when the loop starts, which depends on how busy your machine is. You'll usually see `setTimeout` first, but don't rely on it.

---

## When does the loop wait, and when does Node.js exit?

When no callback is ready, the loop **waits in the poll phase** for new events, but **only if there's something to wait for**: a server listening for requests, an open socket, an active timer or an unfinished file read.

If **nothing at all** is pending, the loop ends and the **process exits**. That's why:

- a script with only `console.log` finishes immediately
- a script that calls `app.listen(3000)` keeps running until you stop it: the listening server is always "pending"

---

## Predicting output, step by step

Let's put it all together with the course examples. Try to predict each output before reading it.

### Example 1 (`Eventloop2.js`)

```javascript
const fs = require("fs");
const a = 999;

setImmediate(() => console.log("setImmediate"));
Promise.resolve("promise").then(console.log);
fs.readFile("./file.txt", "utf-8", (err, data) => console.log(data));
setTimeout(() => console.log("setTimeout"), 0);
process.nextTick(() => console.log("process.nextTick"));

function printA() {
  console.log("a:" + a);
}
printA();
console.log("last line of program");
```

Output:

```
a:999
last line of program
process.nextTick
promise
setTimeout
setImmediate
<contents of file.txt>
```

Step by step:

1. **Synchronous code first:** `a:999`, then `last line of program`. Meanwhile, the async calls only *registered* their callbacks.
2. **Main script done → microtasks:** nextTick queue (`process.nextTick`), then Promise queue (`promise`).
3. **Event loop, iteration 1 → timers:** the 0 ms (really 1 ms) timer has usually expired by now → `setTimeout`. ("Usually": as the section above explains, `setTimeout(0)` vs `setImmediate` at the top level isn't guaranteed. On a busy machine you may see `setImmediate` first.)
4. **Poll:** the file isn't read yet (reading a file takes several steps on the thread pool), so nothing to do here yet.
5. **Check:** `setImmediate`.
6. **A later iteration → poll:** the file read finishes and its callback prints the file contents.

### Example 2 (`Eventloop3.js`): callbacks inside an I/O callback

```javascript
const fs = require("fs");

setImmediate(() => console.log("1st setImmediate"));
setTimeout(() => console.log("1st timer"), 0);
Promise.resolve("promise").then(console.log);

fs.readFile("./file.txt", "utf-8", (err, data) => {
  setTimeout(() => console.log("2nd timer"), 0);
  process.nextTick(() => console.log("2nd nextTick"));
  setImmediate(() => console.log("2nd setImmediate"));
  console.log(data);
});

process.nextTick(() => console.log("1st nextTick"));
console.log("last line of program");
```

Output:

```
last line of program
1st nextTick
promise
1st timer
1st setImmediate
<contents of file.txt>
2nd nextTick
2nd setImmediate
2nd timer
```

The interesting part is the end. The `readFile` callback runs in the **poll** phase:

1. Inside it, `console.log(data)` is synchronous, so the file contents print first.
2. The callback finishes → **microtasks** run → `2nd nextTick`.
3. The loop moves from poll to **check** → `2nd setImmediate`.
4. Only in the **next iteration** does the loop reach **timers** → `2nd timer`.

That's the rule from earlier: inside an I/O callback, `setImmediate` always beats `setTimeout(0)`.

### Example 3 (`Eventloop4.js`): nested nextTick

```javascript
const fs = require("fs");

setImmediate(() => console.log("setImmediate"));
setTimeout(() => console.log("setTimeout"));
Promise.resolve("Promise").then(console.log);
fs.readFile("./file.txt", "utf-8", (err, data) => console.log(data));

process.nextTick(() => {
  process.nextTick(() => console.log("inner nextTick"));
  console.log("process.nextTick");
});

console.log("last line of program");
```

Output:

```
last line of program
process.nextTick
inner nextTick
Promise
setTimeout
setImmediate
<contents of file.txt>
```

The inner `nextTick` is added to the nextTick queue **while that queue is being emptied**, so it runs immediately after, still **before** the Promise. The whole nextTick queue, including newly added items, is drained before the Promise queue starts.

---

## Common mistakes

- **Saying "Promises are part of the event loop phases."** They're microtasks, run between callbacks, not in a phase.
- **Assuming `setTimeout(fn, 0)` vs `setImmediate` always has the same order.** Only inside I/O callbacks is it guaranteed.
- **Blocking the loop.** While a callback runs a long loop, **no other callback in any phase can run**. [Chapter 10: Thread Pool in libuv](../Chapter%2010%20-%20Thread%20Pool%20in%20libuv/README.md) covers how to avoid it.
- **Recursive `process.nextTick`** that starves I/O.
- **Predicting top-level output without checking the module type and Node.js version.** At the top level of an ES Module that's evaluated asynchronously (any ES Module before Node.js 26.14, or one using top-level `await`), Promise callbacks run **before** `nextTick` callbacks.

---

## Key takeaways

- The **event loop** is libuv's loop that picks the next callback to run, phase by phase.
- Six phases: **timers → pending callbacks → idle/prepare → poll → check → close callbacks**.
- **Microtasks** (`process.nextTick` first, then Promises) run **after every callback**, before the loop moves on.
- Exception: at the **top level of an ES Module** evaluated asynchronously (every ES Module before Node.js 26.14; since then, only module graphs with top-level `await`), Promise callbacks run before `nextTick`, because module evaluation runs as part of the Promise queue.
- `setImmediate` runs in **check**, right after poll; inside I/O callbacks it always beats `setTimeout(0)`.
- The loop **waits in poll** only while something is pending; otherwise the **process exits**.
- Predict output as: **sync → nextTick → Promises → timers → poll (I/O) → check → close**, then repeat.

---

## Interview questions

<details>
<summary><b>Q1.</b> What is the event loop in Node.js?</summary>

The event loop is a loop, provided by **libuv**, that lets Node.js perform non-blocking I/O on a single JavaScript thread. When the call stack is empty, it goes through its phases (timers, pending callbacks, idle/prepare, poll, check, close) and runs the callbacks that are ready in each one. Between callbacks it drains the `process.nextTick` and Promise microtask queues.

</details>

<details>
<summary><b>Q2.</b> List the phases of the event loop.</summary>

1. **Timers**: `setTimeout`/`setInterval` callbacks. 2. **Pending callbacks**: deferred system I/O callbacks. 3. **Idle, prepare**: internal. 4. **Poll**: I/O callbacks; waits for new events. 5. **Check**: `setImmediate` callbacks. 6. **Close callbacks**: e.g. `socket.on('close')`.

</details>

<details>
<summary><b>Q3.</b> What's the difference between <code>process.nextTick()</code> and <code>setImmediate()</code>?</summary>

`process.nextTick` callbacks run **immediately after the current operation**, before the event loop continues (they're microtasks, and run even before Promise callbacks). `setImmediate` callbacks run in the **check phase** of the event loop, after I/O polling. The names are confusingly swapped: `nextTick` is the more "immediate" one.

</details>

<details>
<summary><b>Q4.</b> What is the output, and why?</summary>

```javascript
setTimeout(() => console.log("timeout"), 0);
setImmediate(() => console.log("immediate"));
process.nextTick(() => console.log("tick"));
Promise.resolve().then(() => console.log("promise"));
console.log("sync");
```

`sync, tick, promise`, then `timeout` and `immediate`, whose order at the top level is **not guaranteed** (usually `timeout` first). Sync code runs first; then nextTick, then Promises; then the event loop reaches timers and check.

That's for a **CommonJS** file, and for an **ES Module on Node.js 26.14+**. On older versions (or if the module uses top-level `await`), an ES Module's output starts `sync, promise, tick`: top-level module code runs as part of the Promise queue, so Node finishes the Promise callbacks before it looks at the nextTick queue.

</details>

<details>
<summary><b>Q5.</b> Why does <code>setImmediate</code> always run before <code>setTimeout(0)</code> inside an I/O callback?</summary>

I/O callbacks run in the **poll** phase. The next phase after poll is **check**, where `setImmediate` callbacks run. Timers are only checked at the start of the **next** iteration. So from inside an I/O callback, `setImmediate` always comes first.

</details>

<details>
<summary><b>Q6.</b> What are microtasks and macrotasks?</summary>

**Macrotasks** are callbacks scheduled into event loop phases: timers, I/O callbacks, `setImmediate`. **Microtasks** are Promise callbacks (and, in Node, `process.nextTick`, which has its own higher-priority queue). After every macrotask, all pending microtasks are run before the next macrotask.

</details>

<details>
<summary><b>Q7.</b> When does a Node.js process exit on its own?</summary>

When the event loop has **nothing left to do**: no pending timers, no open sockets or servers, no I/O in progress and no queued callbacks. A running HTTP server keeps the loop alive, which is why server processes don't exit.

</details>

<details>
<summary><b>Q8.</b> What does "blocking the event loop" mean?</summary>

It means running synchronous code long enough that the event loop can't move on: a huge loop, a sync file read, heavy JSON parsing or a slow regular expression. While it runs, no timers fire and no requests are handled, so the whole server freezes. The fix is to keep callbacks short, use async APIs, and move CPU-heavy work to worker threads ([Chapter 10: Thread Pool in libuv](../Chapter%2010%20-%20Thread%20Pool%20in%20libuv/README.md)).

</details>

<details>
<summary><b>Q9.</b> Why can <code>Promise.then</code> run before <code>process.nextTick</code> at the top level of an <code>.mjs</code> file?</summary>

Because that ES Module was evaluated **asynchronously**: Node ran its top-level code through Promises (which is what allows top-level `await`). When that code finishes, Node is already draining the **Promise microtask queue**, so newly queued `.then` callbacks run in that same drain, and the `nextTick` queue is processed only after it. Up to Node.js 24 every ES Module was evaluated this way. Since Node.js 26.14, Node evaluates ES Modules **synchronously** unless the module graph uses top-level `await`, so most `.mjs` files now follow the CommonJS order: `nextTick` first, then Promises. Inside callbacks (timers, I/O) both module types always follow the normal rule.

</details>

---

## What's next

You've seen file reads finish "later" in the poll phase. But **who** actually reads the file while JavaScript keeps going? And why don't 10,000 open network connections need 10,000 threads? [Chapter 10: Thread Pool in libuv](../Chapter%2010%20-%20Thread%20Pool%20in%20libuv/README.md) answers both: the libuv **thread pool** and the OS's **epoll/kqueue**.
