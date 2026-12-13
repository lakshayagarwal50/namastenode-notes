// tour.js: one small program that visits every part of Node.js.
// Run it with: node tour.js
// (This file is CommonJS. The chapter explains the one difference in ES Modules.)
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
