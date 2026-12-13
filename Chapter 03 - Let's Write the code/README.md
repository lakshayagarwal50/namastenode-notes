# Chapter 03: Let's Write the Code

Time to get hands-on. In this chapter you'll install Node.js, play with it interactively, and run your first JavaScript file outside the browser.

> [!NOTE]
> **In this chapter you'll learn**
> - how to install Node.js (and which version to pick)
> - how to check that Node.js and npm are installed
> - what the REPL is and how to use it
> - how to write and run a `.js` file from the terminal and from VS Code
> - a few things that are different from running JavaScript in the browser
>
> **Before you start:** read [Chapter 01: Introduction to NodeJs](../Chapter%2001-%20Introduction%20to%20NodeJs/README.md) and [Chapter 02: JS on the Server](../Chapter%2002%20JS%20on%20the%20Server/README.md). The example file for this chapter is in [`Code/app.js`](./Code/app.js).

---

## Step 1: Install Node.js

### Pick a version: LTS vs Current

On [nodejs.org](https://nodejs.org/) you'll see two kinds of release:

- **LTS (Long-Term Support):** stable, gets bug and security fixes for years (about 30 months of LTS support). **Choose this.**
- **Current:** the newest features, but changes often. Good for experimenting, not for real projects.

Installing Node.js also installs **npm**, the package manager you'll use from Season 2.

### Option A: the official installer (simplest)

1. Go to [nodejs.org](https://nodejs.org/) and download the **LTS** installer for your operating system.
2. Run it and accept the defaults. On Windows, keep **"Add to PATH"** checked. **PATH** is the list of folders your terminal searches for commands; without it, typing `node` gives "command not found".
3. **Close and reopen** your terminal so it picks up the new PATH.

### Option B: a version manager (recommended once you're comfortable)

Real projects often need different Node.js versions. A **version manager** lets you install several and switch between them:

- macOS / Linux: [nvm](https://github.com/nvm-sh/nvm)
- Windows: [nvm-windows](https://github.com/coreybutler/nvm-windows) or [fnm](https://github.com/Schniz/fnm)

```bash
nvm install --lts     # install the latest LTS
nvm use --lts         # switch to it
```

---

## Step 2: Check the installation

Open a terminal (**Command Prompt** or **PowerShell** on Windows, **Terminal** on macOS/Linux) and run:

```bash
node -v
npm -v
```

You should see version numbers, such as `v24.11.0` and `11.6.2`. If you get "command not found", reopen the terminal; if it still fails, the PATH step didn't work, so reinstall and check the PATH option.

---

## Step 3: Try the REPL

Type `node` with nothing after it and press Enter:

```bash
node
```

You're now in the **REPL**: **R**ead, **E**valuate, **P**rint, **L**oop. It reads what you type, runs it, prints the result, and waits for the next line. It's like the browser's console, but in your terminal.

```
> 2 + 3
5
> const name = "Akshay"
undefined
> `Namaste ${name}`
'Namaste Akshay'
> typeof window
'undefined'
> typeof global
'object'
```

Notice the last two lines: there's **no `window`** in Node.js (no browser), but there is a **`global`** object. The standard name that works everywhere is **`globalThis`**.

Useful REPL commands:

| Command | What it does |
|---|---|
| `.help` | list all REPL commands |
| `.editor` | write several lines, then press `Ctrl + D` to run them |
| `_` | the result of the last expression |
| `Ctrl + C` twice, or `.exit` | leave the REPL |

> [!TIP]
> The REPL is great for quickly testing a small idea, like "what does `[1,2,3].at(-1)` return?". For anything longer than a few lines, use a file.

---

## Step 4: Write and run a file

### In VS Code

1. Install [Visual Studio Code](https://code.visualstudio.com/).
2. Create a folder for this course and open it in VS Code (**File → Open Folder**).
3. Create a file called `app.js` with this code:

```javascript
// app.js
const name = "Namaste Node.js";
console.log(`Hello from ${name}!`);

const a = 10;
const b = 20;
console.log("Sum is", a + b);
```

4. Open the built-in terminal: **View → Terminal**, or ``Ctrl + ` `` (the backtick key, left of `1`).
5. Run the file:

```bash
node app.js
```

Output:

```
Hello from Namaste Node.js!
Sum is 30
```

`node app.js` means: *"Node.js, run the JavaScript in the file `app.js`."* The `.js` extension is optional (`node app` also works), but writing it is clearer.

> [!IMPORTANT]
> Run the command **from the folder that contains the file**. If you get `Error: Cannot find module '.../app.js'`, your terminal is in a different folder. Use `cd` to move into the right one (`cd path/to/folder`), or `ls` / `dir` to see what's there.

### From the terminal only

You can also create the file from the terminal. The command depends on your shell:

```bash
# macOS / Linux
echo 'console.log("Hello, World!")' > app.js

# Windows Command Prompt (cmd)
echo console.log("Hello, World!") > app.js

# Windows PowerShell
Set-Content app.js 'console.log("Hello, World!")'
```

Then run it with `node app.js`.

> [!CAUTION]
> In **Windows PowerShell 5**, `echo ... > app.js` saves the file in **UTF-16** encoding, and Node.js fails with `SyntaxError: Invalid or unexpected token`. Use `Set-Content` as shown above.

---

## Step 5: Rerun automatically while you code

Running `node app.js` after every change gets tiring. Node.js (version 18.11 and newer) can **watch** the file and rerun it whenever you save:

```bash
node --watch app.js
```

In Season 2 you'll also meet **nodemon**, a popular tool that does the same for whole projects ([Chapter S2 03: Creating our Express server](../Chapter%20S2%2003%20Creating%20our%20Express%20server/README.md)).

---

## A few differences from browser JavaScript

| In the browser | In Node.js |
|---|---|
| `window`, `document`, `alert()` exist | they **don't exist**; using them throws `ReferenceError` |
| global object is `window` | global object is `global` (`globalThis` works in both) |
| `this` at the top of a script is `window` | in a CommonJS file, `this` at the top is `module.exports` (an empty object `{}`); in an ES Module it's `undefined`. You'll see why in [Chapter 05: Diving in to NodeJS github repo](../Chapter%2005%20-%20Diving%20in%20to%20NodeJS%20github%20repo/README.md) |
| one page = many `<script>` tags sharing globals | each file is a separate **module** with its own scope, using `require`/`module.exports` or `import`/`export` ([Chapter 04: module.export & require](../Chapter%2004%20-%20module.export%20%26%20require/README.md)) |

Things that **work in both**: `console.log`, `setTimeout`, `setInterval`, `fetch` (Node.js 18+), `JSON`, `Promise`, and the rest of the language itself.

---

## Common mistakes

- **Running `node` with the wrong folder open.** Check where you are with `pwd` (macOS/Linux) or `cd` (Windows).
- **Typing JavaScript into the normal terminal** instead of the REPL or a file. `console.log("hi")` at a `$` prompt is a shell error, not a Node.js error.
- **Using browser APIs** like `document.getElementById` in Node.js. There's no web page on a server.
- **Forgetting to save the file** before running it. VS Code shows a dot on unsaved tabs.

---

## Key takeaways

- Install the **LTS** version of Node.js. npm comes with it.
- Check with `node -v` and `npm -v`.
- `node` alone opens the **REPL** for quick experiments.
- `node file.js` runs a file; `node --watch file.js` reruns it on every save.
- There is no `window` or `document` in Node.js. The global object is `global` (or `globalThis`).

---

## Interview questions

<details>
<summary><b>Q1.</b> What is the REPL in Node.js?</summary>

**REPL** stands for **Read–Evaluate–Print–Loop**. It's an interactive shell you start by typing `node`. It reads an expression, evaluates it, prints the result, and loops. It's used for quick experiments and debugging, and supports commands like `.help`, `.editor` and `_` (the last result).

</details>

<details>
<summary><b>Q2.</b> How do you run a JavaScript file with Node.js?</summary>

Open a terminal in the file's folder and run `node fileName.js`. Use `node --watch fileName.js` (Node 18.11+) to rerun it automatically on every save.

</details>

<details>
<summary><b>Q3.</b> What's the global object in Node.js?</summary>

It's `global`. It holds things available everywhere, like `setTimeout`, `console` and `process`. In the browser the global object is `window`. `globalThis` is the standard name that works in both environments.

</details>

<details>
<summary><b>Q4.</b> What is the difference between LTS and Current releases?</summary>

**Current** releases have the newest features and change often. After about six months, a release is promoted to **LTS (Long-Term Support)** and gets bug and security fixes for about 30 more months. Up to Node.js 26 only the even-numbered releases became LTS; from Node.js 27 (2027) there's one major release a year and every one of them becomes LTS. Production apps should run on an active LTS version.

</details>

<details>
<summary><b>Q5.</b> Why would you use a version manager like nvm?</summary>

Different projects may need different Node.js versions. A version manager lets you install several versions side by side and switch per project (`nvm use 22`). It also avoids permission problems that global installs sometimes cause.

</details>

<details>
<summary><b>Q6.</b> What is <code>process</code> in Node.js?</summary>

`process` is a global object with information about, and control over, the running Node.js process. Common uses: `process.env` (environment variables, see [Chapter S2 06: Database, Schema, Models & Mongoose](../Chapter%20S2%2006%20Database%2C%20Schema%2C%20Models%20%26%20Mongoose/README.md)), `process.argv` (command-line arguments), `process.exit()` and `process.cwd()` (current folder).

</details>

---

## What's next

So far your code lives in a single file. Real projects are split across many files. In [Chapter 04: module.export & require](../Chapter%2004%20-%20module.export%20%26%20require/README.md) you'll learn how files share code with `import` / `export` (the modern standard, also used in React), and how to read the older `require` / `module.exports` style.
