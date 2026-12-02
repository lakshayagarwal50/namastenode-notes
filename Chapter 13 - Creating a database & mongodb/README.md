# Creating a database & mongodb

## MongoDB Setup and Connection Guide

This guide walks you through the steps to create a MongoDB Atlas cluster, set up a user, retrieve the connection string, and connect the database using MongoDB Compass.

## 1. Creating a MongoDB Atlas Account and Setting up a Cluster

### Step 1: Go to MongoDB Website
1. Visit the [MongoDB Atlas website](https://www.mongodb.com/cloud/atlas).
2. Sign up or log in if you already have an account.

### Step 2: Create a Free M0 Cluster
1. After signing in, go to the **Atlas** dashboard.
2. Click on the **Create a New Cluster** button.
3. Choose a free tier by selecting the **M0 Sandbox** cluster.
4. Choose a cloud provider (AWS, Google Cloud, or Azure) and a region (select a region close to your location for optimal performance).
5. Click **Create Cluster**.

> This process may take a few minutes. MongoDB will notify you once the cluster is ready.

## 2. Creating a Database User

### Step 3: Set Up a Database User
1. After the cluster is created, you will need to set up a user to access the database.
2. Navigate to the **Database Access** tab on the left side of the Atlas dashboard.
3. Click **Add New Database User**.
4. Enter a username and password for the new user. Keep these credentials secure, as you will need them to connect to the database.
5. Choose **Read and write to any database** as the role.
6. Click **Add User**.

## 3. Setting Network Access

### Step 4: Configure Network Access
1. Navigate to the **Network Access** tab.
2. Click **Add IP Address**.
3. Select **Allow access from anywhere** if you want to access your database from any IP address, or add your specific IP address.

> [!CAUTION]
> **"Allow access from anywhere" (`0.0.0.0/0`) is for learning only**
>
> It means anyone on the internet who has (or guesses) your username and password can reach your database. For real projects, allow only your own IP and your server's IP, and use a long random password.

4. Click **Confirm**.

## 4. Getting the Connection String

### Step 5: Retrieve the Connection String

> [!NOTE]
> **Atlas screens change often**
>
> MongoDB renames buttons regularly ("Clusters" is now "Database" / "Clusters" in the left menu, "Connect your application" is now "Drivers", the free tier is now just called **M0 / Free**). The steps are the same; look for the closest matching label.

1. Go to the **Clusters** tab on the left side.
2. Click on **Connect** next to your cluster.
3. Choose **Connect your application**.
4. Copy the connection string that looks something like this:
   ```bash
   mongodb+srv://<username>:<password>@cluster0.mongodb.net/<dbname>?retryWrites=true&w=majority
   ```

- Replace `<username>` and `<password>` with the credentials of the user you created.
- Replace `<dbname>` with the name of the database you want to connect to.

## 5. Installing and Connecting MongoDB Compass

### Step 6: Install MongoDB Compass
1. Download and install [MongoDB Compass](https://www.mongodb.com/products/compass).
2. Once installed, open MongoDB Compass.

### Step 7: Connect to Your Cluster
1. In MongoDB Compass, you will be prompted to enter the connection string.
2. Paste the connection string you copied earlier from MongoDB Atlas.
3. Replace `<password>` with the password of the user you created.
4. Click **Connect**.

You should now be successfully connected to your MongoDB cluster and able to manage your database locally using MongoDB Compass.

## 6. Verifying Connection

### Step 8: Check Connection in MongoDB Compass
1. Once connected, MongoDB Compass will show a list of your databases in the cluster.
2. Click on your database to manage collections, documents, and perform queries.
3. You can create new databases or collections using the **New Database** button.

## 7. Creating and Managing Databases (Optional)

### Step 9: Create a New Database
1. After connecting, click on the **Databases** tab in MongoDB Compass.
2. Click **Create Database**.
3. Enter a **Database Name** and **Collection Name** for your new collection (table).
4. Click **Create Database** to create a new database and collection in your MongoDB cluster.

### Step 10: Managing Collections
1. Once inside a database, you can add, delete, or update documents (records) inside a collection.
2. To add a document, click **Insert Document**.
3. Add your data in JSON format and click **Insert**.

## 8. Troubleshooting

### Step 11: Handling Connection Issues
- **Whitelist IP Address**: Ensure that your current IP address is whitelisted in **Network Access** settings in MongoDB Atlas.
- **User Authentication**: Make sure the correct username and password are used in the connection string.
- **Connection Timeout**: Check your internet connection or cluster region if the connection is timing out.

### Step 12: Resetting MongoDB Compass Configuration (if needed)
1. If you face persistent connection issues, try resetting MongoDB Compass settings.
2. Go to **Settings** → **Reset Compass** to return to the default configuration.

## Conclusion

By following this guide, you have successfully:
- Installed MongoDB Compass.
- Connected it to your MongoDB Atlas cluster.
- Verified the connection and managed databases.
- Handled basic troubleshooting issues.

Now, you are ready to start working with MongoDB locally or integrate it into your applications.

# Database Connection and MongoDB CRUD Operations Overview

This document covers how to connect to a MongoDB server and perform CRUD (Create, Read, Update, Delete) operations using the MongoDB Node.js library.

## 1. Connecting to the Database Server 
To connect to a MongoDB, first install the MongoDB Node.js driver:
```bash
npm install mongodb
```

Database Connection
```
const { MongoClient } = require('mongodb');
// Connection URL
const url = 'mongodb://localhost:27017';
const client = new MongoClient(url);

// Database Name
const dbName = 'Namaste-Nodejs';

async function main() {
  await client.connect();
  console.log('Connected successfully to server');
  const db = client.db(dbName);
  const collection = db.collection('User');

  return 'done.';
}
main()
  .then(console.log)
  .catch(console.error)
  .finally(() => client.close());
```

## 2. Introduction to CRUD

CRUD operations are fundamental to interacting with databases. Each operation corresponds to a specific action that can be performed on data stored in the database. Here’s a brief overview of each operation:

### 1.1 Create

- **Definition**: The Create operation adds new documents to a MongoDB collection.
- **Purpose**: Used to insert new records or entries into a database.
- **Example Use Cases**: Adding a new user profile, creating a new product listing, or recording a new transaction.
```
const  data  = {
firstname:  "Akshad",
lastname:  "Jaiswal",
city:  "Pune",
phoneNumber:  "88526587",
}
//Create
const insertData = await collection.insertMany([data])
console.log("data inserted = ", insertData)
```

### 1.2 Read

- **Definition**: The Read operation retrieves documents from a MongoDB collection.
- **Purpose**: Used to query and obtain data stored in the database.
- **Example Use Cases**: Fetching user details, listing products, or generating reports based on stored data.
```
//Read
const  findData  =  await  collection.find({}).toArray();
console.log("All data :", findData)
```

### 1.3 Update

- **Definition**: The Update operation modifies existing documents in a MongoDB collection.
- **Purpose**: Used to change the values of specific fields in existing documents.
- **Example Use Cases**: Updating user information (like email or password), changing the status of an order, or modifying product details.
```
// Update
const updateData = await collection.updateOne({ _id: new ObjectId('67066d6a3be8f41630d5dae4') }, { $set: { firstname: "Mint" } })
console.log("Updated document ", updateData)
```

### 1.4 Delete

- **Definition**: The Delete operation removes documents from a MongoDB collection.
- **Purpose**: Used to permanently delete records that are no longer needed.
- **Example Use Cases**: Deleting a user account, removing a product that is out of stock, or purging outdated transaction records.
```
//delete
const deletedata = await collection.deleteOne({ _id: new ObjectId('670668562c6bd11e25050c13') })
console.log("deleted data=>", deletedata)
```


> [!CAUTION]
> **These snippets won't run as written**
>
> 1. `ObjectId` is used but never imported, which gives `ReferenceError: ObjectId is not defined`. Import it: `const { MongoClient, ObjectId } = require('mongodb');`
> 2. Each snippet uses `await` at the top level of a CommonJS file, which is a `SyntaxError`. They must go **inside** the `async function main()` from section 1.
> 3. For one document, `insertOne(data)` is the clearer choice than `insertMany([data])`.
>
> A complete, runnable version:

```javascript
const { MongoClient, ObjectId } = require("mongodb");

const client = new MongoClient("mongodb://localhost:27017");

async function main() {
  await client.connect();
  const collection = client.db("Namaste-Nodejs").collection("User");

  // Create
  const { insertedId } = await collection.insertOne({
    firstname: "Akshad",
    lastname: "Jaiswal",
    city: "Pune",
  });

  // Read
  console.log(await collection.find({}).toArray());

  // Update
  await collection.updateOne(
    { _id: new ObjectId(insertedId) },
    { $set: { firstname: "Mint" } }
  );

  // Delete
  await collection.deleteOne({ _id: insertedId });
}

main()
  .catch(console.error)
  .finally(() => client.close());
```

### Where each piece runs

```mermaid
sequenceDiagram
    participant App as Your Node.js script
    participant Drv as mongodb driver
    participant DB as MongoDB server / Atlas
    App->>Drv: client.connect()
    Drv->>DB: TCP + TLS + authenticate
    App->>Drv: collection.insertOne(doc)
    Drv->>DB: insert command (BSON)
    DB-->>Drv: { acknowledged, insertedId }
    Drv-->>App: Promise resolves
    App->>Drv: client.close()
```

<details>
<summary><b>Walkthrough:</b> From your script to MongoDB and back</summary>

1. **Arrow 1: `client.connect()`.** Your code asks the **driver** (the `mongodb` package) to connect. The driver handles all networking; your code only calls functions.
2. **Arrow 2: connect, encrypt, log in.** The driver opens a TCP connection, sets up **TLS** encryption (always on for Atlas) and **authenticates** with the username and password from the connection string. It also keeps a **pool** of connections for reuse.
3. **Arrow 3: `insertOne(doc)`.** You pass a plain JavaScript object.
4. **Arrow 4: BSON over the wire.** The driver converts the object to **BSON** (binary JSON, which supports types JSON lacks, like `ObjectId` and `Date`) and sends an insert command to the server.
5. **Arrows 5–6: acknowledgment.** MongoDB writes the document and replies with `{ acknowledged: true, insertedId }`. The driver resolves your **Promise** with that result, which is why you `await` every operation.
6. **Arrow 7: `client.close()`.** Closes the pooled connections. In a **server** app you connect once at startup and keep the client open. In a one-off script like this, you close it so Node can exit.

</details>

## 3. Summary of CRUD Operations

| Operation | Description                                        | Example Use Case                       |
|-----------|----------------------------------------------------|---------------------------------------|
| Create    | Adds new documents to a collection                 | Adding a new user profile             |
| Read      | Retrieves documents from a collection               | Fetching user details                  |
| Update    | Modifies existing documents in a collection         | Updating user information              |
| Delete    | Removes documents from a collection                 | Deleting a user account                |

## 4. Conclusion

Understanding CRUD operations is essential for effectively managing data in a MongoDB database. These operations enable users to create, retrieve, modify, and delete records, allowing for comprehensive data manipulation and management. Mastery of these operations forms the foundation for building applications that rely on database interactions.
