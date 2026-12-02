# DevTinder Frontend - UI (part 2) Development 🚀

## 📌 Code Demonstration Links  
🔗 **Backend Repository:** [DevTinder Backend](https://github.com/akshadjaiswal/devTinder-backend)  
🔗 **Frontend Repository:** [DevTinder Frontend](https://github.com/akshadjaiswal/devTinder-frontend)  

---

## 📌 Overview  
DevTinder is a **MERN stack** web application designed to help developers **connect and collaborate**, similar to Tinder but for the tech community.  

This update focuses on **building the authentication page, integrating API calls, and implementing state management using Redux Toolkit**. The login system ensures secure authentication using **JWT tokens stored in cookies**, with proper CORS configuration to handle credentials.  

---

## ✅ Steps Completed  

### **1️⃣ Created Login Page**  
- Designed a **responsive login page** with an input form for email and password.  
- Used controlled components in React to handle form inputs.  
- Added form validation to prevent empty fields or incorrect email formats.  
- Styled the page using **Tailwind CSS** for a clean UI.  

### **2️⃣ Installed & Configured Axios**  
- Installed **Axios**, a promise-based HTTP client, to manage API requests efficiently.  
- Set up **global Axios defaults** to include the backend’s base URL for easy request handling.  
- Used **async-await** inside API functions to ensure proper request handling.  

### **3️⃣ Installed & Configured CORS in Backend**  
- Installed **CORS (Cross-Origin Resource Sharing)** middleware to allow the frontend to communicate with the backend.  
- Configured CORS settings in the backend by specifying:  
  - **origin**: Allows requests only from the frontend domain.  
  - **credentials: true**: Enables sending cookies with API requests.  
- Without proper CORS configuration, the browser blocks API requests due to security policies.  


> [!NOTE]
> **The CORS config described above**
>
> ```javascript
> const cors = require("cors");
> app.use(cors({
>   origin: "http://localhost:5173",   // the exact frontend origin, not "*"
>   credentials: true,                 // allow cookies
> }));
> ```
>
> With `credentials: true` the origin **must** be a specific URL. Browsers reject `Access-Control-Allow-Origin: *` together with credentials.

```mermaid
sequenceDiagram
    participant FE as React app (localhost:5173)
    participant BR as Browser
    participant API as Express API (localhost:3000)
    FE->>BR: axios.post("/login", data, { withCredentials: true })
    BR->>API: OPTIONS /login (preflight: may I?)
    API-->>BR: Allow-Origin: localhost:5173, Allow-Credentials: true
    BR->>API: POST /login (the real request)
    API-->>BR: 200 + Set-Cookie: token=...
    Note over BR: Cookie saved only because<br/>withCredentials + Allow-Credentials
    FE->>BR: axios.get("/profile/view", { withCredentials: true })
    BR->>API: GET /profile/view + Cookie: token=...
    API-->>BR: 200 profile
```

### **4️⃣ Making API Calls with Credentials**  
- Modified all Axios requests to include `{ withCredentials: true }`.  
- This ensures the backend sends **cookies containing the JWT token** to the frontend.  

> [!WARNING]
> **Correction: `withCredentials` controls the browser, not the backend**
>
> The backend sends the `Set-Cookie` header either way. `withCredentials: true` tells the **browser** to (1) **accept and store** cookies from a cross-origin response, and (2) **attach** stored cookies to cross-origin requests. Without it the browser silently drops the cookie, and later requests arrive with no token, which is why authentication "breaks". The backend's `credentials: true` (CORS) is the server's side of the same agreement. Both are needed.
>
> Tip: set it once with `axios.defaults.withCredentials = true`.

- If `credentials: true` is not passed, the backend will **not store or retrieve session tokens**, breaking authentication.  
- Implemented proper error handling to display user-friendly messages if login fails.  

### **5️⃣ Installed Redux Toolkit & React Redux**  
- Installed **Redux Toolkit**, which simplifies global state management compared to traditional Redux.  
- Installed **React Redux**, allowing components to connect with the Redux store.  
- Redux helps manage authentication state across different components, ensuring data consistency.  

### **6️⃣ Configured Redux Store**  
- Wrapped the application with `<Provider>` to enable global state management.  
- Created **Redux slices** to manage authentication, including:  
  - **User data storage** after login.  
  - **Token storage for future API requests**.  

> [!CAUTION]
> **Don't store the JWT in Redux (or `localStorage`)**
>
> With the cookie approach, the **browser** holds the token and sends it automatically; the React code never needs to see it. If the cookie is `HttpOnly` (it should be), JavaScript **can't** read it at all. Store only the **user profile** in Redux. Copying the token into JS-accessible state brings back exactly the XSS risk the `HttpOnly` cookie protects against.

- Added the authentication slice to the **Redux store** and ensured state updates upon login.  

### **7️⃣ Installed Redux DevTools for Chrome**  
- Installed **Redux DevTools**, a browser extension to monitor state changes.  
- Verified that login updates **Redux state correctly**, ensuring user authentication status is reflected across components.  

### **8️⃣ Verified Login Flow & Redux Integration**  
- Logged in with test credentials and **confirmed that user data is stored in Redux state**.  
- Checked **Redux DevTools** to monitor state updates after login.  
- Ensured that token persistence works properly for future API calls.  

### **9️⃣ Updated Navbar After Login**  
- Modified the **Navbar component** to reflect authentication status dynamically.  
- Once logged in, the navbar:  
  - **Displays the user’s profile picture** retrieved from Redux state.  
  - **Shows a welcome message** with the logged-in user’s name.  
- Ensured that these updates happen instantly after login without requiring a page refresh.  

### **🔟 Code Refactoring & Organization**  
- Created a **constants file** for storing the backend’s base URL.  
- Moved **reusable UI components** (Navbar, Footer, etc.) to a dedicated **components folder**.  
- Ensured that all API calls are **modular and reusable**, improving code maintainability.  

---

## 🎯 Next Steps  

- **Build Signup Page**: Develop user registration with proper validation and API integration.  
- **Session Persistence**: Implement logic to keep users logged in even after a page refresh.  
- **Logout Functionality**: Add a **logout button** that clears the session and updates UI dynamically.  
- **Feed Page Development**: Start building the **developer feed UI**, where users can explore profiles.  

---

## 🔥 Conclusion  
The **authentication system** is now integrated with the backend, and state management is fully set up using **Redux Toolkit**. The next focus will be on improving **user session management, signup functionality, and logout handling**.  

With **Axios for API calls, Redux for state management, and CORS for secure token handling**, DevTinder’s authentication is now **structured, secure, and scalable**. 🚀  

> [!NOTE]
> **Clarification: CORS doesn't make anything more secure**
>
> CORS **relaxes** the browser's Same-Origin Policy so your frontend is *allowed* to call an API on another origin. It doesn't protect your API: tools like Postman or `curl` ignore CORS completely. Security comes from authentication (the JWT), `HttpOnly` / `Secure` / `SameSite` cookie flags, and HTTPS.
