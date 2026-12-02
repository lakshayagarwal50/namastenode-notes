# Microservices vs Monolith - How to build a project

# Software Project Development in the Industry

## Waterfall Model Overview
The Waterfall Model is a sequential software development process that consists of a series of steps. Each step must be completed before moving on to the next. This model is one of the traditional approaches used in the software industry for project development.

### Steps in the Waterfall Model

1. **Requirement**
   - Gather and analyze all project requirements.
   - Document the functional and non-functional requirements.
   - Stakeholders provide input to ensure a clear understanding of the project's needs.
   - **Roles Involved**: Business Analysts, Project Managers, Stakeholders, Product Owners

2. **Design**
   - Create a system and software design based on the requirements.
   - Architectural design: High-level system structure.
   - Detailed design: Specifies how each component will work.
   - **Roles Involved**: Solution Architects, UX/UI Designers, System Designers, Technical Leads

3. **Development**
   - Actual coding of the software begins based on the design documents.
   - Development teams implement functionalities and integrate different modules.
   - **Roles Involved**: Software Developers, Backend/Frontend Developers, Database Administrators, DevOps Engineers

4. **Testing**
   - Perform testing to identify defects and bugs.
   - Different testing methods include unit testing, integration testing, system testing, and acceptance testing.
   - **Roles Involved**: Quality Assurance (QA) Engineers, Testers, Test Leads, Automation Engineers

5. **Deployment**
   - Once testing is successful, the software is deployed to a live environment.
   - The deployment phase includes user training and system configuration.
   - **Roles Involved**: DevOps Engineers, System Administrators, Release Managers, IT Support

6. **Maintenance**
   - Ongoing support for the software post-deployment.
   - Fixing any issues that arise and implementing necessary updates or enhancements.
   - **Roles Involved**: Support Engineers, Maintenance Team, Developers, IT Support, Customer Support

# Project Building Strategies

## Overview
There are two main architectural approaches to building software projects: Monolith and Microservices. Each has its own characteristics, advantages, and challenges. Understanding the parameters that differentiate these architectures is essential for selecting the right approach for a given project.

### 1. Monolith Architecture
- A single unified codebase where all components are interconnected.
- Easier to deploy since the entire application is packaged and released as a single unit.
- Suitable for smaller projects or applications with tightly coupled components.

### 2. Microservices Architecture
- A distributed system where different functionalities are separated into individual services.
- Each service can be developed, deployed, and scaled independently.
- Ideal for large, complex projects where different teams handle different services.

## Comparison Parameters

| Parameter           | Monolith Architecture                                          | Microservices Architecture                                    |
|---------------------|----------------------------------------------------------------|---------------------------------------------------------------|
| **Development Speed** | Faster for small projects; a single codebase is easy to manage. | May be slower initially due to service setup and communication.|
| **Code Repo**         | Single code repository for the entire project.                | Multiple repositories for individual services.                 |
| **Scalability**       | Limited to scaling the entire application.                    | Fine-grained scaling; each service can be scaled independently.|
| **Tech Stack**        | Typically a unified stack across the project.                 | Allows different tech stacks for different services.           |
| **Infra Cost**        | Lower for small projects with simpler requirements.           | Higher due to separate services and infrastructure overhead.   |
| **Complexity**        | Simpler for smaller projects but grows complex with size.     | Higher complexity due to distributed nature and inter-service communication. |
| **Fault Isolation**   | Failures can affect the entire application.                   | Better fault isolation; issues in one service do not impact others.|
| **Testing**           | Easier to perform end-to-end testing in a single environment.  | Requires testing multiple independent services and integration.|
| **Ownership**         | Centralized; a single team usually manages the entire application. | Distributed; different teams can own different services.       |
| **Maintenance**       | Easier for small projects but harder as the project grows.    | More manageable for large projects with well-defined services. |
| **Revamps**           | Difficult to change or refactor large monoliths.              | Easier to revamp individual services without affecting others. |
| **Debugging**         | Easier in a single codebase but can be challenging for large apps. | More difficult due to distributed logging and monitoring.      |
| **Developer Experience** | Easier for small teams working on a single codebase.        | Better for large teams as they can work independently on different services.|


> [!NOTE]
> **Clarifications on the comparison table**
>
> - **Code repo:** microservices don't *require* multiple repositories. Many companies (Google, Uber, Nx/Turborepo users) keep all services in one **monorepo**. "Many repos" is common, not a rule.
> - **Fault isolation:** "issues in one service do not impact others" is the goal, not a guarantee. If the *payments* service is slow and the *checkout* service waits for it without a timeout, checkout goes down too (a **cascading failure**). You get isolation only with timeouts, retries, circuit breakers and queues.
> - **Debugging:** in a monolith one stack trace shows the whole request. With microservices you need **distributed tracing** (for example OpenTelemetry) to follow one request across services.

### The two shapes side by side

```mermaid
flowchart LR
    subgraph Mono["Monolith: one deployable"]
        direction TB
        U1["Users module"] --- P1["Payments module"] --- N1["Notifications module"]
        P1 --- DB1[("One database")]
    end
    subgraph Micro["Microservices: many deployables"]
        direction TB
        GW["API gateway"] --> U2["Users service"]
        GW --> P2["Payments service"]
        P2 -- "event" --> Q[["Message queue"]]
        Q --> N2["Notifications service"]
        U2 --- DB2[("Users DB")]
        P2 --- DB3[("Payments DB")]
    end
    C1(["Client"]) --> Mono
    C2(["Client"]) --> GW
```

<details>
<summary><b>Walkthrough:</b> Monolith vs. microservices: how a request travels</summary>

1. **Monolith (left).** Users, Payments and Notifications are **modules inside one application**. They call each other with normal function calls, which are fast and simple.
2. **One database.** All modules share one database, so a single transaction can update users and payments together.
3. **One deploy.** Any change, however small, means redeploying the whole app. Scaling means running more copies of the **whole** app.
4. **Microservices (right).** Each service is a **separate application** with its own codebase, deploys and usually **its own database**. The client calls an **API gateway**, which routes the request to the right service.
5. **Services communicate over the network.** Instead of a function call, Payments publishes an **event** ("payment succeeded") to a **message queue**. Notifications reads it whenever it's ready. If Notifications is down, the event waits in the queue instead of failing the payment.
6. **The trade-off.** You can scale and deploy each service independently, but every arrow is now a network call that can be slow or fail. You need timeouts, retries, monitoring and tracing, which a monolith doesn't need.

</details>

## Conclusion
Choosing between Monolith and Microservices depends on project size, team structure, and specific requirements. Monolith architecture is simpler for smaller projects, while Microservices offer greater flexibility and scalability for larger, complex projects.
