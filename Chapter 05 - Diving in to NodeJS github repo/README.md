# Chapter 05: Diving into the Node.js GitHub Repo

In [Chapter 04: module.export & require](../Chapter%2004%20-%20module.export%20%26%20require/README.md) you used `require` and saw that every file keeps its variables private. In this chapter you'll find out **how**: Node.js secretly wraps your code in a function. Then you'll follow `require` through its five steps, and take a short tour of where all this lives in Node.js's own source code.

> [!NOTE]
> **In this chapter you'll learn**
> - what an IIFE is, and how functions create private scope
> - the hidden **module wrapper** function Node.js puts around every file
> - where `require`, `module`, `exports`, `__filename` and `__dirname` come from
> - the five steps of `require`: resolve, load, wrap, evaluate, cache
> - how Node.js's source code is organised (JavaScript in `lib/`, C++ in `src/`)
>
> **Before you start:** read [Chapter 04: module.export & require](../Chapter%2004%20-%20module.export%20%26%20require/README.md).

---

## Functions create private scope

In JavaScript, variables declared inside a function can't be seen outside it. This is called **function scope**.

```javascript
function makeCounter() {
  let count = 0;              // private to this function
  return () => ++count;
}

const next = makeCounter();
console.log(next()); // 1
console.log(next()); // 2
console.log(count);  // ReferenceError: count is not defined
```

### IIFE: run a function immediately

An **IIFE** (**I**mmediately **I**nvoked **F**unction **E**xpression) is a function that runs as soon as it's defined. Before modules existed, developers used IIFEs to keep variables out of the global scope.

```javascript
(function () {
  const secret = "only visible in here";
  console.log("IIFE ran:", secret);
})();

console.log(typeof secret); // "undefined": it didn't leak out
```

The pattern is: wrap a function in `( )` to make it an **expression**, then call it straight away with `()`. IIFEs can take arguments too:

```javascript
(function (name) {
  console.log(`Hello ${name}`);
})("Node.js"); // Hello Node.js
```

---

## The module wrapper: how Node.js makes files private

Here's the trick. Before running any CommonJS file, Node.js wraps your entire code in a function that looks like this:

```javascript
(function (exports, require, module, __filename, __dirname) {
  // ...your whole file goes here...
});
```

Then it **calls** that function. Because your code is now inside a function, every `const`, `let`, `var` and function you declare is **local** to it. That's exactly the "room with a closed door" from [Chapter 04: module.export & require](../Chapter%2004%20-%20module.export%20%26%20require/README.md).

This also answers a question that confuses many beginners: **where do `require`, `module`, `exports`, `__filename` and `__dirname` come from?** They look like globals, but they're not. They are the **five parameters** of the wrapper function, passed in by Node.js:

| Parameter | What it is |
|---|---|
| `exports` | shortcut that points to `module.exports` |
| `require` | the function you use to import other modules |
| `module` | an object describing the current module (its `id`, `filename`, `exports`, `loaded`...) |
| `__filename` | absolute path of the current file, e.g. `/home/you/app/sum.js` |
| `__dirname` | absolute path of the folder it's in, e.g. `/home/you/app` |

You can prove it. This prints the parameters the wrapper received:

```javascript
// proof.js
console.log(arguments.length); // 5  (exports, require, module, __filename, __dirname)
console.log(__filename);       // full path of proof.js
console.log(this === module.exports); // true: the wrapper is called with this = module.exports
```

> [!TIP]
> `__dirname` is very useful for building paths that work no matter where you start the program from:
> `path.join(__dirname, "data.json")`. In ES Modules these variables don't exist; use `import.meta.dirname` and `import.meta.filename` (Node.js 20.11+).

---

## The five steps of `require`

Every time you call `require("./something")`, Node.js goes through these steps:

```mermaid
flowchart TD
    A["require('./myModule')"] --> R["1. Resolve<br/>core module? file path? node_modules?<br/>→ /full/path/myModule.js"]
    R --> B{"Is that path already<br/>in require.cache?"}
    B -- "yes" --> Z["Return the cached<br/>module.exports"]
    B -- "no" --> D["2. Load<br/>read the file from disk"]
    D --> E["3. Wrap<br/>function (exports, require, module,<br/>__filename, __dirname)"]
    E --> F["4. Evaluate<br/>V8 runs the code,<br/>module.exports gets filled"]
    F --> G["5. Cache<br/>store in require.cache"]
    G --> Z
```

