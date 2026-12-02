# Chapter S3 03: Adding a Custom Domain Name

DevTinder runs at `http://13.233.x.x`: hard to remember, not trustworthy-looking, and not encrypted. In this final chapter you'll connect a **domain name**, learn how **DNS** turns names into IP addresses, put **Cloudflare** in front of your server, and switch everything to **HTTPS**.

> [!NOTE]
> **In this chapter you'll learn**
> - what a domain name, a registrar and **DNS** are
> - how a DNS lookup works, step by step
> - the DNS record types you'll use: **A, AAAA, CNAME, NS, MX, TXT**, and what **TTL** means
> - moving DNS to **Cloudflare** by changing name servers
> - pointing your domain at the server, and updating Nginx
> - **HTTPS**: certificates, Cloudflare's SSL modes, and Let's Encrypt
>
> **Before you start:** read [Chapter S3 02: Nginx and Backend Node App Development](../Chapter%20S3%2002%20Nginx%20and%20Backend%20Node%20App%20Development/README.md). You need an **Elastic IP** on your instance ([Chapter S3 01: Lanching an AWS Instance and Deploying frontend](../Chapter%20S3%2001%20Lanching%20an%20AWS%20Instance%20and%20Deploying%20frontend/README.md)).

---

## Domains, registrars and DNS

- A **domain name** is a human-friendly name for a server: `devtinder.in`.
- You rent it, usually yearly, from a **registrar**: GoDaddy, Namecheap, Hostinger, Cloudflare and others.
- **DNS** (**D**omain **N**ame **S**ystem) is the internet's phone book: it translates names into **IP addresses** ([Chapter 11: Creating the Server](../Chapter%2011%20-%20Creating%20the%20Server/README.md)).

### How a DNS lookup works

When you type `devtinder.in` into a browser:

