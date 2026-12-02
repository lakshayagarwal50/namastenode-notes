# **Namaste Node.js - Episode 1 Summary**  

## **Chapter 01: Introduction to Node.js**  

### **1. What is Node.js?**  
- **Node.js** is a JavaScript runtime environment built on Chrome's **V8 engine**.  
- It allows JavaScript to run outside the browser, making it a powerful tool for various applications beyond web development.  

### **2. Key Features of Node.js**  

#### **a) Runtime Environment**  
- Node.js provides a **runtime environment** to execute JavaScript code outside the browser.  
- It is powered by the **V8 engine**, the same engine used in Google Chrome.  

#### **b) Event-Driven Architecture**  
- Node.js follows an **event-driven architecture**, efficiently handling asynchronous operations.  
- This design allows it to manage multiple tasks without waiting for one to complete before starting another.  

#### **c) Asynchronous I/O (Non-blocking I/O)**  
- Node.js performs **asynchronous I/O operations**, meaning tasks like reading/writing files or making network requests do not block the execution of other operations.  
- This is different from traditional synchronous programming, where tasks are executed sequentially.  

### **3. Development History of Node.js**  

#### **a) Creation and Early Development**  
- **Ryan Dahl** developed Node.js in **2009**.  
- Initially, he experimented with **SpiderMonkey**, Mozilla’s JavaScript engine, but later adopted Google’s **V8 engine** for its performance.  
- The project was originally named **web.js** but was later renamed **Node.js** to reflect its broader potential.  

#### **b) Support from Joyent**  
- **Joyent**, a technology company, saw potential in Node.js and supported its development.  

### **4. Comparison with Traditional Servers**  
- Before Node.js, most web servers used the **Apache HTTP Server**, which followed a **blocking I/O** model, limiting the number of concurrent connections.  
- Node.js introduced a **non-blocking I/O** model, allowing it to handle multiple requests efficiently with fewer system resources.  

> [!NOTE]
> **Clarification: Apache was not "blocking" in the simple sense**
>
> Apache itself is not slow or broken. Its classic models (`prefork` and `worker`) give each connection its own **process or thread**. While that thread waits for a disk or a network reply it sits idle, but it still holds memory (often several MB per thread). With thousands of slow or idle connections you run out of threads long before you run out of CPU. This is the famous **C10K problem**.
>
> Node.js avoids this with **one thread plus an event loop**. Waiting connections cost only a small entry in the operating system's event notifier (`epoll` on Linux, `kqueue` on macOS), not a whole thread. Modern Apache (`event` MPM) and Nginx use a similar event-driven idea.


### **5. The Evolution of NPM (Node Package Manager)**  
- **NPM** is a package manager for Node.js, allowing developers to install and manage libraries easily.  
- Developed by **Joyent** in **2010**, it was initially available for **macOS and Linux**.  
- In **2011**, Microsoft collaborated to bring NPM to **Windows**.  

> [!WARNING]
> **Correction: who created npm, and what Microsoft did**
>
> - **npm was created by Isaac Z. Schlueter** (first release January 2010) as an independent open-source project, not developed by Joyent. Isaac later joined Joyent, and in 2014 he founded **npm, Inc.**, which GitHub (Microsoft) acquired in 2020.
> - The **2011 Microsoft collaboration** (with Joyent) was about porting **Node.js itself** to Windows, using libuv as the cross-platform layer that replaced the Unix-only `libev`. npm followed once Node ran on Windows.


### **6. Leadership and Community Transitions**  

#### **a) Leadership Changes**  
- In **2012**, **Ryan Dahl** stepped down, and **Isaac Z. Schlueter**, the creator of NPM, took over Node.js development.  

#### **b) The io.js Fork and Reunification**  
- In **2014**, due to internal disagreements, **Fedor Indutny** forked Node.js and created **io.js**.  
- In **2015**, the Node.js and io.js communities resolved their conflicts, merging back into a single project.  

> [!NOTE]
> **More precise history of the io.js fork**
>
> io.js was started in **December 2014** by a group of core contributors (Fedor Indutny created the fork, joined by others such as Isaac Schlueter, Ben Noordhuis and Bert Belder). They were unhappy with Joyent's slow release pace and corporate control. The projects merged under the new, neutral **Node.js Foundation**, and the first unified release was **Node.js 4.0 (September 2015)**. That is why Node's version numbers jump from 0.12 straight to 4.


#### **c) Formation of the OpenJS Foundation**  
- By **2019**, the **JS Foundation** and **Node.js Foundation** merged, forming the **OpenJS Foundation**, ensuring long-term community-driven development.  


#### **Timeline at a glance**

```mermaid
timeline
    title Node.js history
    2009 : Ryan Dahl presents Node.js (V8 + event loop)
    2010 : Isaac Schlueter releases npm
         : Joyent sponsors Node.js
    2011 : Node.js runs on Windows (Microsoft + Joyent, libuv)
    2012 : Ryan Dahl steps down, Isaac Schlueter leads
    2014 : io.js fork (December)
    2015 : Node.js Foundation, io.js merges back, Node 4.0
    2019 : JS Foundation + Node.js Foundation form OpenJS Foundation
```

<details>
<summary><b>Walkthrough:</b> Node.js history, year by year</summary>

1. **2009: the idea.** Ryan Dahl combined Google's fast **V8** engine with an **event loop** and non-blocking I/O. The goal was a server that doesn't need a thread per connection, so it stays efficient with thousands of open connections.
2. **2010: npm and Joyent.** Isaac Schlueter released **npm**, which made sharing code trivial. That's the main reason Node's ecosystem grew so fast. Joyent hired Ryan and sponsored development.
3. **2011: Windows.** Microsoft and Joyent ported Node to Windows. To do that, the team built **libuv**, the cross-platform layer for async I/O that Node still runs on today.
4. **2012: new leadership.** Ryan Dahl stepped back and Isaac Schlueter became project lead.
5. **2014: the fork.** Contributors unhappy with slow releases and corporate control forked Node as **io.js**, which shipped faster and used newer V8 versions.
6. **2015: reunion.** The projects merged under the neutral **Node.js Foundation**. Node 4.0 combined both codebases, which is why version numbers jump from 0.12 to 4.
7. **2019: OpenJS Foundation.** The Node.js and JS Foundations merged. Node is now governed openly alongside projects like jQuery, webpack and Electron.

</details>

### **7. Present and Future of Node.js**  
- Node.js continues to evolve with strong community support, making it one of the most popular JavaScript runtimes.  
- Its ecosystem, powered by **NPM**, provides a vast collection of libraries for building scalable and efficient applications.  

---

### **If you found this helpful, please star the repository!**
