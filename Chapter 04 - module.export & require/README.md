# Chapter 04: module.exports & require

As a project grows, putting everything in one file becomes unmanageable. **Modules** let you split code into separate files and share only what you choose. This chapter covers both module systems you'll meet in Node.js: the original one (**CommonJS**: `require` / `module.exports`), and the modern JavaScript standard (**ES Modules**: `import` / `export`, the same syntax React uses), which is what you should use for new code.

> [!NOTE]
> **In this chapter you'll learn**
> - what a module is and why every file has its own private scope
> - how to export and import with `module.exports` and `require`
> - the `exports` shortcut, and the mistake that breaks it
> - how to import JSON files and whole folders
> - ES Modules: named and default exports, `import * as`, re-exports, JSON imports, and when Node.js treats a file as ESM
> - how ESM behaves differently: hoisted imports, live bindings, top-level `await`, dynamic `import()`, `import.meta.dirname`
> - why imports that work in React fail in Node.js, and how CommonJS and ESM work together
>
> **Before you start:** read [Chapter 03: Let's Write the code](../Chapter%2003%20-%20Let%27s%20Write%20the%20code/README.md). The examples are in [`Code/`](./Code/).

---

## What is a module?

A **module** is simply a JavaScript file that can share code with other files.

Imagine each file is a **room with a closed door**. Variables and functions inside the room are private. If you want other rooms to use something, you put it through the door on purpose. That door is `module.exports`.

```javascript
// sum.js
const secret = "nobody outside this file can see me";

function calculateSum(a, b) {
  return a + b;
}

module.exports = calculateSum; // only this goes out through the "door"
```

```javascript
// app.js
const calculateSum = require("./sum"); // bring it into this file

console.log(calculateSum(10, 20)); // 30
console.log(secret);               // ReferenceError: secret is not defined
```

Two things to notice:

- `require("./sum")` **runs** `sum.js` and returns whatever it put in `module.exports`.
- `secret` stays private. That's the whole point: files can't accidentally overwrite each other's variables. (In browsers, separate `<script>` tags *do* share variables, which causes exactly that problem.)

Here are the same two files as **ES Modules**, the modern syntax you may know from React. The idea is identical; only the keywords change. We'll cover CommonJS first, because a lot of existing code uses it, and then [ES Modules in full](#es-modules-import-and-export).

```javascript
// sum.js (ES Module)
const secret = "nobody outside this file can see me";

export default function calculateSum(a, b) {
  return a + b;
}
```

```javascript
// app.js (ES Module)
import calculateSum from "./sum.js"; // note: the .js extension is required

console.log(calculateSum(10, 20)); // 30
```

How does Node.js keep each file private? It quietly wraps every file inside a function before running it. You'll see that wrapper, and everything `require` does step by step, in [Chapter 05: Diving in to NodeJS github repo](../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md).

---

## Exporting more than one thing

Usually a module shares several things. Export an **object**:

```javascript
// calculate/sum.js
function calculateSum(a, b) {
  return a + b;
}
const PI = 3.14159;

module.exports = { calculateSum, PI };
// same as: module.exports = { calculateSum: calculateSum, PI: PI };
```

Import it with **destructuring** to pick out just what you need:

```javascript
// app.js
const { calculateSum, PI } = require("./calculate/sum");

console.log(calculateSum(2, 3)); // 5
console.log(PI);                 // 3.14159
```

### Adding properties one by one

`module.exports` starts out as an empty object `{}`. You can also add properties to it:

```javascript
module.exports.calculateSum = calculateSum;
module.exports.PI = PI;
```

### The `exports` shortcut, and the trap

Node.js also gives every file a variable called **`exports`**, which points to the **same object** as `module.exports`. So this works too:

```javascript
exports.calculateSum = calculateSum; // ✅ adds a property to the shared object
```

But this does **not** work:

```javascript
exports = { calculateSum }; // ❌ nothing is exported!
```

Why? `require` always returns `module.exports`. Writing `exports = {...}` points the local `exports` variable at a **new** object, while `module.exports` still points at the old, empty one.

```mermaid
flowchart LR
    subgraph OK["exports.x = 1 (works)"]
        E1["exports"] --> O1["{ x: 1 }"]
        M1["module.exports"] --> O1
    end
    subgraph BAD["exports = { x: 1 } (broken)"]
        E2["exports"] --> N2["{ x: 1 }<br/>(new object, ignored)"]
        M2["module.exports"] --> O2["{ }<br/>(this is what require returns)"]
    end
```

<details>
<summary><b>Walkthrough:</b> Why reassigning exports breaks your module</summary>

1. **At the start of every file**, Node.js creates one empty object and points **both** `module.exports` and `exports` at it. Two names, one object.
2. **`exports.x = 1` (left)** adds a property **to that shared object**. Since `module.exports` points at the same object, it sees `x` too, and `require` returns `{ x: 1 }`.
3. **`exports = { x: 1 }` (right)** creates a **brand-new object** and points only the local `exports` variable at it. `module.exports` still points at the original empty object.
4. **`require` always returns `module.exports`**, never `exports`. So the importing file gets `{}` and your new object is thrown away.
5. **Rule of thumb:** to export a single value or a fresh object, always assign to **`module.exports`**. Use `exports.something = ...` only for adding properties.

</details>

> [!TIP]
> To avoid this trap entirely, many teams always write `module.exports = { ... }` at the bottom of the file. It's clear and it always works.

---

## How `require` finds files

```javascript
require("./sum");           // a file next to this one: ./sum.js
require("../utils/sum");    // go up one folder first
require("./calculate");     // a FOLDER: loads ./calculate/index.js
require("./data.json");     // a JSON file: parsed into a JS object
require("fs");              // a built-in (core) Node.js module
require("node:fs");         // same, with the explicit "node:" prefix
require("express");         // a package installed in node_modules
```

- Paths starting with `./`, `../` or `/` are **files on disk**. You can leave out `.js`.
- A bare name (`"express"`) is a **core module** or a package from **`node_modules`**.
- The `node:` prefix makes it obvious that you mean a built-in module. Prefer it in new code.

### Importing a whole folder with `index.js`

If you `require` a folder, Node.js loads its **`index.js`**. This is a neat way to group related modules behind one door:

```javascript
// calculate/index.js
const { calculateSum } = require("./sum");
const { calculateMultiply } = require("./multiply");

module.exports = { calculateSum, calculateMultiply };
```

```javascript
// app.js
const { calculateSum, calculateMultiply } = require("./calculate");
```

### Importing JSON

```javascript
// data.json → { "name": "Akshad Jaiswal", "city": "Pune" }
const data = require("./data.json");
console.log(data.city); // "Pune"
```

Node.js reads and parses the JSON for you. (Like every module, it's cached: see [Chapter 05: Diving in to NodeJS github repo](../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md).)

---

## A module's top-level code runs only once

```javascript
// sum.js
console.log("sum.js is running");
module.exports = (a, b) => a + b;
```

```javascript
// app.js
require("./sum");
require("./sum");
require("./sum");
```

Output:

```
sum.js is running
```

Just **once**. After the first `require`, Node.js **caches** the module and hands back the same `module.exports` object every time. This is why it's safe to `require` the same module from many files, and why things like a database connection set up at the top of a module happen only once. [Chapter 05: Diving in to NodeJS github repo](../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md) explains the cache in detail.

---

## ES Modules: `import` and `export`

**ES Modules (ESM)** are the **official JavaScript module system**, added to the language in 2015 (ES6). It's the `import` / `export` syntax you already know if you've written React. Browsers support it, every modern framework uses it, and Node.js supports it fully. **For new Node.js code, ES Modules are the recommended choice**, and most interviewers now expect you to know them well.

The idea is the same as CommonJS: every file is a room with a closed door. Only the keyword changes. In CommonJS you **assign** to `module.exports`; in ESM you mark things with **`export`**.

A runnable ESM version of this chapter's example is in [`Code/esm/`](./Code/esm/) (run `node app.js` inside it).

### Turning ES Modules on

Node.js has to know which system a file uses before it runs it:

| File | Treated as |
|---|---|
| `.mjs` | always an **ES Module** |
| `.cjs` | always **CommonJS** |
| `.js` | decided by the **nearest `package.json`** up the folder tree: `"type": "module"` → ES Module; `"type": "commonjs"` → CommonJS |

The usual way is one line in `package.json`, and then every `.js` file in the project is an ES Module:

```json
{
  "name": "my-app",
  "type": "module"
}
```

> [!NOTE]
> What if `package.json` has **no `"type"` at all**? Then a `.js` file is CommonJS, **unless** it contains `import`/`export` syntax: since Node.js 22.12, Node notices that, re-runs the file as an ES Module and prints a `MODULE_TYPELESS_PACKAGE_JSON` warning. Don't rely on that guess: always set `"type"` explicitly. (React projects made with Vite already have `"type": "module"`.)

### Named exports

A file can have **many** named exports. Put `export` in front of a declaration:

```javascript
// calculate/sum.js
export function calculateSum(a, b) {
  return a + b;
}
export const PI = 3.14159;
```

Or declare normally and export a **list** at the bottom (this looks like `module.exports = { ... }`, and many teams prefer it because you see the file's whole public "door" in one place):

```javascript
// calculate/sum.js
function calculateSum(a, b) {
  return a + b;
}
const PI = 3.14159;

export { calculateSum, PI };
```

Import named exports with **curly braces**, using the **exact names**:

```javascript
// app.js
import { calculateSum, PI } from "./calculate/sum.js";

console.log(calculateSum(2, 3)); // 5
console.log(PI);                 // 3.14159
```

Need a different name (for example, two modules both export `add`)? Rename with **`as`**, on either side:

```javascript
import { calculateSum as add } from "./calculate/sum.js"; // rename while importing
export { calculateSum as sum };                            // rename while exporting
```

> [!WARNING]
> `import { calculateSum } from ...` looks like object destructuring, but **it isn't**. You can't write defaults (`{ a = 1 }`) or nested patterns there, and `export { a, b }` is **not** an object: `export { a: b }` is a syntax error. They're a special list of names.

### Default export

A file can have **at most one** default export: "the main thing this file provides". It's imported **without braces**, under **any name you like**:

```javascript
// logger.js
export default function log(message) {
  console.log(`[LOG] ${message}`);
}
```

```javascript
// app.js
import log from "./logger.js";      // any name works...
import writeLog from "./logger.js"; // ...this is the same function

log("server started"); // [LOG] server started
```

A file can have a default **and** named exports. Import both in one line, default first:

```javascript
// counter.js
export let count = 0;
export function increment() { count++; }
export default function describe() { return `count is ${count}`; }
```

```javascript
import describe, { count, increment } from "./counter.js";
```

This is exactly the React pattern: `export default function App() {}` for the component, plus named exports for helpers, and `import React, { useState } from "react"`.

> [!TIP]
> Many teams prefer **named exports** for most code: the name is fixed, so search, refactoring and editor auto-imports all work, and a typo is an error instead of a silently wrong name. Use a default export when a file really has one main thing (a React component, an Express `app`).

### Namespace import: everything as one object

`import * as name` collects **all named exports** into one read-only object. It's the closest thing to `const math = require("./math")`:

```javascript
import * as math from "./calculate/sum.js";

console.log(math.calculateSum(2, 3)); // 5
console.log(math.PI);                 // 3.14159
```

### Side-effect import: just run the file

Sometimes you only want a file to **run** (to load settings, register something), and you don't need anything from it:

```javascript
import "./setup.js"; // runs setup.js once, imports nothing
```

### Core modules and packages

The same, just with `import`. Core modules can be imported whole (default) or by name:

```javascript
import fs from "node:fs";                    // the whole module
import { readFile } from "node:fs/promises"; // only what you need
import path from "node:path";
import express from "express";              // a package from node_modules
```

### Folders: barrel files (re-exporting)

In CommonJS, `require("./calculate")` loads `calculate/index.js` automatically. **ES Modules never do that.** You still can group a folder behind one door, using **re-exports**: export something from another file without importing it into this one first.

```javascript
// calculate/index.js  (a "barrel" file)
export { calculateSum } from "./sum.js";
export { calculateMultiply } from "./multiply.js";
// export * from "./sum.js";          // or: re-export ALL named exports of sum.js
// export { default as log } from "./logger.js"; // turn another file's default into a named export
```

```javascript
// app.js
import { calculateSum, calculateMultiply } from "./calculate/index.js"; // write index.js yourself
```

### JSON files

ESM needs an **import attribute** that says "this is JSON". Without it, Node refuses (`ERR_IMPORT_ATTRIBUTE_MISSING`):

```javascript
import data from "./data.json" with { type: "json" };
console.log(data.city); // "Pune"
```

The whole JSON object is the **default export**, so `import { city } from "./data.json"` doesn't work.

### Coming from React? Node.js is stricter than your bundler

In a React app, `import Button from "./Button"`, `import { api } from "./services"` and `import "./App.css"` all work. That's not ES Modules doing it: **the bundler** (Vite, webpack, Next.js) fills in the extension, finds `index.js` and turns CSS and images into modules. Node.js runs ES Modules **exactly as the standard says**, like a browser does:

| In a React project | In Node.js ESM | Error you'll see in Node |
|---|---|---|
| `import x from "./utils"` | `import x from "./utils.js"` | `ERR_MODULE_NOT_FOUND` |
| `import x from "./components"` | `import x from "./components/index.js"` | `ERR_UNSUPPORTED_DIR_IMPORT` |
| `import data from "./data.json"` | `... with { type: "json" }` | `ERR_IMPORT_ATTRIBUTE_MISSING` |
| `import "./App.css"` | not possible | `ERR_UNKNOWN_FILE_EXTENSION` |

---

## How ES Modules behave differently from CommonJS

The syntax is the easy part. These behaviour differences are what interviews ask about.

### 1. Imports are hoisted and resolved before any code runs

`require()` is an ordinary function call: it runs **when that line is reached**. `import` declarations are **not** code that runs line by line. Before running a single line, Node reads every `import` in the file, finds and loads all those modules (and their imports), connects the names, and **only then** runs the code. So all imports behave as if they were at the top:

```javascript
// sum.js
console.log("sum.js is running");
export const s = 1;
```

```javascript
// app.js
console.log("first line of app");
import "./sum.js"; // written second, but loaded first
```

Output:

```
sum.js is running
first line of app
```

Because of this, a static `import` must be at the **top level** of the file: never inside an `if`, a function or a loop. And the module name must be a **plain string**, not a variable. This fixed, known-in-advance structure is what lets tools see exactly what is used, and remove unused exports from a bundle (**tree-shaking**).

### 2. Live bindings, not copies

This is the classic interview question. With `require`, destructuring **copies the value** at that moment. With `import`, you get a **live binding**: a read-only view of the exporting module's own variable.

```javascript
// counter.js (ESM)
export let count = 0;
export function increment() { count++; }
```

```javascript
// app.js (ESM)
import { count, increment } from "./counter.js";

console.log(count); // 0
increment();
console.log(count); // 1  ← sees the change
```

The same thing in CommonJS:

```javascript
// counter.cjs
let count = 0;
module.exports = { count, increment() { count++; } };
```

```javascript
// app.cjs
const { count, increment } = require("./counter.cjs");

console.log(count); // 0
increment();
console.log(count); // 0  ← a copy made when module.exports was built
```

```mermaid
flowchart LR
    subgraph CJS["CommonJS: value copied"]
        C1["counter.cjs<br/>let count (now 1)"] -. "copied once,<br/>when the object was built" .-> C2["module.exports.count = 0"]
        C2 --> C3["app.cjs<br/>count is 0"]
    end
    subgraph ESM["ES Modules: live binding"]
        E1["counter.js<br/>let count (now 1)"] == "same variable,<br/>read-only view" ==> E3["app.js<br/>count is 1"]
    end
```

<details>
<summary><b>Walkthrough:</b> Live bindings vs copied values</summary>

1. **CommonJS, left.** `module.exports = { count, ... }` builds an object and puts the **current value** of `count` (0) into it. From then on, the object's `count` and the module's `let count` are two separate things.
2. **`increment()` in CommonJS** changes the module's private `let count` to 1, but the copy inside `module.exports` stays 0. `app.cjs` destructured that copy, so it prints 0 again.
3. **ES Modules, right.** `export let count` doesn't copy anything. `import { count }` connects the name in `app.js` to the **same variable** inside `counter.js`.
4. **`increment()` in ESM** changes that one variable, so `app.js` reads 1. That's a **live binding**.
5. **Read-only.** The binding works in one direction: `count = 5` in `app.js` throws `TypeError: Assignment to constant variable.` Only the module that owns a variable can change it, which keeps data flow predictable.

</details>

### 3. Top-level `await`

In ESM you can use `await` at the top of a file, outside any `async` function. Modules that import this one wait until it has finished:

```javascript
// config.js
import { readFile } from "node:fs/promises";

const text = await readFile(import.meta.dirname + "/config.json", "utf-8");
export const config = JSON.parse(text);
```

In CommonJS this is a `SyntaxError`; you'd wrap the code in an `async function main() {}` and call it.

### 4. Dynamic `import()`: loading on demand

When you **do** need to load something conditionally, or later, use the function form `import()`. It works in both systems and returns a **Promise** for the module:

```javascript
if (process.env.NODE_ENV === "development") {
  const { default: morgan } = await import("morgan"); // the default export is under .default
  app.use(morgan("dev"));
}
```

This is the same mechanism behind `React.lazy(() => import("./Page"))`.

### 5. No `require`, `module`, `exports`, `__dirname` or `__filename`

Those five come from the CommonJS wrapper ([Chapter 05](../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md) shows it). They don't exist in an ES Module: using them gives `ReferenceError: __dirname is not defined in ES module scope`. ESM has **`import.meta`** instead:

```javascript
import path from "node:path";

console.log(import.meta.filename); // /home/you/app/server.js   (Node 20.11+)
console.log(import.meta.dirname);  // /home/you/app             (Node 20.11+)
console.log(import.meta.url);      // file:///home/you/app/server.js

const dataPath = path.join(import.meta.dirname, "data.json");
```

### 6. Strict mode, and `this` is `undefined`

Every ES Module runs in **strict mode** automatically (no `"use strict"` needed): for example, assigning to an undeclared variable throws instead of creating a global. And top-level `this` is **`undefined`**, not `module.exports`.

### 7. Still runs only once

Just like `require`, a module is **evaluated once** and then cached. Ten `import "./sum.js"` statements across your project print `sum.js is running` once, and every importer shares the same module.

### 8. Circular imports fail loudly

If `a.js` imports `b.js` and `b.js` imports `a.js`, ESM still loads both, but if `b.js` uses `a`'s export before `a.js` has run that line, you get `ReferenceError: Cannot access 'a' before initialization`. CommonJS would silently give `undefined`. The fix is the same: move the shared code into a third module.

---

## Mixing CommonJS and ES Modules

Real projects meet both: your code may be ESM, while some npm packages are still CommonJS (Express is one).

**ESM importing CommonJS: always works.** The CommonJS file's `module.exports` becomes the **default export**. Node also detects most `exports.x = ...` / `module.exports = { x }` patterns, so named imports usually work too:

```javascript
// app.js (ESM)
import express from "express";            // express is CommonJS: module.exports → default
import counter, { count } from "./c.cjs"; // default = whole module.exports, plus detected names
```

**CommonJS requiring ESM: works in Node.js 22.12+ (and 20.19+).** `require()` returns the module's **namespace object**, so a default export is under `.default`:

```javascript
// app.cjs
const logger = require("./logger.mjs");
logger.default("hi");                // the default export
const { calculateSum } = require("./sum.mjs"); // named exports work directly
```

The one exception: an ES Module that uses **top-level `await`** can't be `require`d (`ERR_REQUIRE_ASYNC_MODULE`), because `require` must finish synchronously. Use `await import()` for those, which is also the only option on older Node.js versions.

---

## Cheat sheet: CommonJS → ES Modules

| What you want | CommonJS | ES Modules |
|---|---|---|
| export one main thing | `module.exports = fn` | `export default fn` |
| export several things | `module.exports = { a, b }` | `export { a, b }` |
| export while declaring | `exports.a = ...` | `export const a = ...` |
| import the main thing | `const fn = require("./x")` | `import fn from "./x.js"` |
| import some things | `const { a, b } = require("./x")` | `import { a, b } from "./x.js"` |
| import and rename | `const { a: myA } = require("./x")` | `import { a as myA } from "./x.js"` |
| import everything as an object | `const x = require("./x")` | `import * as x from "./x.js"` |
| just run a file | `require("./setup")` | `import "./setup.js"` |
| core module | `const fs = require("node:fs")` | `import fs from "node:fs"` |
| JSON file | `require("./data.json")` | `import data from "./data.json" with { type: "json" }` |
| folder | `require("./calculate")` | `import ... from "./calculate/index.js"` |
| re-export | `module.exports = { ...require("./a") }` | `export * from "./a.js"` |
| load conditionally / later | `if (x) require("a")` | `if (x) await import("a")` |
| current folder | `__dirname` | `import.meta.dirname` |

---

## CommonJS vs ES Modules

| | CommonJS (`require`) | ES Modules (`import`) |
|---|---|---|
| Syntax | `require()`, `module.exports` | `import`, `export` |
| Standard | Node.js-specific | official JavaScript standard (browsers, React, Deno, Bun...) |
| Loading | **synchronous**, runs when the `require` line is reached | imports found and linked **before** any code runs (can be async) |
| Where imports can go | anywhere, even inside `if` | static `import` only at the top level; `import()` anywhere |
| Imported values | a **copy** of what was in `module.exports` | **live, read-only bindings** |
| File extension | optional (`./sum`) | **required** (`./sum.js`) |
| Folder `index.js` | loaded automatically | never; write `./folder/index.js` |
| JSON | `require("./x.json")` | `import x from "./x.json" with { type: "json" }` |
| `__dirname`, `__filename` | available | not available; `import.meta.dirname` / `import.meta.filename` |
| Top-level `await` | not allowed | allowed |
| Strict mode | only with `"use strict"` | always on |
| Top-level `this` | `module.exports` | `undefined` |
| Tree-shaking by bundlers | hard (structure only known at runtime) | easy (structure known in advance) |

### Which should you use?

**ES Modules for new code.** They're the standard, the same syntax you use in React, and the whole ecosystem is moving there. Still, learn to *read* CommonJS: a huge part of npm and many company codebases use it, and so does the DevTinder project in Season 2, which follows the original lectures. Every `require` you'll see there has an ESM equivalent in the cheat sheet above. The standalone examples in the other Season 1 chapters use `import`.

---

## Common mistakes

- **`exports = {...}`** instead of `module.exports = {...}`: exports nothing.
- **Forgetting `./`**: `require("sum")` or `import ... from "sum"` looks for a package called `sum` in `node_modules`, not your file.
- **Mixing systems in one file**: `import` in a CommonJS file gives `SyntaxError: Cannot use import statement outside a module`; `require` in an ES Module gives `ReferenceError: require is not defined in ES module scope`. Pick one per file, and set `"type"` in `package.json` (or use `.mjs` / `.cjs`).
- **Leaving out the extension or `index.js` in ESM**: `import x from "./sum"` and `import x from "./calculate"` work in React (thanks to the bundler) but fail in Node.js. Write `"./sum.js"` and `"./calculate/index.js"`.
- **Default vs named mix-ups**: `export default { a, b }` exports **one object**, so `import { a } from "./m.js"` fails with `does not provide an export named 'a'`. Use `export { a, b }` if you want named imports. The reverse, `import x from` a file with no default export, fails with `does not provide an export named 'default'`.
- **Trying to change an import**: imported bindings are read-only (`TypeError: Assignment to constant variable.`). Export a function that changes the value instead.
- **Using `__dirname` in ESM**: use `import.meta.dirname`.
- **Circular requires/imports**: if `a.js` needs `b.js` and `b.js` needs `a.js`, one of them sees the other **unfinished** (`undefined` in CommonJS, a `ReferenceError` in ESM). Restructure so shared code lives in a third module.

---

## Key takeaways

- Every file is a **module** with its own private scope.
- **CommonJS**: share with **`module.exports`**, bring in with **`require()`**. `exports` is a shortcut to the same object: add properties to it, never reassign it. `require` handles files, folders (`index.js`), JSON, core modules and packages.
- **ES Modules** (the standard, and what React uses): **named exports** (many, imported with `{ }` by exact name), one **default export** (imported under any name), `import * as`, re-exports with `export ... from`.
- `.mjs` is always ESM, `.cjs` always CommonJS, and `.js` follows `"type"` in the nearest `package.json`.
- In Node.js ESM you must write **file extensions** and **`index.js`**, and JSON needs `with { type: "json" }`.
- ESM imports are **hoisted** and resolved before code runs, are **live read-only bindings**, allow **top-level `await`**, and use **`import.meta.dirname`** instead of `__dirname`. Use `import()` for conditional or lazy loading.
- Both systems **cache** modules: top-level code runs once.

---

## Interview questions

<details>
<summary><b>Q1.</b> What is the difference between <code>module.exports</code> and <code>exports</code>?</summary>

`exports` is a variable that initially points to the same object as `module.exports`. `require()` always returns **`module.exports`**. Adding properties through either works (`exports.a = 1`). But **reassigning** `exports` (`exports = {...}`) only changes the local variable and exports nothing. To export a single function or a new object, assign to `module.exports`.

</details>

<details>
<summary><b>Q2.</b> What are the main differences between CommonJS and ES Modules?</summary>

- **Syntax**: `require` / `module.exports` vs `import` / `export`.
- **Standard**: CommonJS is Node-specific; ESM is the official JavaScript standard, used by browsers and React too.
- **Loading**: `require` loads **synchronously** at the line where it's called; ESM finds and links all imports **before** running any code, so static imports must be at the top level.
- **Values**: `require` gives you what's in `module.exports` (destructuring copies values); ESM gives **live, read-only bindings**.
- **ESM extras**: top-level `await`, strict mode always on, `import.meta`, easy tree-shaking.
- **CommonJS extras**: `__dirname`, `__filename`, automatic extensions and `index.js` resolution, `require` anywhere.

</details>

<details>
<summary><b>Q3.</b> How does Node.js decide whether a <code>.js</code> file is CommonJS or an ES Module?</summary>

It looks at the **nearest `package.json`** up the folder tree. `"type": "module"` → `.js` files are ES Modules; `"type": "commonjs"` → CommonJS. `.mjs` (always ESM) and `.cjs` (always CommonJS) override it. If there's no `"type"`, a `.js` file is CommonJS, but since Node.js 22.12 a file containing `import`/`export` syntax is re-run as ESM with a warning. Best practice is to always set `"type"` explicitly.

</details>

<details>
<summary><b>Q4.</b> What is the difference between a named export and a default export?</summary>

A module can have **many named exports**, imported with braces using their exact names (`import { a, b } from './m.js'`, renamed with `as`). It can have **at most one default export**, imported without braces under any name (`import anything from './m.js'`). A file can have both: `import React, { useState } from 'react'`. Named exports make refactoring, search and auto-imports easier, so many teams prefer them for everything except a file's single main thing, like a React component.

</details>

<details>
<summary><b>Q5.</b> What are live bindings in ES Modules? What does this print?</summary>

```javascript
// counter.js
export let count = 0;
export function increment() { count++; }

// app.js
import { count, increment } from "./counter.js";
increment();
console.log(count);
```

It prints **`1`**. An ESM import is a **live binding**: a read-only view of the exporting module's own variable, so `app.js` sees the update. The CommonJS version (`module.exports = { count, increment }` and `const { count } = require(...)`) prints **`0`**, because `count` was copied into the exports object when it was built. Live bindings are read-only: `count = 5` in `app.js` throws a `TypeError`.

</details>

<details>
<summary><b>Q6.</b> Why does <code>import Button from "./Button"</code> work in a React app but fail in Node.js?</summary>

Because in React the **bundler** (Vite, webpack, Next.js) resolves imports, and it adds the missing extension and finds folder `index.js` files for you. Node.js follows the ES Module standard strictly, like a browser: the specifier must be the full path, `./Button.js` (otherwise `ERR_MODULE_NOT_FOUND`), and folders must name their file, `./components/index.js` (otherwise `ERR_UNSUPPORTED_DIR_IMPORT`). Importing CSS or images is also a bundler feature, not part of ESM.

</details>

<details>
<summary><b>Q7.</b> How do you get <code>__dirname</code> in an ES Module?</summary>

Use `import.meta.dirname` (and `import.meta.filename` for the file), available since Node.js 20.11. `__dirname` doesn't exist in ESM because it's a parameter of the CommonJS wrapper function, which ES Modules don't have. On older versions: `path.dirname(fileURLToPath(import.meta.url))`.

</details>

<details>
<summary><b>Q8.</b> What is dynamic <code>import()</code>, and when do you use it?</summary>

`import("module")` is a function-like expression that loads a module **at runtime** and returns a **Promise** of its namespace object (the default export is under `.default`). Use it to load a module **conditionally** (only in development, only for some users), **lazily** (to speed up startup, or code-splitting like `React.lazy`), with a **computed path**, or to load an ES Module from CommonJS on older Node versions. It works in both CommonJS and ESM.

</details>

<details>
<summary><b>Q9.</b> Can an ES Module use <code>require</code>? Can a CommonJS file load an ES Module?</summary>

- **ESM → CommonJS**: `require` isn't defined in ESM, but you don't need it: `import x from './file.cjs'` works, with `module.exports` as the default export (and most named exports detected automatically). If you really need `require` inside ESM, `createRequire(import.meta.url)` from `node:module` creates one.
- **CommonJS → ESM**: since Node.js 22.12 (and 20.19), `require('./file.mjs')` works and returns the namespace object (default under `.default`), **unless** the module uses top-level `await` (`ERR_REQUIRE_ASYNC_MODULE`). Otherwise, and on older versions, use `await import('./file.mjs')`.

</details>

<details>
<summary><b>Q10.</b> Why must a static <code>import</code> be at the top level, and why does that enable tree-shaking?</summary>

Node (and bundlers) read **all** static imports **before** running any code, to build the full module graph and connect imported names to exported variables. That's only possible if imports are fixed: top level, plain string paths, no conditions. Because the structure is known without running the code, a bundler can see that an export is never imported anywhere and **drop it** from the output (**tree-shaking**). With `require`, which can be called anywhere with any computed value, that's generally impossible to know in advance.

</details>

<details>
<summary><b>Q11.</b> What is top-level <code>await</code>, and why is it only in ES Modules?</summary>

It's using `await` at the top of a module, outside any `async` function: `const config = await loadConfig();`. Modules that import it wait until it finishes. It needs ESM because ES Modules are loaded in phases that can be **asynchronous**, while `require` must return a result **synchronously**. That's also why `require()` refuses ES Modules that use top-level `await`.

</details>

<details>
<summary><b>Q12.</b> If <code>a.js</code> does <code>export default { x, y }</code>, why does <code>import { x } from "./a.js"</code> fail?</summary>

Because `export default { x, y }` exports **one** value, an object, as the default export; it doesn't create named exports `x` and `y`. The `{ }` in an import statement names **exports**, not object properties, so Node reports `does not provide an export named 'x'`. Either use `export { x, y }`, or import the default and destructure it: `import a from './a.js'; const { x } = a;`.

</details>

<details>
<summary><b>Q13.</b> If you import the same module in five files, how many times does it run?</summary>

**Once**, in both systems. With CommonJS, the first `require` runs the file and stores the result in `require.cache`; later calls return the **same** `module.exports` object. With ESM, each module is evaluated once per process and every importer is linked to the same module instance. So all five files share the same instance and its state.

</details>

<details>
<summary><b>Q14.</b> What happens when you <code>require</code> a folder? And when you <code>import</code> one?</summary>

`require("./calculate")` looks for a `package.json` with a `"main"` field in that folder; if there isn't one, it loads **`index.js`**. ESM doesn't do this: `import ... from "./calculate"` throws `ERR_UNSUPPORTED_DIR_IMPORT`, so you write `./calculate/index.js`. In both systems, an `index.js` "barrel" that re-exports the folder's modules (`export { calculateSum } from "./sum.js"`) is a common pattern.

</details>

<details>
<summary><b>Q15.</b> What is a circular dependency, and how do CommonJS and ESM handle it?</summary>

It's when module A needs B and B needs A (directly or through others). In **CommonJS**, one of them receives the other's `module.exports` **before it's finished**, so some values are silently `undefined`. In **ESM**, the bindings exist but aren't initialized yet, so using one too early throws `ReferenceError: Cannot access 'x' before initialization`. Either way, fix it by moving the shared code into a third module, or by only using the import inside a function that runs later.

</details>

---

## What's next

You've used `require` and `import` as black boxes. In [Chapter 05: Diving in to NodeJS github repo](../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md) you'll open them up: the hidden function wrapper that makes CommonJS modules private, the five steps `require` goes through every time, and how ES Modules are loaded without any wrapper.
