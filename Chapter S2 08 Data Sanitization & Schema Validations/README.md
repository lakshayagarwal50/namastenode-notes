# DevTinder Project - Data Sanitization and Schema Validations in Mongoose

## Code Demonstration Link

* [DevTinder Backend Repository](https://github.com/akshadjaiswal/devTinder-backend)

## Overview
In today's learning, I explored data sanitization and schema validation features in Mongoose. These features help enforce data integrity, improve data consistency, and add extra layers of validation to ensure that the data saved in MongoDB adheres to specific rules.

## Schema Types in Mongoose
Mongoose provides various schema types and properties that can be used to enforce data validation and sanitization. Key properties include:

> [!NOTE]
> **Reading the snippets below**
>
> The `` ` `` backticks inside the code blocks are only there to **highlight** the option being discussed. They are not valid JavaScript, so remove them if you copy the code. For example, `` `required: true,` `` should be just `required: true,`.


### 1. `required`
- Ensures that a field must be provided before a document is saved.
```javascript
firstName: {
        type: String,
        `required: true,`
        minLength: 3,
        maxLenght: 50
    }
```

### 2. `unique`
- Specifies that the value in the field must be unique across the collection.

> [!WARNING]
> **Correction: `unique` is not a validator**
>
> `unique: true` doesn't check anything in Mongoose. It tells Mongoose to **create a unique index** in MongoDB, and the **database** rejects duplicates with an `E11000 duplicate key error`, not a Mongoose `ValidationError`. Consequences:
>
> - If the collection **already has duplicates**, the index can't be built and duplicates keep getting in.
> - The index is created in the background when the app starts (`autoIndex`), so very early inserts can race it.
> - Your error handling has to catch `err.code === 11000` separately from validation errors.

```javascript
emailId: {
        type: String,
        lowercase: true,
        required: true,
       `unique: true,`
        trim: true
    }
```

### 3. `default`
- Sets a default value for a field if no value is provided.
```javascript
about: {
        type: String,
        `default: "Dev is in search for someone here"`
    }
```

### 4. `lowercase`
- Converts the string value to lowercase before storing it in the database.
```javascript
emailId: {
        type: String,
        `lowercase: true,`
        required: true,
        unique: true,
        trim: true
    }
```

### 5. `trim`
- Removes leading and trailing whitespace from a string before saving it.
```javascript
emailId: {
        type: String,
        lowercase: true,
        required: true,
        unique: true,
       `trim: true`
   }


```

### 6. `minLength` and `maxLength`
- Ensures that the length of a string field falls within a specified range.

> [!CAUTION]
> **Bug: `maxLenght` is a typo, so there is no maximum length**
>
> The option is spelled **`maxLength`**. Mongoose **silently ignores** unknown options, so with `maxLenght: 50` a 5,000-character first name is accepted without any error. (Tested on Mongoose 9: `maxLength: 5` rejects `"abcdefgh"`, `maxLenght: 3` accepts it.) The same typo appears in the `required` example above.

```javascript
firstName: {
        type: String,
        required: true,
        `minLength: 3,`
        `maxLenght: 50`
    }
```

### 7. `min` and `max`
- Sets minimum and maximum values for numerical fields.
```javascript
age: {
        type: Number,
        required: true,
        `min: 18`
    }
```

### 8. `validate`
- Allows for custom validation logic to be applied to a field. This can include custom functions for more complex validation needs.
```javascript
gender: {
        type: String,
        required: true,
        trim: true,
       ` validate(value) {
            if (!["male", "female", "others"].includes(value)) {
                throw new Error("Not a valid gender (Male , Female and other)")
            }
        }`
    }
```

### 9. `timestamps`
- Automatically adds `createdAt` and `updatedAt` fields to the schema, tracking when the document was created and last modified.
```javascript
{
   `timestamps: true`
}
```

## Custom Validator Function
Custom validators can be used to enforce more complex validation logic. For example, a custom validator for the `age` field can ensure that only values meeting a specific condition are accepted.

> [!NOTE]
> **The text says `age` but the example shows `gender`**
>
> And for a fixed list of values, `enum` is simpler and gives a clean error message:
>
> ```javascript
> gender: {
>   type: String,
>   lowercase: true,   // "Male" is stored as "male"
>   enum: {
>     values: ["male", "female", "others"],
>     message: "{VALUE} is not a valid gender",
>   },
> },
> ```
>
> With the custom `validate()` version, `"Male"` (capital M) is **rejected**, because the check is case-sensitive and there's no `lowercase: true`.

```javascript
gender: {
        type: String,
        required: true,
        trim: true,
       `validate(value) {
            if (!["male", "female", "others"].includes(value)) {
                throw new Error("Not a valid gender (Male , Female and other)")
            }
        }`
    }
```


> [!IMPORTANT]
> **Validators only run on `save()` and `create()` by default**
>
> Everything in this chapter (`required`, `minLength`, `min`, `enum`, `validate`) is checked when you call `save()` or `create()`. It is **skipped** for `updateOne`, `updateMany` and `findByIdAndUpdate` unless you pass `{ runValidators: true }`. Even then, update validators only check the fields being updated, and `this` inside a custom validator is not the document.

## API-Level Validations

### PATCH API for Selected Field Updates
- **Field-Level Validation**: API-level validation ensures that only specific fields can be updated in a PATCH request. This limits changes to approved fields and improves security.
- **Selective Updates**: Enables users to update only allowed fields while maintaining the integrity of other data.

- **Benefits**:
  - Prevents unintended updates.
  - Minimizes errors by restricting updates to specified fields.
  - Enhances data security by controlling what data is modifiable.

  ```javascript
        const ALLOWED_UPDATES = [
            "photoURL",
            "about",
            "gender",
            "skills",
            "firstName",
            "lastName",
            "age"
        ];

        const isUpdateAllowed = Object.keys(data).every((k) => ALLOWED_UPDATES.includes(k));

        if (!isUpdateAllowed) {
            throw new Error("Update Not Allowed")
        }
  ```
## Conclusion
Schema validations and data sanitization in Mongoose provide powerful tools to maintain data quality and integrity. These features enable building robust applications by ensuring that only valid data is stored in the database, reducing the need for manual checks and potential data-related errors.

## Key Validation Methods in Validator.js
Now focus  on learning how to use the `validator.js` library for advanced data validation in the DevTinder app. Validator.js provides powerful and simple methods to validate user input fields, ensuring data accuracy and security.


### 1. **Validating Email IDs**
- **Method**: `isEmail`
- Ensures that the provided email address is in a valid format.
- Helps prevent invalid or malformed email addresses from being stored in the database.
```javascript
   validate(value) {
            if (!validator.isEmail(value)) {
                throw new Error("Invalid Email :" + value)
            }
        }
```

### 2. **Validating Photo URLs**
- **Method**: `isURL`
- Validates whether a string is a properly formatted URL.
- Useful for checking the validity of photo URLs uploaded by users.
```javascript
   validate(value) {
            if (!validator.isURL(value)) {
                throw new Error("Invalid URL :" + value)
            }
        }
```

### 3. **Validating Password Strength**
- **Method**: `isStrongPassword`
- Checks if the password meets specific criteria for strength, such as:
  - Minimum length.
  - Inclusion of uppercase and lowercase letters.
  - Numbers and special characters.
- Ensures that users create secure passwords to protect their accounts.
```javascript
   validate(value) {
            if (!validator.isStrongPassword(value)) {
                throw new Error("Enter a strong password :" + value)
            }
        }
```


> [!CAUTION]
> **Never put the password in an error message**
>
> `throw new Error("Enter a strong password :" + value)` copies the user's password into the error. That error is usually **logged** and often **sent back** in the API response (`res.send("ERROR: " + err.message)`), so plain-text passwords end up in log files. Say what is wrong, not what was typed:
>
> ```javascript
> if (!validator.isStrongPassword(value)) {
>   throw new Error("Password must be 8+ characters with upper, lower, number and symbol");
> }
> ```
>
> The same applies, to a lesser degree, to echoing emails in errors.

## Benefits of Using Validator.js
- **Improved Data Integrity**: Ensures only valid data is stored in the database.
- **Enhanced Security**: Prevents common vulnerabilities caused by invalid inputs.
- **Ease of Use**: Simple methods for complex validations reduce development time.
- **Standard Compliance**: Ensures data adheres to industry standards (e.g., email formatting, URL structure).

## Conclusion
Using `validator.js` enhances the robustness of input validation in the DevTinder app. It simplifies the process of ensuring data consistency and security, particularly for critical fields like email, photo URLs, and passwords.
