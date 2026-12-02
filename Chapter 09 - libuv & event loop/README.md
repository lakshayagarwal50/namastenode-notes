# Understanding libuv and event loop

## The event loop in LIBUV operates in four major phases:

> [!WARNING]
> **Correction: Node's event loop has six phases, not four**
>
> The four phases below are the ones you interact with most, but the full loop is:
>
> 1. **timers**: `setTimeout` / `setInterval` callbacks whose time has come
> 2. **pending callbacks**: some system-level I/O callbacks deferred from the previous loop (for example certain TCP errors)
> 3. **idle, prepare**: internal use only
> 4. **poll**: get new I/O events and run their callbacks; may **wait** here
> 5. **check**: `setImmediate` callbacks
> 6. **close callbacks**: for example `socket.on('close')`
>
> Also, in the timers phase the callbacks are **run directly**, not "added to the callback queue". Each phase has its own queue and the loop drains it while in that phase.

![Event loop phases](./images/Event%20loop%20Phases.png)

1  **Timers Phase:** In this phase, all callbacks that were set using  `setTimeout` or `setInterval` are executed. These timers are checked, and if their time has expired, their corresponding callbacks are added to the callback queue for execution.

2  **Poll Phase:** After timers, the event loop enters the Poll phase, which is crucial because it handles I/O callbacks. For instance, when you perform a file read operation using `fs.readFile` , the callback associated with this I/O operation will be executed in this phase. The Poll phase is responsible for handling all I/Orelated tasks, making it one of the most important phases in the event loop.

3  **Check Phase:** Next is the Check phase, where callbacks scheduled by the `setImmediate` function are executed. This utility API allows you to execute callbacks immediately after the Poll phase, giving you more control over the order of operations.

4  **Close Callbacks Phase:** Finally, in the Close Callbacks phase, any callbacks associated with closing operations, such as socket closures, are handled. This phase is typically used for cleanup tasks, ensuring that resources are properly released.


### Event Loop Cycle with `process.nextTick()` and Promises

> [!IMPORTANT]
> **The missing piece: microtasks run between every callback**
>
> `process.nextTick` callbacks and Promise callbacks (`.then`, `await`) are **not** part of any phase. They live in two special queues that are drained **after every single callback** (Node 11+), before the loop moves on:
>
> 1. first the whole **`process.nextTick` queue**
> 2. then the whole **Promise (microtask) queue**
>
> So inside one event loop phase the order is: one callback → all nextTicks → all Promises → the next callback → ...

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

Try it:

```javascript
const fs = require("fs");

setTimeout(() => console.log("timeout"), 0);
setImmediate(() => console.log("immediate"));
Promise.resolve().then(() => console.log("promise"));
process.nextTick(() => console.log("nextTick"));
fs.readFile(__filename, () => {
  setTimeout(() => console.log("timeout inside I/O"), 0);
  setImmediate(() => console.log("immediate inside I/O"));
});
console.log("sync");
```

Output:

```
sync
nextTick
promise
timeout          <- these two can swap at the top level,
immediate        <- it depends on how fast the loop starts
immediate inside I/O   <- always first: check comes right after poll
timeout inside I/O
```

### One More Important Note
*When there is nothing ready to run but something is still pending (an open server, a timer, an unfinished file read), the loop waits in the `poll phase` for incoming events.*

> [!WARNING]
> **Correction: an empty event loop does not wait, the process exits**
>
> Node only waits in the poll phase while there is still **something to wait for**: a listening server, an active timer, an open socket, an in-flight file read. When nothing is pending at all, the loop ends and the **process exits**. That is why a script with only `console.log` finishes immediately, but a script with `app.listen()` keeps running.