1. The browser checks its own **cache**, then asks the operating system.
2. If neither knows, the question goes to a **DNS resolver** (from your ISP, or a public one like `1.1.1.1` or `8.8.8.8`).
3. The resolver asks a **root server**: *"who handles `.in`?"*
4. The root points to the **`.in` TLD servers** (TLD = top-level domain).
5. The TLD servers answer: *"`devtinder.in` is handled by these **name servers**"*.
6. The resolver asks those **authoritative name servers** for the record, and gets the IP address.
7. The resolver **caches** the answer (for the record's TTL) and returns it to the browser, which connects to that IP.

The **name servers** are the key: whoever runs them controls the domain's DNS records.

### DNS record types

| Record | Points a name to | Example |
|---|---|---|
| **A** | an **IPv4** address | `devtinder.in → 13.233.10.20` |
| **AAAA** | an **IPv6** address | `devtinder.in → 2406:da1a::1` |
| **CNAME** | **another name** (an alias) | `www.devtinder.in → devtinder.in` |
| **NS** | the domain's **name servers** | `devtinder.in → joel.ns.cloudflare.com` |
| **MX** | the domain's **mail servers** | for email at `@devtinder.in` |
| **TXT** | free text, often for **verification** | proving domain ownership to Google, email anti-spam (SPF) |

**TTL** (Time To Live) is how long, in seconds, resolvers may **cache** a record. A TTL of 3600 means a change can take up to an hour to be seen everywhere. That waiting is what people call **DNS propagation**.

---

## Step 1: Buy a domain

Buy one from any registrar. The course uses **GoDaddy**; any registrar works the same way. Make sure you can reach its **DNS / name server settings** in the dashboard.

---

## Step 2: Move DNS management to Cloudflare

You can manage DNS records at your registrar, but the course moves DNS to **Cloudflare**, which is free and adds useful features: fast DNS, free HTTPS at the edge, caching and DDoS protection.

1. Create a **Cloudflare** account and **add your domain** (the free plan is enough).
2. Cloudflare scans your existing DNS records and shows them.
3. Cloudflare gives you **two name servers**, for example `joel.ns.cloudflare.com` and `kara.ns.cloudflare.com`.
4. At your **registrar** (GoDaddy: **My Products → DNS → Nameservers → Change**), replace the default name servers with Cloudflare's.
5. Wait. Name server changes can take from **minutes up to 24–48 hours** to reach every resolver worldwide. Cloudflare emails you when the domain becomes **active**.

From now on, you manage DNS records **in Cloudflare**, not at GoDaddy (records left at GoDaddy are ignored).

---

## Step 3: Point the domain at your server

In **Cloudflare → DNS → Records**, add:

| Type | Name | Content | Proxy status |
|---|---|---|---|
| **A** | `@` (the bare domain, `devtinder.in`) | your **Elastic IP** | Proxied (orange cloud) |
| **CNAME** | `www` | `devtinder.in` | Proxied (orange cloud) |

- **Proxied** (orange cloud) means visitors connect to **Cloudflare**, which forwards traffic to your server. Your real server IP stays hidden, and Cloudflare provides HTTPS, caching and protection.
- **DNS only** (grey cloud) means Cloudflare just answers DNS; visitors connect directly to your server.

Tell Nginx about the domain:

```nginx
server {
    listen 80;
    server_name devtinder.in www.devtinder.in;
    # ...root, location / and location /api/ from S3 02 unchanged...
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

Once DNS has updated, `http://devtinder.in` shows DevTinder.

```mermaid
sequenceDiagram
    participant B as Browser
    participant R as DNS resolver
    participant CF as Cloudflare
    participant EC2 as Nginx on EC2
    B->>R: where is devtinder.example.com?
    R->>CF: ask the domain's name servers (set at GoDaddy)
    CF-->>R: A record: a Cloudflare edge IP (proxied)
    R-->>B: IP address
    B->>CF: HTTPS request
    CF->>EC2: forwards to your Elastic IP
    EC2-->>CF: response
    CF-->>B: response (cached / protected by Cloudflare)
```

<details>
<summary><b>Walkthrough:</b> From a domain name to your server</summary>

1. **Arrow 1.** The browser needs an IP for `devtinder.example.com`, so it asks a **DNS resolver** (from your ISP, or one like 1.1.1.1 / 8.8.8.8).
2. **Arrow 2: who is in charge?** The resolver learns from the `.com` registry that the domain's **name servers** are Cloudflare's. You set this at GoDaddy, which is why changing name servers moves DNS control to Cloudflare.
3. **Arrows 3–4: the A record.** Cloudflare answers with an IP. If the record is **proxied** (orange cloud), it's a Cloudflare edge IP, not your EC2 IP, which keeps your server's address hidden.
4. **Arrow 5: HTTPS to Cloudflare.** The browser connects to the nearest Cloudflare data centre, which handles TLS, caching and DDoS protection.
5. **Arrow 6: Cloudflare → EC2.** Cloudflare forwards the request to your **Elastic IP**. With SSL mode **Full (strict)**, this hop is encrypted too.
6. **Arrows 7–8: the response.** Nginx responds and Cloudflare passes it back (caching static files for next time). Resolvers also cache DNS answers for the record's **TTL**, which is why DNS changes take time to spread.

</details>

---

## Step 4: HTTPS

### Why HTTPS

**HTTPS** is HTTP over **TLS** ([Chapter 11: Creating the Server](../Chapter%2011%20-%20Creating%20the%20Server/README.md)). It gives you:

- **Encryption:** nobody between the user and the server (public Wi-Fi, ISPs) can read passwords, cookies or data.
- **Integrity:** nobody can change the page in transit, e.g. inject ads or malware.
- **Authentication:** a **certificate** proves the server really is `devtinder.in`.

Without HTTPS, browsers mark the site **"Not secure"**, `Secure` cookies aren't sent ([Chapter S2 10: Authentication, JWT & Cookies](../Chapter%20S2%2010%20Authentication%2C%20JWT%20%26%20Cookies/README.md)), and many browser features are disabled.

A **TLS certificate** is issued by a **Certificate Authority** (CA) after it verifies you control the domain. **Let's Encrypt** issues them **for free**.

### Cloudflare's SSL/TLS modes

With a proxied record, there are **two** connections: **browser ↔ Cloudflare** and **Cloudflare ↔ your server**. Cloudflare's SSL/TLS mode decides how the second one works:

| Mode | Browser ↔ Cloudflare | Cloudflare ↔ your server | Verdict |
|---|---|---|---|
| **Off** | HTTP | HTTP | ❌ |
| **Flexible** | HTTPS | **plain HTTP** | ⚠️ looks secure to the user, but the second half isn't encrypted. If Nginx also redirects HTTP → HTTPS, you get an endless **redirect loop** (`ERR_TOO_MANY_REDIRECTS`) |
| **Full** | HTTPS | HTTPS, certificate **not verified** | better, still not ideal |
| **Full (strict)** | HTTPS | HTTPS with a **valid** certificate | ✅ use this |

For **Full (strict)**, your server needs a certificate. Two easy options:

- **Cloudflare Origin Certificate** (free; valid only between Cloudflare and your server): in Cloudflare, **SSL/TLS → Origin Server → Create Certificate**, then install the certificate and key in Nginx.
- **Let's Encrypt** with **Certbot** (free; a normal public certificate, renewed automatically):

```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d devtinder.in -d www.devtinder.in
```

Certbot gets the certificate, updates your Nginx config to listen on **443**, and sets up automatic renewal (certificates last 90 days).

> [!TIP]
> With Certbot and a proxied (orange) Cloudflare record, the domain-ownership check sometimes fails because Cloudflare answers instead of your server. Set the record to **DNS only** (grey) while running Certbot, then switch it back to proxied.

### Then

1. In Cloudflare, set **SSL/TLS → Full (strict)** and turn on **Always Use HTTPS**.
2. Add a rule for **port 443** to the EC2 security group (needed when Cloudflare connects to your server over HTTPS, or if you serve HTTPS directly).
3. Make the login cookie `secure: true` in production ([Chapter S2 10: Authentication, JWT & Cookies](../Chapter%20S2%2010%20Authentication%2C%20JWT%20%26%20Cookies/README.md)); with `app.set("trust proxy", 1)` from [Chapter S3 02: Nginx and Backend Node App Development](../Chapter%20S3%2002%20Nginx%20and%20Backend%20Node%20App%20Development/README.md), Express knows requests arrived over HTTPS.
4. Pick one canonical address, e.g. redirect `www.devtinder.in` → `devtinder.in`, with a Cloudflare redirect rule or an Nginx `return 301`.

---

## The whole journey

You started Season 1 asking what Node.js is. A request to DevTinder now goes through everything you've learned:

**DNS** (this chapter) → **Cloudflare** and **TLS** → **AWS security group** and **Nginx** ([Chapter S3 01: Lanching an AWS Instance and Deploying frontend](../Chapter%20S3%2001%20Lanching%20an%20AWS%20Instance%20and%20Deploying%20frontend/README.md)) → **reverse proxy** to `localhost:3000` ([Chapter S3 02: Nginx and Backend Node App Development](../Chapter%20S3%2002%20Nginx%20and%20Backend%20Node%20App%20Development/README.md)) → **PM2**-managed **Node.js** ([Chapter 01: Introduction to NodeJs](../Chapter%2001-%20Introduction%20to%20NodeJs/README.md)) → **Express** middleware and routers ([Chapter S2 05: Middlewares and Error Handlers](../Chapter%20S2%2005%20Middlewares%20and%20Error%20Handlers/README.md), [Chapter S2 11: Diving into the APIs and Express router](../Chapter%20S2%2011%20Diving%20into%20the%20APIs%20and%20Express%20router/README.md)) → **JWT auth** ([Chapter S2 10: Authentication, JWT & Cookies](../Chapter%20S2%2010%20Authentication%2C%20JWT%20%26%20Cookies/README.md)) → **Mongoose** and **MongoDB Atlas** ([Chapter S2 06: Database, Schema, Models & Mongoose](../Chapter%20S2%2006%20Database%2C%20Schema%2C%20Models%20%26%20Mongoose/README.md)) → and back, with the **event loop** ([Chapter 09: libuv & event loop](../Chapter%2009%20-%20libuv%20%26%20event%20loop/README.md)) juggling thousands of these at once.

---

## Common mistakes

- **Adding DNS records at the registrar** after moving name servers to Cloudflare: they're ignored.
- **Expecting instant DNS changes**: wait for the TTL / propagation.
- **Cloudflare "Flexible" SSL**: half-encrypted, and redirect loops.
- **A record pointing at a non-Elastic IP**: the site breaks on the next stop/start.
- **Forgetting `server_name`** in Nginx, or forgetting to reload Nginx.
- **Letting certificates expire**: Certbot renews automatically, but check `sudo certbot renew --dry-run`.

---

## Key takeaways

- A **registrar** rents you the domain; **name servers** (here Cloudflare's) control its **DNS records**.
- DNS lookups go **resolver → root → TLD → authoritative name server**, with caching at every step for the record's **TTL**.
- **A** = name → IPv4, **CNAME** = alias to another name, **NS** = name servers, **MX** = mail, **TXT** = verification.
- Point an **A record** at your **Elastic IP**, and set Nginx's **`server_name`**.
- Use **HTTPS** everywhere: Cloudflare **Full (strict)** with an origin or Let's Encrypt certificate, never Flexible.
- Then make cookies **`Secure`**, and redirect to one canonical domain.

---

## Interview questions

<details>
<summary><b>Q1.</b> What is DNS, and how does a DNS lookup work?</summary>

DNS translates domain names into IP addresses. A lookup checks the browser and OS caches, then asks a **recursive resolver**, which (if it hasn't cached the answer) asks a **root server** for the TLD's servers, then the **TLD server** for the domain's **authoritative name servers**, then those name servers for the record. The answer is cached along the way according to its **TTL**.

</details>

<details>
<summary><b>Q2.</b> What's the difference between an A record and a CNAME record?</summary>

An **A record** maps a name directly to an **IPv4 address**. A **CNAME** maps a name to **another name** (an alias), which is then resolved further. A CNAME can't be used at the bare/root domain alongside other records in standard DNS (some providers offer "CNAME flattening" or ALIAS records to work around it).

</details>

<details>
<summary><b>Q3.</b> What is TTL in DNS?</summary>

**Time To Live**: how many seconds resolvers and clients may cache a DNS record before asking again. A long TTL means fewer lookups but slower propagation of changes; before migrating a server, teams often lower the TTL in advance.

</details>

<details>
<summary><b>Q4.</b> How does HTTPS work?</summary>

HTTPS is HTTP over **TLS**. During the **TLS handshake**, the server presents a **certificate** (signed by a trusted Certificate Authority) proving it owns the domain; client and server then agree on shared **session keys** (using asymmetric cryptography for the key exchange). After that, all HTTP data is encrypted with fast symmetric encryption and protected against tampering.

</details>

<details>
<summary><b>Q5.</b> What is SSL/TLS termination?</summary>

Decrypting HTTPS at a proxy or load balancer (like Nginx or Cloudflare) instead of at the application. The proxy handles certificates and encryption, then forwards the request to the app over a private network or localhost (optionally re-encrypted). It centralizes certificate management and offloads crypto work from the app servers.

</details>

<details>
<summary><b>Q6.</b> What does Cloudflare do when a DNS record is proxied?</summary>

Visitors resolve the domain to **Cloudflare's** IP addresses and connect to Cloudflare's edge, which terminates TLS, applies caching, compression, firewall and DDoS protection, and then forwards requests to your **origin** server. Your origin's real IP stays hidden from the public.

</details>

<details>
<summary><b>Q7.</b> Why is Cloudflare's "Flexible" SSL mode a problem?</summary>

It encrypts only the browser ↔ Cloudflare connection; Cloudflare ↔ origin traffic is plain HTTP, so the user sees a padlock while data travels unencrypted for part of the way. If the origin also redirects HTTP to HTTPS, it causes an infinite redirect loop. Use **Full (strict)** with a valid certificate on the origin.

</details>

---

## What's next

That's the end of the course: from **what Node.js is** to a **live, secure, full-stack app** on your own domain. Good next steps to keep practising:

- add **WebSockets** for a real-time chat between connections ([Chapter S2 19: DevTinder UI - Part 5](../Chapter%20S2%2019%20DevTinder%20UI%20-%20Part%205/README.md))
- automate deployments with **CI/CD** (GitHub Actions)
- add **tests** for your APIs (Jest + Supertest)
- add **rate limiting** to login ([Chapter S2 09: Encrypting Passwords](../Chapter%20S2%2009%20-%20Encrypting%20Passwords/README.md)) and **monitoring** (PM2 metrics, uptime checks)
- go back to the **Interview questions** sections and answer them out loud; explaining is the best test of understanding
