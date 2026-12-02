# DevTinder Project - Password Encryption and Authentication

## Code Demonstration Link

* [DevTinder Backend Repository](https://github.com/akshadjaiswal/devTinder-backend)

## Overview
This document outlines the key learnings and best practices for encrypting passwords and managing authentication in the DevTinder app. The process involves validating user input, securely storing passwords, and verifying credentials during login.

---

## 1. Signup Data Validation

### Step 1: Validate User Input
Before processing any user-provided data, it is essential to validate it to maintain security and data integrity.

1. **Helper Functions**:
   - Create reusable helper functions to check individual fields (e.g., email, password strength).
   - These functions ensure the input meets the required format or constraints, simplifying validations throughout the app.

2. **Validator Library**:
   - Use the `validator` library for comprehensive and pre-built validation functions.
   - Common validations:
     - Check if the email is valid.
     - Ensure the password meets specific security criteria (e.g., length, character requirements).
     - Validate optional fields like profile URLs or phone numbers.
```javascript
const validator = require("validator")
const validateSignupData = (req) => {
    const { firstName, lastName, emailId, password } = req.body;

    if (!firstName || !lastName) {
        throw new Error("Enter a vaid first or last name")
    } else if (!validator.isEmail(emailId)) {
        throw new Error("Enter a valid Email ID")
    } else if (!validator.isStrongPassword(password)) {
        throw new Error("Enter a strong password")
    }
}
module.exports = {
    validateSignupData
}
```

---

## 2. Password Encryption

### Why Encrypt Passwords?

> [!WARNING]
> **Correction: passwords are hashed, not encrypted**
>
> These are different things, and the difference matters:
>
> | | Encryption | Hashing (what bcrypt does) |
> |---|---|---|
> | Reversible? | **Yes**, with the key | **No**, one-way |
> | If the database leaks | attacker who also gets the key reads every password | attacker must **guess** each password |
> | Used for | data you need back (messages, files) | checking a password without storing it |
>
> Passwords should **never** be encrypted, because then anyone with the key can read them. This chapter's code is correct (it hashes); only the word "encrypt" is wrong.

Storing plaintext passwords is highly insecure. Encrypting passwords ensures that even if the database is compromised, sensitive user data remains protected.

### Step 2: Hashing Passwords
1. **Using `bcryptjs`**:
   - Install the `bcryptjs` package, which provides robust password hashing functionalities.
   - It is lightweight and specifically designed for Node.js applications.

> [!NOTE]
> **`bcryptjs` vs `bcrypt`**
>
> `bcryptjs` is a **pure JavaScript** implementation: no native build step, so it installs everywhere (good for learning, Windows, serverless). The `bcrypt` package uses native C++ and is noticeably **faster**, which lets you afford a higher cost factor. Both produce compatible hashes, so you can switch later.


2. **`bcrypt.hash`**:
   - The `bcrypt.hash` function is used to transform the plaintext password into an irreversible hashed string.
   - **Arguments**:
     - **Plain Password**: The raw password entered by the user during signup.
     - **Salt Rounds**: Determines the complexity of the hashing process. A higher value makes the hash stronger but increases computation time. (Recommended value: 10–12 for general use cases.)

> [!NOTE]
> **What the "salt rounds" number really means**
>
> - It is a **cost factor**: the work doubles with each +1. Cost `10` means 2¹⁰ = 1,024 rounds; `12` is 4× slower than `10`.
> - The **salt** is a random value bcrypt generates for you on every `hash()` call and stores **inside** the hash string, so you never store it separately:
>
> ```
> $2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy
> ```
>
> - `$2b$`: algorithm version
> - `10$`: the cost factor
> - next **22** characters (`N9qo8uLOickgx2ZMRZoMye`): the salt
> - last **31** characters: the actual hash
>
> Because of the random salt, hashing the same password twice gives two **different** strings. That's why you must use `bcrypt.compare()`, not `===`.

```javascript
 const passwordHash = await bcrypt.hash(password, 10)
```

### Step 3: Storing Hashed Passwords
- After hashing, store the hashed string in the database instead of the plaintext password.
- The hashed string cannot be reverted to the original password, ensuring it remains secure even if exposed.

---

## 3. Login Authentication

### Step 4: Verifying Passwords
1. **`bcrypt.compare`**:
   - The `bcrypt.compare` function is used during login to match:
     - The plaintext password provided by the user.
     - The hashed password stored in the database.
   - This ensures the user credentials are validated without ever exposing the original password.
```javascript
const isValidPassword = await bcrypt.compare(password, user.password)
```

2. **Advantages of Using `bcrypt.compare`**:
   - Secure: Ensures no plaintext password is exposed during the process.
   - Efficient: Designed to handle comparisons quickly without compromising security.

> [!WARNING]
> **Correction: bcrypt is deliberately slow, and that is the point**
>
> `bcrypt.compare` re-hashes the typed password with the stored salt and cost, which takes about **50–100 ms** at cost 10. That's unnoticeable for one login but makes guessing millions of passwords from a leaked database extremely expensive. A "quick" password hash would be a weakness. (Fast hashes like SHA-256 or MD5 are wrong for passwords for exactly this reason.)


---


### Signup and login flow

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Express API
    participant B as bcrypt
    participant DB as MongoDB
    rect rgba(60,135,58,0.08)
    Note over C,DB: Signup
    C->>A: POST /signup {email, password}
    A->>A: validateSignupData(req)
    A->>B: hash(password, 10)
    B-->>A: "$2b$10$salt...hash"
    A->>DB: save user with passwordHash
    end
    rect rgba(37,99,235,0.08)
    Note over C,DB: Login
    C->>A: POST /login {email, password}
    A->>DB: findOne({ emailId })
    DB-->>A: user (with stored hash)
    A->>B: compare(password, user.password)
    B-->>A: true / false
    A-->>C: 200 Login successful / 401 Invalid credentials
    end
```

<details>
<summary><b>Walkthrough:</b> Hashing at signup, comparing at login</summary>

1. **Arrows 1–2: signup request and validation.** The password arrives in plain text (protected in transit only by HTTPS). The API validates it first, so weak passwords are rejected before any expensive hashing.
2. **Arrow 3: `bcrypt.hash(password, 10)`.** bcrypt generates a **random salt** and runs a deliberately slow function 2¹⁰ times.
3. **Arrow 4: the hash string.** The result contains the algorithm, cost, salt **and** hash, for example `$2b$10$<salt><hash>`. The original password can't be recovered from it.
4. **Arrow 5: store only the hash.** The plain password is never saved or logged. A database leak exposes only hashes that are slow to attack.
5. **Arrows 6–8: login lookup.** The user sends email and password again. The API finds the user by email and gets the stored hash.
6. **Arrows 9–10: `bcrypt.compare`.** bcrypt reads the salt and cost **from the stored hash**, hashes the typed password the same way, and checks whether the results match. No decryption happens anywhere.
7. **Arrow 11: the answer.** A match means `200` (and a JWT, see the next chapter). Otherwise `401 "Invalid credentials"`, the same message for a wrong email or a wrong password.

</details>

> [!TIP]
> On login failure, answer **"Invalid credentials"** whether the email or the password was wrong. Saying *"email not found"* tells attackers which emails are registered.

## Benefits of Encrypting Passwords

### 1. Enhanced Security
- Passwords are stored as hashed strings, reducing the risk of sensitive information being exposed in case of a database breach.

### 2. Compliance
- Password hashing complies with security standards and regulations (e.g., GDPR, HIPAA) that mandate secure handling of user data.

> [!NOTE]
> GDPR and HIPAA require "appropriate" protection of personal data. They don't name bcrypt or hashing specifically, but hashing passwords is the baseline any security review expects. Hashing alone doesn't make an app compliant.


### 3. Trustworthiness
- Protecting user credentials builds trust and ensures users feel confident in the platform’s security.

---

## Conclusion
By implementing input validation and password encryption, the DevTinder app ensures that sensitive user data is handled securely. Utilizing robust libraries like `bcryptjs` and `validator` minimizes risks and aligns with best practices for modern web application security.
