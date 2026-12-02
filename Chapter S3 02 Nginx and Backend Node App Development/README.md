
# DevTinder - AWS EC2 Backend Deployment 🚀  

## 📌 Code Demonstration Links  
🔗 **Backend Repository:** [DevTinder Backend](https://github.com/akshadjaiswal/devTinder-backend)  
🔗 **Frontend Repository:** [DevTinder Frontend](https://github.com/akshadjaiswal/devTinder-frontend)  

---

## 📌 Overview  
The goal is to **deploy the DevTinder backend on an AWS EC2 instance** and configure **Nginx as a reverse proxy**. This ensures that API requests from the frontend reach the backend seamlessly.  

This deployment involves:  
- Setting up the **Node.js backend on AWS**.  
- Running the backend **continuously using PM2**.  
- **Configuring MongoDB Atlas** to allow external connections.  
- Using **Nginx as a reverse proxy** to forward `/api` requests to the backend.  

---

## ✅ Steps Completed  

### **1️⃣ Installing Backend Dependencies on EC2 Instance**  
- Logged into the EC2 instance via SSH.  
- Navigated to the **DevTinder Backend** directory.  
- Installed all required **Node.js dependencies** for the backend.  

### **2️⃣ Configuring the Backend Start Script**  
- Added a **start script** to run `node app.js` for backend deployment.  
- Ensured the script runs properly on the instance.  

### **3️⃣ Enabling MongoDB Atlas Access for EC2 Instance**  
- Opened **MongoDB Atlas** and navigated to **Network Access Settings**.  
- Added the **EC2 instance IP address** to the whitelist.  

> [!NOTE]
> Use an **Elastic IP** on the instance; otherwise the public IP changes on every stop/start and the database connection starts failing because Atlas no longer recognizes the address.

- Verified that the database connection was successful.  

### **4️⃣ Allowing Backend Port 3000 on AWS Security Groups**  
- Logged into **AWS Console** and opened **Security Groups** for the EC2 instance.  
- Added an **inbound rule** to allow traffic on **port 3000**.  
- Ensured external requests can reach the backend.  

> [!CAUTION]
> **Don't open port 3000 to the internet**
>
> Once Nginx proxies `/api` to the backend, the browser talks **only to Nginx on port 80/443**. Nginx reaches Node on `localhost:3000` **inside** the server, which needs no security group rule. Opening 3000 publicly lets anyone skip Nginx (and any HTTPS, rate limits or headers you add there). Remove the inbound rule for 3000 after testing, and ideally make Node listen on `127.0.0.1` only.


### **5️⃣ Installing & Configuring PM2**  
- Installed **PM2**, a process manager for running Node.js applications continuously.  
- Used PM2 to **start the backend server** and keep it running.  
- Verified logs using PM2 commands for monitoring and debugging.  

> [!IMPORTANT]
> **PM2 doesn't survive a reboot until you tell it to**
>
> `pm2 start` keeps the app alive if it **crashes**, but after the server **reboots** PM2 starts empty. Run once:
>
> ```bash
> pm2 startup     # prints a command; copy-paste and run it (sets up a systemd service)
> pm2 save        # remembers the current process list
> ```
>
> Name the process too, so the commands are readable: `pm2 start npm --name devtinder-backend -- start`.


### **6️⃣ Running the Backend Using PM2**  
- Started the backend server with PM2.  
- Used various PM2 commands to:  
  - Check running processes.  
  - View logs for debugging.  
  - Restart or delete PM2 processes when needed.  

### **7️⃣ Configuring Nginx as a Reverse Proxy for Backend**  
- Opened the **Nginx configuration file** to edit the default settings.  
- Added a **proxy_pass configuration** to route `/api` requests to the Node.js backend on port 3000.  

> [!IMPORTANT]
> **The config, and the trailing slash that trips everyone up**
>
> ```nginx
> location /api/ {
>     proxy_pass http://localhost:3000/;   # trailing slash: strips "/api"
>     proxy_http_version 1.1;
>     proxy_set_header Host $host;
>     proxy_set_header X-Real-IP $remote_addr;
>     proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
>     proxy_set_header X-Forwarded-Proto $scheme;
> }
> ```
>
> | Browser calls | `proxy_pass http://localhost:3000/;` (with `/`) | `proxy_pass http://localhost:3000;` (no `/`) |
> |---|---|---|
> | `/api/login` | Express receives **`/login`** | Express receives **`/api/login`** |
>
> The backend routes are `/login`, `/profile/view`... (no `/api`), so you need the **trailing slash** version. If Express is behind Nginx and you use `secure` cookies, also add `app.set("trust proxy", 1)`.

- Ensured that Nginx correctly forwards requests from the frontend to the backend.  

### **8️⃣ Restarting Nginx to Apply Changes**  
- Restarted the **Nginx service** to apply the new configuration.  
- Verified that API requests were now being properly forwarded.  

### **9️⃣ Updating API Calls in Frontend**  
- Changed the `BASE_URL` in the frontend from `http://localhost:3000` to `/api`.  
- Ensured that API calls from the frontend now correctly route to the backend through Nginx.  

### **🔟 Successfully Deployed & Live on AWS**  
- Tested the deployment by making requests to the live backend.  
- Verified that both **frontend and backend** work seamlessly together.  
- **DevTinder Backend is now fully live on AWS!** 🎉  

---


### Production architecture

```mermaid
flowchart LR
    B(["Browser"]) -- "HTTP :80" --> N["Nginx on EC2"]
    N -- "/ (static files)" --> S[("/var/www/html<br/>React build")]
    N -- "/api/* (strip /api)" --> P["PM2"]
    P --> E["Node.js + Express<br/>localhost:3000"]
    E -- "TLS :27017" --> DB[("MongoDB Atlas")]
    P -. "restarts on crash,<br/>pm2 startup on reboot" .-> E
```

<details>
<summary><b>Walkthrough:</b> Production architecture on one EC2 server</summary>

1. **Browser → Nginx on port 80.** All public traffic enters through **Nginx**, the only public entry point. Later it also terminates HTTPS on 443.
2. **`/` → static files.** Requests for pages and assets are answered straight from `/var/www/html` (the React build). That's very fast and never touches Node.
3. **`/api/*` → reverse proxy.** Requests starting with `/api` are forwarded to `http://localhost:3000/`. The trailing slash **strips `/api`**, so Express sees `/login`, not `/api/login`.
4. **Same origin, no CORS.** The frontend and API are now both served from the same host, so the browser treats API calls as same-origin and cookies just work.
5. **PM2 keeps Node alive.** PM2 starts the Express app, restarts it if it crashes, keeps logs, and (with `pm2 startup` + `pm2 save`) brings it back after a reboot.
6. **Node.js + Express on localhost:3000.** Reachable **only from inside the server** through Nginx. Port 3000 doesn't need to be open publicly.
7. **MongoDB Atlas.** Express connects out over TLS to Atlas, which allows the server's (Elastic) IP in its Network Access list.

</details>

## 🎯 Next Steps  

- Enable **HTTPS with SSL** for secure API communication.  
- Optimize **PM2 process management** for better performance.  
- Implement **logging and monitoring tools** for backend stability.  
- Set up **automatic deployments** for future updates.  

---

## 🔥 Conclusion  
The **DevTinder Backend** is now successfully **deployed on AWS EC2**, with **Nginx handling API requests** and **PM2 keeping the backend live 24/7**. With further optimizations like **SSL and automated deployments**, the backend is ready to scale efficiently. 🚀  
# DevTinder - AWS Backend Deployment Commands 💻  

## 📌 Connect to EC2 Instance via SSH  
```bash
ssh -i your-key.pem ubuntu@your-ec2-public-ip
```

## 📌 Install Backend Dependencies  
```bash
cd devTinder-backend
npm install
```

## 📌 Add & Run Start Script  
```bash
nano package.json   # add to "scripts":  "start": "node app.js"
npm start
```

## 📌 Allow MongoDB Access from EC2  
- Open MongoDB Atlas  
- Navigate to "Network Access"  
- Add EC2 instance IP  

## 📌 Allow Port 3000 on AWS  
- Open AWS Console > EC2  
- Navigate to "Security Groups"  
- Add inbound rule for Port 3000  

## 📌 Install & Start PM2  
```bash
npm install -g pm2
pm2 start npm -- start
pm2 logs
pm2 list
pm2 delete npm
```

## 📌 Configure Nginx Reverse Proxy  
```bash
sudo nano /etc/nginx/sites-available/default
# add the proxy_pass block for /api (see the config above)
```

## 📌 Restart Nginx  
```bash
sudo nginx -t && sudo systemctl restart nginx
```

## 📌 Update API Calls in Frontend  
- Open frontend constants.js  
- Change BASE_URL from "http://localhost:3000" to "/api"  

## 📌 Verify Deployment  
- Access backend via public IP  
- Check logs for errors  
- Test API calls  