<details>
<summary><b>Walkthrough:</b> What require() does, step by step</summary>

1. **Start: `require('./myModule')`.** Your code asks for a module. `require` is an ordinary function that Node.js passes into every CommonJS file.
2. **1. Resolve.** Node.js turns what you wrote into one **absolute file path**. Core modules (`fs`, `node:http`) are recognised first. Paths starting with `./`, `../` or `/` are looked up on disk (trying `.js`, `.json`, `.node`, then a folder's `index.js`). Bare names like `express` are searched in `node_modules` folders, walking up the directory tree.
3. **Cache check.** The cache is keyed by that resolved path. If the module was loaded before, Node returns the **same `module.exports` object** right away, without reading or running the file again.
4. **2. Load.** For a new module, the file's text is read from disk.
5. **3. Wrap.** Node puts the code inside a function: `(exports, require, module, __filename, __dirname) => { ...your code... }`. That's why variables in a module are **private**, and where those five "global-looking" variables come from.
6. **4. Evaluate.** V8 runs the wrapper function. Whatever your code assigns to `module.exports` becomes the module's public value.
7. **5. Cache.** The module object is stored in `require.cache`, and `module.exports` is returned. Every later `require` of the same file takes the shortcut in step 3, so **a module's top-level code runs only once**.

</details>

### 1. Resolve: find the exact file

Node.js turns your string into one absolute path:

1. **Core module?** `fs`, `path`, `node:http`... are built into Node.js and returned directly.
2. **Starts with `./`, `../` or `/`?** It's a **file path**. Node tries the exact name, then adds `.js`, `.json`, `.node`; if it's a folder, it uses the folder's `package.json` `"main"` field or `index.js`.
3. **Otherwise** (a bare name like `express`), Node looks in `./node_modules`, then `../node_modules`, and so on up to the root of the disk.

If nothing matches: `Error: Cannot find module './something'`.

You can ask Node.js what a name resolves to, without loading it:

```javascript
console.log(require.resolve("./sum"));   // /home/you/app/sum.js
console.log(require.resolve("express")); // /home/you/app/node_modules/express/index.js
```

### 2. Load: read the file

Node.js reads the file's contents. What happens next depends on the type: `.js` files continue to the next steps, `.json` files are parsed with `JSON.parse`, and `.node` files are compiled C++ add-ons.

### 3. Wrap: put it inside the function

The code is wrapped in the `(exports, require, module, __filename, __dirname)` function you saw above.

### 4. Evaluate: run it

Node.js hands the wrapped code to **V8**, which runs it ([Chapter 08: Deep dive into v8 JS Engine](../Chapter%2008%20-%20%20Deep%20dive%20into%20v8%20JS%20Engine/README.md) covers how V8 executes code). While your file runs, it fills `module.exports`.

### 5. Cache: remember it

The finished module is stored in **`require.cache`**, keyed by its absolute path. The next `require` of the same path returns the **same `module.exports` object** straight from the cache.

```javascript
// counter.js
let count = 0;
module.exports = { increment: () => ++count };
```

```javascript
// app.js
const a = require("./counter");
const b = require("./counter");

a.increment();
console.log(b.increment()); // 2: a and b are the SAME object
console.log(a === b);       // true
```

Caching is why:

- a module's top-level code (like a `console.log` or a database connection) runs **only once**
- modules can share state, such as a single configured database client
- requiring the same module from many files costs almost nothing after the first time

---

## A tour of Node.js's source code

Node.js is open source: [github.com/nodejs/node](https://github.com/nodejs/node). You don't need to read it to use Node.js, but knowing the layout helps you understand where things come from.

| Folder | What's inside |
|---|---|
| `lib/` | the **JavaScript** side of Node.js: `fs.js`, `http.js`, `events.js`... The module loader lives in `lib/internal/modules/cjs/loader.js` |
| `src/` | the **C++** side: the glue between JavaScript and the system, like `node_file.cc` for the file system |
| `deps/` | the big dependencies Node.js is built on, including **`v8`** (the JavaScript engine) and **`uv`** (libuv, async I/O) |
| `test/`, `doc/` | tests and the official documentation |

A few things you can find in `lib/internal/modules/cjs/loader.js`:

- `Module._load`: the function behind `require`. It resolves the path, checks `Module._cache` (which is `require.cache`), and loads the module if needed.
- `Module._resolveFilename`: the resolution step.
- `wrapSafe`: wraps your code and compiles it into the wrapper function.

When you call `fs.readFile` in JavaScript, the call travels from `lib/fs.js` into C++ code in `src/`, which hands the actual work to **libuv** in `deps/uv`. That's the topic of [Chapter 06: libuv & async IO](../Chapter%2006%20-%20libuv%20%26%20async%20IO/README.md).

---

## Common mistakes

- **Thinking `require`, `__dirname` etc. are globals.** They're wrapper parameters. That's why they don't exist in ES Modules or in the REPL in the same way.
- **Expecting a module to run again** on a second `require`. It won't; it's cached. If you need fresh state each time, export a function that creates it.
- **Mutating cached exports by accident.** Since every file gets the same object, changing `require("./config").port = 1` in one file changes it everywhere.

---

## Key takeaways

- Functions create **private scope**. An **IIFE** runs a function immediately to use that scope.
- Node.js wraps every CommonJS file in `function (exports, require, module, __filename, __dirname) { }`. That's why modules are private.
- `require`, `module`, `exports`, `__filename` and `__dirname` are **parameters**, not globals.
- `require` does five steps: **resolve → load → wrap → evaluate → cache**.
- The **cache** means a module runs once and every importer shares the same `module.exports`.
- Node's source: JavaScript in `lib/`, C++ in `src/`, V8 and libuv in `deps/`.

---

## Interview questions

<details>
<summary><b>Q1.</b> What is the module wrapper function in Node.js?</summary>

Before running a CommonJS module, Node.js wraps its code in `(function (exports, require, module, __filename, __dirname) { ... })` and calls it. This gives each file its own **private scope** (nothing leaks into the global scope) and provides the five module-specific variables as **function parameters**.

</details>

<details>
<summary><b>Q2.</b> What are <code>__dirname</code> and <code>__filename</code>?</summary>

`__filename` is the **absolute path of the current file**; `__dirname` is the **absolute path of the folder** containing it. They're parameters of the module wrapper, so they exist in CommonJS but not in ES Modules, where you use `import.meta.filename` and `import.meta.dirname` instead.

</details>

<details>
<summary><b>Q3.</b> What happens when you call <code>require()</code>?</summary>

Five steps: (1) **resolve** the name to an absolute path (core module, file path, or `node_modules`); (2) if it's already in `require.cache`, return the cached exports; otherwise (3) **load** the file, (4) **wrap** it in the module function, (5) **evaluate** it with V8 so it fills `module.exports`, then **cache** it and return `module.exports`.

</details>

<details>
<summary><b>Q4.</b> What is an IIFE and why was it used?</summary>

An **Immediately Invoked Function Expression**, like `(function () { ... })()`, is a function that runs as soon as it's defined. Before module systems, it was the standard way to create a private scope so variables wouldn't pollute the global namespace. Node's module wrapper uses the same idea.

</details>

<details>
<summary><b>Q5.</b> How can you force Node.js to load a module again, ignoring the cache?</summary>

Delete its entry from the cache: `delete require.cache[require.resolve("./config")]`, then `require` it again. It's rarely a good idea in application code (other files keep the old copy), but it's used in tests and hot-reload tools.

</details>

<details>
<summary><b>Q6.</b> What is the value of <code>this</code> at the top level of a CommonJS module?</summary>

It's `module.exports`, initially an empty object `{}`, because the wrapper function is called with `this` set to `module.exports`. In an ES Module, top-level `this` is `undefined`.

</details>

---

## What's next

You've seen that `fs.readFile` ends up in **libuv**. In [Chapter 06: libuv & async IO](../Chapter%2006%20-%20libuv%20%26%20async%20IO/README.md) you'll meet libuv properly: what it does, why Node.js needs it, and the difference between synchronous and asynchronous code.
