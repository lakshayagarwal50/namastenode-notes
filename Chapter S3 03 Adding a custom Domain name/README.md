# DevTinder - Mapping a Domain Name to Deployed App 🌐 (Half)

## 📌 Code Demonstration Links  
🔗 **Backend Repository:** [DevTinder Backend](https://github.com/akshadjaiswal/devTinder-backend)  
🔗 **Frontend Repository:** [DevTinder Frontend](https://github.com/akshadjaiswal/devTinder-frontend)  

---

## 📌 Overview  
This document outlines the process of mapping a **custom domain name** to the deployed DevTinder app using services like **GoDaddy** and **Cloudflare**. Connecting a domain improves professionalism and makes the app easily accessible.

---

## ✅ Steps Completed

### **1️⃣ Purchase a Domain Name**
- Bought a domain through **GoDaddy** (or any other domain provider).
- Ensured access to the domain settings from the provider dashboard.

### **2️⃣ Access DNS Management in GoDaddy**
- Navigated to **My Products > DNS Management** in the GoDaddy dashboard.
- Located the domain to configure DNS records.

### **3️⃣ Set Up DNS via Cloudflare**
- Created a Cloudflare account (or logged in if existing).
- Added the purchased domain to Cloudflare.
- Allowed Cloudflare to scan existing DNS records.
- Prepared to manage the DNS setup (A records, CNAME, etc.) from Cloudflare.

### **4️⃣ Update Name Servers in GoDaddy**
- Cloudflare provided **new name servers** (e.g., `joel.ns.cloudflare.com`).
- Replaced GoDaddy’s default name servers with those provided by Cloudflare.
- Saved changes and waited for DNS propagation (may take a few minutes to a few hours).

> [!NOTE]
> Name server changes can take **up to 24–48 hours** to reach every resolver worldwide, though it's often done within an hour. Cloudflare emails you when the domain becomes active.


---

## 🎯 Next Steps
- Add A or CNAME records in Cloudflare to point to the EC2 public IP.
- Set up HTTPS using **Cloudflare SSL** or Let's Encrypt.
- Update Nginx configuration to handle the custom domain.
- Redirect traffic from **www to non-www** or vice versa.
- Test the domain to ensure it loads the DevTinder app successfully.

---


> [!WARNING]
> **Pick Cloudflare's "Full (strict)" SSL mode, not "Flexible"**
>
> In **Flexible** mode Cloudflare talks to your server over plain **HTTP**, so traffic between Cloudflare and EC2 is unencrypted. And if Nginx redirects HTTP → HTTPS, you get an endless **redirect loop** (`ERR_TOO_MANY_REDIRECTS`). Install a certificate on the server (Let's Encrypt via `certbot`, or a free Cloudflare Origin Certificate) and use **Full (strict)**.

### How a visitor reaches the app once DNS is set up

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

## 🔥 Conclusion  
Domain mapping is now in progress using **Cloudflare and GoDaddy**. This step is essential for making DevTinder publicly available through a branded URL. The next focus will be on DNS record configuration and secure HTTPS setup. still some steps to do🌐🚀
