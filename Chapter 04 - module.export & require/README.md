# Chapter 04: module.exports & require

As a project grows, putting everything in one file becomes unmanageable. **Modules** let you split code into separate files and share only what you choose. This chapter covers Node.js's original module system (**CommonJS**: `require` / `module.exports`) and the modern standard (**ES Modules**: `import` / `export`).

> [!NOTE]
> **In this chapter you'll learn**
> - what a module is and why every file has its own private scope
> - how to export and import with `module.exports` and `require`
> - the `exports` shortcut, and the mistake that breaks it
> - how to import JSON files and whole folders
> - ES Modules (`import` / `export`), and when Node.js treats a file as one or the other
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

**ES Modules (ESM)** are the official JavaScript module system, standardized in 2015 (ES6). Browsers use them, and modern Node.js supports them fully.

```javascript
// sum.mjs
export function calculateSum(a, b) {   // named export
  return a + b;
}
export const PI = 3.14159;             // another named export

export default function hello() {      // one default export per file
  console.log("hello");
}
```

```javascript
// app.mjs
import hello, { calculateSum, PI } from "./sum.mjs";

hello();
console.log(calculateSum(2, 3), PI);
```

- **Named exports** are imported with `{ curly braces }` and must use the same name (you can rename: `{ calculateSum as add }`).
- A **default export** is imported without braces, under any name you like.
- In ESM you **must** write the file extension (`./sum.mjs`, `./sum.js`).

### How Node.js decides: CommonJS or ES Module?

| File | Treated as |
|---|---|
| `.cjs` | always **CommonJS** |
| `.mjs` | always **ES Module** |
| `.js` | **depends on the nearest `package.json`**: `"type": "module"` → ESM; no `"type"` or `"type": "commonjs"` → CommonJS |

So a `.js` file is **not always** CommonJS. If a `package.json` up the folder tree says `"type": "module"`, `require` and `module.exports` stop working in its `.js` files.

```json
{
  "name": "my-app",
  "type": "module"
}
```

### CommonJS vs ES Modules

| | CommonJS (`require`) | ES Modules (`import`) |
|---|---|---|
| Syntax | `require()`, `module.exports` | `import`, `export` |
| Loading | **synchronous**, runs where `require` is called | imports are resolved **before** any code runs |
| Can be conditional | yes (`if (x) require("a")`) | static `import` must be at the top; use `await import()` for conditional |
| `__dirname`, `__filename` | available | not available; use `import.meta.dirname` (Node 20.11+) |
| Top-level `await` | not allowed | allowed |
| Standard | Node.js-specific | official JavaScript standard (also in browsers) |

Which should you use? **ES Modules for new projects**: they are the standard, and the ecosystem is moving there. CommonJS is far from dead, though: a huge part of npm and many existing codebases use it, and Node.js 22+ can even `require()` many ES Modules. This course uses **CommonJS** (`require`), like the original lectures, so that's what you'll see in Season 2.

---

## Common mistakes

- **`exports = {...}`** instead of `module.exports = {...}`: exports nothing.
- **Forgetting `./`**: `require("sum")` looks for a package called `sum` in `node_modules`, not your file.
- **Mixing systems in one file**: using `import` in a CommonJS file gives `SyntaxError: Cannot use import statement outside a module`. Either add `"type": "module"` to `package.json` or use `.mjs`.
- **Leaving out the extension in ESM**: `import x from "./sum"` fails in ESM; write `"./sum.js"`.
- **Circular requires**: if `a.js` requires `b.js` and `b.js` requires `a.js`, one of them gets a **partially filled** `module.exports`. Restructure so shared code lives in a third module.

---

## Key takeaways

- Every file is a **module** with its own private scope.
- Share code with **`module.exports`**, bring it in with **`require()`**.
- `exports` is a shortcut to the same object: add properties to it, never reassign it.
- `require` handles **files**, **folders** (`index.js`), **JSON**, **core modules** and **packages**.
- Modules are **cached**: top-level code runs once.
- **ES Modules** (`import`/`export`) are the standard. `.mjs`, `.cjs` and `package.json`'s `"type"` decide which system a file uses.

---

## Interview questions

<details>
<summary><b>Q1.</b> What is the difference between <code>module.exports</code> and <code>exports</code>?</summary>

`exports` is a variable that initially points to the same object as `module.exports`. `require()` always returns **`module.exports`**. Adding properties through either works (`exports.a = 1`). But **reassigning** `exports` (`exports = {...}`) only changes the local variable and exports nothing. To export a single function or a new object, assign to `module.exports`.

</details>

<details>
<summary><b>Q2.</b> What is the difference between CommonJS and ES Modules?</summary>

CommonJS uses `require` / `module.exports`, loads **synchronously** at runtime, and is Node-specific. ES Modules use `import` / `export`, are **statically analyzed** before running (which enables tree-shaking), support top-level `await`, and are the official JavaScript standard used by browsers too. In Node.js, `.mjs` is ESM, `.cjs` is CommonJS, and `.js` depends on `"type"` in `package.json`.

</details>

<details>
<summary><b>Q3.</b> How does Node.js decide whether a <code>.js</code> file is CommonJS or an ES Module?</summary>

It looks at the **nearest `package.json`** up the folder tree. If it has `"type": "module"`, `.js` files are ES Modules; otherwise (no `"type"` or `"type": "commonjs"`) they're CommonJS. `.mjs` and `.cjs` override this.

</details>

<details>
<summary><b>Q4.</b> If you <code>require</code> the same module in five files, how many times does it run?</summary>

**Once.** The first `require` runs the file and stores the result in `require.cache`. Every later `require` of the same resolved path returns the **same** `module.exports` object without running the file again. So all five files share the same instance and its state.

</details>

<details>
<summary><b>Q5.</b> What is the difference between a named export and a default export?</summary>

A module can have **many named exports**, imported with braces using their exact names (`import { a, b } from './m.js'`). It can have **one default export**, imported without braces under any name (`import anything from './m.js'`). Named exports make refactoring and auto-imports easier, so many teams prefer them.

</details>

<details>
<summary><b>Q6.</b> What happens when you <code>require</code> a folder?</summary>

Node.js looks for a `package.json` with a `"main"` field in that folder. If there isn't one, it loads **`index.js`**. That's why an `index.js` that re-exports the folder's modules is a common pattern.

</details>

<details>
<summary><b>Q7.</b> What is a circular dependency, and why is it a problem?</summary>

It's when module A requires B and B requires A (directly or through others). Because CommonJS runs modules as they are required, one of them receives the other's `module.exports` **before it's finished**, so some exports are `undefined`. Fix it by moving the shared code into a third module, or by requiring lazily inside a function.

</details>

---

## What's next

You've used `require` as a black box. In [Chapter 05: Diving in to NodeJS github repo](../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md) you'll open it up: the hidden function wrapper that makes modules private, and the five steps `require` goes through every time.
