# Databse, Schema & Models | Mongoose

## Code Demonstration Link

* [DevTinder Backend Repository](https://github.com/akshadjaiswal/devTinder-backend)

## 1. Database Connection
This guide demonstrates how to connect to MongoDB directly using a connection string URL without using a `.env` file. This setup is convenient for testing but is not secure for production as it exposes sensitive information.

### 1. Install Mongoose
Make sure Mongoose is installed in your project:
```bash
npm install mongoose
```

### 2. Database Connection code:

```javascript
const mongoose = require('mongoose');
const express = require('express');
const app = express();
const PORT = 3000;

// MongoDB connection string URL
const databaseUrl = 'mongodb+srv://<username>:<password>@cluster0.mongodb.net/myDatabase?retryWrites=true&w=majority';

// Connect to MongoDB using Mongoose
mongoose.connect(databaseUrl, {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
  .then(() => {
    console.log('Connected to MongoDB');
    // Start the server only after database connection is successful
    app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('Database connection error:', err);
  });
```

*`Important Note: Always ensure that the database connection is established before starting the server. This setup is best for development or testing but not for production, as it can expose credentials.`*

> [!CAUTION]
> **`useNewUrlParser` and `useUnifiedTopology` now break the connection**
>
> These options were needed in Mongoose 5. In Mongoose 6–8 they do nothing (newer drivers just print a deprecation warning). In **Mongoose 9** (the current version) passing them makes `mongoose.connect()` **fail**:
>
> `MongoParseError: options usenewurlparser, useunifiedtopology are not supported`
>
> Just drop them, and read the URL from an environment variable instead of hardcoding credentials:
>
> ```javascript
> // .env  ->  MONGODB_URI=mongodb+srv://user:pass@cluster0.xxxx.mongodb.net/devTinder
> require("dotenv").config();          // or: node --env-file=.env app.js (Node 20.6+)
> await mongoose.connect(process.env.MONGODB_URI);
> ```
>
> Add `.env` to `.gitignore` so the password never reaches GitHub.


## 2. Database Schema in Mongoose

A **schema** in Mongoose defines the structure of documents in a MongoDB collection, including fields, data types, and validation. Using schemas allows for structured data models, making it easier to handle data validation and consistency within MongoDB.

### What is a Database Schema?
- A Mongoose schema outlines the fields and their types for a document in a MongoDB collection.
- Schemas allow you to apply constraints, set defaults, and define validation rules for each field.
- Mongoose schemas enable structured, schema-driven data handling similar to traditional SQL databases.

### Example: Creating a User Schema

Below is an example of defining a simple user schema using Mongoose:

```javascript
const mongoose = require('mongoose');

// Define the User schema
const userSchema = new mongoose.Schema({
  firstname: { type: String, required: true },
  lastname: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  age: { type: Number, min: 0 },
  gender: { type: String, enum: ['Male', 'Female', 'Other'] }
});

// Create a User model from the schema
const User = mongoose.model('User', userSchema);

module.exports = User;
```

## 3. Saving a Document with a Schema in Mongoose

Once a schema is defined in Mongoose, you can create and save documents to MongoDB based on that schema. Mongoose provides a straightforward way to add documents with its `.save()` method, ensuring the data adheres to the schema’s structure and validation rules.

### Example Schema: User Schema
First, define a simple `User` schema to structure the user documents:

```javascript
const mongoose = require('mongoose');
const User = require('./models/User'); // Adjust the path to where your User model is defined

// Connect to MongoDB (replace with your connection string)
mongoose.connect('mongodb+srv://<username>:<password>@cluster0.mongodb.net/myDatabase', {
  useNewUrlParser: true,
  useUnifiedTopology: true
})
  .then(() => {
    console.log('Connected to MongoDB');
    
    // Create an instance of the User model
    const user = new User({
      firstname: 'Akshad',
      lastname: 'Jaiswal',
      email: 'Akshad@example.com',
      age: 22,
      gender: 'Male'
    });

    // Save the document to the database
    return user.save();
  })
  .then(doc => console.log('Document inserted:', doc))
  .catch(err => console.error('Error:', err))
  .finally(() => mongoose.disconnect());

```

## 3. Automatic Fields Added by MongoDB

MongoDB automatically adds certain fields to documents within collections. Understanding these fields is crucial for effective data management. This document outlines the two key automatic fields: `_id` and `__v`.

### 1. `_id` Field

### Description
The `_id` field is a unique identifier for each document in a MongoDB collection. It serves as the primary key for the document.

### Characteristics
- **Type**: `ObjectId`
- **Uniqueness**: Each document must have a unique `_id` value. If you attempt to insert a document with a duplicate `_id`, MongoDB will return an error.
- **Auto-generated**: If not provided, MongoDB generates this field automatically when a document is created.

> [!NOTE]
> **Clarification: the `_id` is usually created by your app, not the server**
>
> When you call `new User({...})` or `insertOne`, **Mongoose / the MongoDB driver** creates the `ObjectId` on the client side, before anything is sent. That's why `user._id` exists before you call `save()`. An ObjectId encodes a **timestamp** (first 4 bytes), so `user._id.getTimestamp()` tells you when it was created.


### Example
```json
{
  "_id": ObjectId("60d5b6f0d89a3c52a8d7c331"),
  "name": "John Doe"
}
```
## Understanding the `__v` Field in MongoDB

The `__v` field is an automatic field added by **Mongoose** (not MongoDB itself) to manage document versions. This README provides a detailed overview of the `__v` field, including its purpose, characteristics, and examples.

### 2. __v Field 

The `__v` field is used to track the version of a document in a MongoDB collection. It helps manage concurrent updates and prevents overwriting changes made by other operations.

## Characteristics

- **Type**: `Number`
- **Purpose**: The primary purpose of the `__v` field is to implement versioning for documents in Mongoose. It allows Mongoose to maintain the integrity of data during updates.
- **Auto-incremented**: Each time a document is updated, the `__v` field increments automatically. This ensures that Mongoose can identify the version of the document and handle any conflicts that arise from concurrent updates.

> [!WARNING]
> **Correction: `__v` does not go up on every update**
>
> - `__v` is added by **Mongoose**, not by MongoDB. Plain `mongodb` driver inserts don't have it.
> - It only increments when you `save()` a document after changing an **array** in a way that could clash with someone else's change (removing items, reordering, replacing by position). Changing a normal field like `firstName` and saving leaves `__v` at `0`.
> - `updateOne`, `findByIdAndUpdate` and other query-style updates **never** touch `__v`.
>
> If you want "reject my save if someone else changed this document since I loaded it" for **every** field, turn on `optimisticConcurrency: true` in the schema options.


## Example

### Document Structure

When you create a document in a MongoDB collection using Mongoose, the `__v` field is added automatically. Here's an example of a document with the `__v` field:

```json
{
  "_id": ObjectId("60d5b6f0d89a3c52a8d7c331"),
  "name": "John Doe",
  "__v": 0
}
```


## From schema to stored document

```mermaid
flowchart LR
    S["new mongoose.Schema({...})<br/>fields, types, rules"] --> M["mongoose.model('User', schema)<br/>Model = class for the 'users' collection"]
    M --> D["new User({...})<br/>document in memory,<br/>_id already created"]
    D --> V{"save():<br/>validation passes?"}
    V -- "no" --> ERR(["ValidationError"])
    V -- "yes" --> DB[("MongoDB<br/>users collection<br/>{_id, ..., __v: 0}")]
```

<details>
<summary><b>Walkthrough:</b> From schema to a saved document</summary>

1. **Schema.** `new mongoose.Schema({...})` describes the **shape** of a document: field names, types, defaults and rules like `required` or `minLength`. MongoDB itself doesn't enforce this; Mongoose does, in your app.
2. **Model.** `mongoose.model('User', schema)` creates a **class** tied to the `users` collection. Queries like `User.find()` live on the model.
3. **Document.** `new User({...})` creates an **instance in memory**. Mongoose already generates the `_id` here, before anything goes to the database, and casts values to the schema types (for example `"22"` becomes `22` for a Number).
4. **`save()` validates first.** Mongoose checks every rule in the schema. Nothing is sent to MongoDB until validation passes.
5. **Invalid → `ValidationError`.** The promise rejects with details for each failing field. Catch it and return a `400` to the client.
6. **Valid → stored.** The document is written to the `users` collection with its `_id` and `__v: 0` (Mongoose's version key).

</details>

> [!NOTE]
> Mongoose turns the model name `'User'` into the collection name **`users`** (lowercase + plural). That's why you see `users` in Compass, not `User`.
