# Robo-advisor Orders API — Q&A

---

## Q1. What was your approach (thought process) to tackling this project?

**A:**

1. Read the requirements multiple times.
2. Broke the requirements into smaller blocks to understand them better.
3. Researched the business domain of the project.
4. Identified the entities.
5. Decided on the tech stack.
6. Wrote the points in my notebook and noted ambiguities, assumptions and logical challenges.
7. Set up the project with NestJS and started with the **order-splitter** module, a calculator that gives the order details before the order is executed.

> **Note:** User validation (whether a user exists), the auth module and order execution are mocked.

---

## Q2. What assumptions did you make?

**A:**

- This is an exchange/broker platform.
- A historic order is any request made to the order splitter or to order execution.
- Share quantities have a minimum of **2** and a maximum of **7** decimal places.
- Order execution is requested by a partner's user, and we have the rights/authority to execute the order.
- Amounts have **2** decimal places.

---

## Q3. What challenges did you face when creating your solution?

**A:**

- Working out how the order execution cases should behave.
- Understanding the requirements, as very little detail was shared.
- Deciding which library/tool to use for in-memory storage.
- Writing most of the order splitter code myself took too much time, so I decided to use Claude Code actively for coding and closing the gaps.

---

## Q4. If you were to migrate your code from its current standalone format to a fully functional production environment, what changes and controls would you put in place (e.g. security controls)?

**A:**

| Area | Change |
| --- | --- |
| **Requirements** | Get the complete requirements to plan the features better. |
| **Security** | Implement full authentication and authorisation. |
| **Database** | Use a real database such as PostgreSQL. |
| **Caching / storage** | Use a real Redis server instead of in-memory storage for historic orders and static stock information (name, symbol, code, etc.). |
| **Exchange integration** | Replace the mocks with real exchange APIs. |
| **Pricing** | Fetch real stock prices from a price API instead of taking them from the partner's request. |
| **User verification** | Verify whether the robo-advisor's users are also our users, and how our system is allowed to execute their orders. |
| **Multi-tenancy** | Support multiple partners. The POC supports a single tenant. |
| **Team / delivery** | Depending on team size, split the work into modules and assign them so it gets done faster. |

---

## Q5. If you've used LLMs to solve the challenge, describe how and where you used them and how they helped. Provide specific examples and details.

**A:** I used **Claude Code**.

**How I used it:**

- **Architecture first, then delegation:** I wrote the order splitter myself and set the architecture and directory structure the project should follow. I then had Claude Code write the order execution logic and its supporting files, using the order splitter as the example.
- **Gap analysis:** I analysed the gaps and missing pieces in the order splitter with the LLM and fixed them step by step, verifying each change.
- **Validation in DTOs:** I planned for most validation to happen in the DTOs, before any service code runs.
  - *Example:* I asked the LLM to validate that the share percentages add up in the DTO itself instead of in the service file.
- **Testing:** I used the LLM to write the test cases and prompted it to cover specific scenarios, then confirmed they were covered.
- **Auth:** I implemented basic API-key auth for partners and admins.
- **Docker:** I dockerized the app with the LLM.
- **Plan before code:** I planned each change before implementing it with Claude Code.
