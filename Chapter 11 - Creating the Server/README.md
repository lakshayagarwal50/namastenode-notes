# Creating a Server

## Q: What is a server?
**A: Understanding Servers: Hardware and Software**

- What is `Server` ?
The term "server" can refer to both hardware and software, depending on the context. 
    -  `Hardware` : A physical machine (computer) that provides resources and services to other computers (clients) over a network

    - `Software` :  An application or program that handles requests and delivers data to clients.

- Deploying an Application on a Server

    -  When someone says "deploy your app on a server," they usually mean:
    
    1 **Hardware Aspect** : You need a physical machine (server) to run your application. This machine has a CPU, RAM, storage, etc.
 
    2 **Operating System OS** : The server hardware runs an operating system like Linux or Windows. Your application runs on this OS.
   
    3 **Server Software** : The software (e.g., a web server like Apache or an application server built with Node.js) that handles requests from users.

## Client-Server Architecture

 The term "client" refers to someone accessing a server. Imagine a user sitting at a computer wanting to access a file from a server. For this, the client needs to open a socket connection (not to be confused with WebSocket). Every client has an IP address, and every server has an IP address as well. The client could be a web browser.

To access the file, the client opens a socket connection. On the server side, there should be an application that is listening for such requests, retrieves the requested file, and sends it back to the client.

There can be multiple clients, and each client creates a socket connection to get data. After the data is received, the socket connection is closed. If the client needs to make another request, a new socket connection is created, data is retrieved, and the connection is closed again

> [!NOTE]
> **Update: connections are usually reused, not closed after every request**
>
> Opening a new connection per request was how **HTTP/1.0** worked. Since **HTTP/1.1**, connections are **kept alive** by default: the browser opens a TCP connection (plus a TLS handshake for HTTPS) once, then sends many requests over it. HTTP/2 goes further and runs many requests **at the same time** over one connection. Opening a connection is expensive, so reusing it is a big part of why modern sites feel fast.


## Q: Can I create multiple servers?
**A :** Yes, you can create multiple HTTP servers.

  Now, suppose a user is sending a request. How do we know which server it should go to?

 When I mention creating an HTTP server, it means we are setting up two different Node.js applications. The distinction between these servers is defined by a port, which is a 4-digit number (e.g., port 3000).

> [!WARNING]
> **Correction: a port is not a 4-digit number**
>
> A port is a **16-bit number from 0 to 65535**, so it can have 1 to 5 digits (`80`, `443`, `3000`, `27017`, `65535`). Ports **below 1024** are *privileged*: on Linux and macOS a normal user can't listen on them without `sudo`. That matters for the example below, which uses port `999`: on Linux or macOS `server.listen(999)` fails with `Error: listen EACCES: permission denied`. Use a port like `3000` or `7777` for local development.
>
> Also, one Node.js **process** can run several servers on different ports. They don't have to be separate applications.


 For example, suppose an HTTP server with IP address `102.209.1.3`is running on port `3000` . This combination of IP address and port number (`102.209.1.3:3000` ) indicates which specific HTTP server the request should be routed to.

 Essentially, this means thereʼs a single computer (the server) that can run multiple applications, each with its internal servers. The port number determines which application or server the request is directed to.

 ##  Socket vs WebSockets
 When a user makes a request to a website, a socket connection is established between the client and the server. This connection is typically used for a single request-response cycle: the client sends a request, the server processes it, sends back the response, and then the socket is closed. This process involves opening a new connection for each request.

On the other hand, WebSockets introduce a more efficient method by allowing the connection to remain open. This means that after the initial connection is established, it stays active, allowing for continuous communication between the client and server. Both the client and server can send and receive data at any time without the need to re-establish the connection. This persistent connection is ideal for real-time applications, where continuous interaction is required, such as in chat applications, online gaming, or live updates.

## Creating a Server

 `localhost:999`

```
const http = require("node:http");
const port = 999;
const server = http.createServer(function (req, res) {
    res.end("server Created")
})
server.listen(port, () => {
    console.log("Server running on port " + port)
})

```
 Now, I want to handle different responses for the URL 

> [!WARNING]
> **Mismatch in this example**
>
> The text says `localhost:3000/getsecretdata`, but the code listens on port **999** and checks for `/getSecretData`. URL paths are **case-sensitive**, so `/getsecretdata` would **not** match. Use the same port and the exact path in both places.

`localhost:3000/getsecretdata`

```
const http = require("node:http");
const port = 999;
const server = http.createServer(function (req, res) {
    if (req.url === "/getSecretData") {
        res.end("You are a human and the the secret so chill")
    }
    res.end("server Created")
})

server.listen(port, () => {
    console.log("Server running on port " + port)
})

```


> [!CAUTION]
> **Bug: missing `return` means `res.end()` runs twice**
>
> When the URL matches, the code calls `res.end("You are a human...")`, then keeps going and calls `res.end("server Created")` again. Node ignores the second call, but this pattern breaks as soon as there is code that writes headers or body (`Error [ERR_STREAM_WRITE_AFTER_END]`). Always `return` after sending a response:

```javascript
const http = require("node:http");
const port = 3000; // not 999: ports below 1024 need admin rights

const server = http.createServer((req, res) => {
  if (req.url === "/getSecretData") {
    return res.end("You are a human and the secret so chill");
  }
  res.end("server Created");
});

server.listen(port, () => console.log("Server running on port " + port));
```

### One request, end to end

```mermaid
sequenceDiagram
    participant B as Browser (client)
    participant OS as Server OS (port 3000)
    participant N as Node.js http server
    B->>OS: TCP handshake (once)
    B->>N: GET /getSecretData
    N->>N: createServer callback(req, res)
    N-->>B: 200 "You are a human..."
    Note over B,N: connection stays open (keep-alive)
    B->>N: GET /
    N-->>B: 200 "server Created"
```

<details>
<summary><b>Walkthrough:</b> One HTTP request, from browser to Node and back</summary>

1. **Arrow 1: TCP handshake.** Before any HTTP, the browser and the server's operating system open a **TCP connection** (SYN, SYN-ACK, ACK) to the server's IP and port 3000. For HTTPS, a TLS handshake follows.
2. **Arrow 2: the request.** The browser sends text like `GET /getSecretData HTTP/1.1` plus headers. The OS sees port 3000 and hands the data to the process listening there: your Node server.
3. **Arrow 3: your callback runs.** Node parses the HTTP text into a `req` object and calls the function you passed to `http.createServer(...)`, together with a `res` object for the reply.
4. **Arrow 4: the response.** `res.end(...)` sends a status line, headers and body back over the **same connection**.
5. **Keep-alive.** The connection is **not** closed. HTTP/1.1 keeps it open so the next request skips the handshake.
6. **Arrows 5–6: the next request.** `GET /` travels over the existing connection, and the server replies with *"server Created"*. Fewer handshakes means faster pages.

</details>

`We use Express to create a server. Express is a framework built on top of Node.js that makes our lives easier`.
