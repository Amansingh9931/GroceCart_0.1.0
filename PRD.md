# GroceCart Product Requirements Document (PRD)

## 1. Product Overview

GroceCart is a grocery delivery and commerce platform that allows customers to browse products, add them to a cart, place orders, and receive deliveries. The platform supports customer, admin, delivery agent, dark-store manager, and dark-store employee roles. It is designed as a full-stack web application with a React frontend and Express/MongoDB backend.

The product aims to provide a streamlined online grocery shopping experience similar to quick-commerce platforms, while also supporting operations and fulfillment workflows.

---

## 2. Problem Statement

Many users want a convenient way to order groceries online without visiting a physical store. At the same time, store operators need tools to manage inventory, view customers, monitor orders, and coordinate delivery agents effectively.

The current market gap is an integrated system that combines:

- product catalog browsing
- cart and checkout flow
- order management
- role-based access for admin and delivery partners
- real-time delivery coordination

GroceCart addresses this by combining shopping, operations, and logistics in a single platform.

---

## 3. Product Vision

To build a reliable and scalable grocery delivery experience that makes everyday shopping faster, more transparent, and easier for both customers and operators.

---

## 4. Goals

### Business Goals

- Increase online grocery order volume
- Reduce manual order management overhead
- Improve delivery efficiency and completion rates
- Manage inventory and user roles centrally
- Create a clear operational dashboard for admin and delivery teams

### User Goals

- Customers should be able to buy groceries quickly and confidently
- Admins should be able to manage products, users, and orders efficiently
- Delivery agents should be able to accept and complete deliveries without confusion

---

## 5. Target Users

### 5.1 Customer / Shopper

A user who browses products, adds items to cart, places an order, and tracks delivery status.

Primary needs:

- simple product discovery
- clear pricing and cart totals
- order placement without friction
- delivery status visibility
- profile and address management

### 5.2 Admin

A store or operations manager responsible for inventory, user management, and order oversight.

Primary needs:

- product creation and editing
- category management
- user and delivery agent monitoring
- order visibility and operational control

### 5.3 Delivery Agent

A fulfillment partner who accepts pending orders, delivers them, and updates delivery status.

Primary needs:

- list of available orders
- ability to accept a delivery
- active delivery management
- delivery completion and earnings tracking

### 5.4 Dark-Store Manager

A store operations manager responsible for one dark store, its employees, inventory, incoming orders, and packing performance.

Primary needs:

- monitor all orders assigned to the store
- manage store inventory and stock thresholds
- assign or reassign orders to packing employees
- monitor packing progress and exceptions
- manage employee availability and access
- view store-level operational metrics

### 5.5 Dark-Store Employee / Packer

A store employee who receives assigned orders, collects the ordered products, packs them, and hands them over for delivery.

Primary needs:

- view assigned packing tasks
- scan or select products while picking
- record substitutions or shortages
- mark individual items and the full order as packed
- report packing exceptions
- hand over the completed order to a delivery agent

---

## 5.6 Dark-Store Operations Extension

### 5.6.1 Product Goal

Add a two-role dark-store fulfillment layer between customer checkout and delivery-agent pickup. The dark-store manager controls store operations, while dark-store employees perform the physical picking and packing workflow.

The extension must preserve the existing customer, admin, and delivery-agent flows.

### 5.6.2 Proposed Roles

| Role | Internal role value | Responsibility |
| --- | --- | --- |
| Dark-store manager | `darkStoreManager` | Manage one store, employees, inventory, order assignment, and store metrics |
| Dark-store employee / packer | `darkStoreEmployee` | Pick, pack, and hand over assigned orders |

Roles must remain separate from the existing `admin` role. A manager must not automatically receive global admin permissions.

### 5.6.3 Dark-Store Manager Features

- authenticate into a manager-only dashboard
- view store details, opening status, and assigned orders
- view order queues grouped by Pending Packing, Assigned, Picking, Packed, and Exception
- assign an order to an available employee
- reassign an order when an employee is unavailable
- view employee availability and current workload
- create, deactivate, or re-enable employee accounts
- view stock levels, low-stock products, and unavailable products
- update inventory quantities and stock thresholds
- accept or reject packing exceptions such as shortages and substitutions
- review item-level packing progress
- mark an order ready for delivery handover
- view store metrics such as orders packed, average packing time, exception rate, and employee productivity
- receive alerts for overdue, unassigned, or exception orders

### 5.6.4 Dark-Store Employee / Packer Features

- authenticate into a packer-only dashboard
- view assigned orders in priority and due-time order
- open an order and view each item, quantity, location/bin, and substitute rules
- mark items as picked or packed
- scan a product barcode or search by product name when scanning is unavailable
- record a shortage, damaged item, incorrect item, or substitution request
- add packing notes and reason codes
- mark the complete order as packed
- print or display a packing label
- confirm handover to a delivery agent
- view personal task history and packing statistics

### 5.6.5 Required Order Lifecycle

The existing customer delivery lifecycle must be extended without breaking existing status values:

```text
Pending
→ Store Assigned
→ Packing Assigned
→ Picking
→ Packed
→ Ready for Handover
→ Accepted by Delivery Agent
→ Out for Delivery
→ Delivered
```

Exception states:

```text
Packing Exception
Cancelled
```

Rules:

- a customer order remains `Pending` until a dark store accepts it
- only a manager or store automation can assign a store
- only an assigned employee can update their own packing task
- an order cannot become `Packed` unless every required item is packed or explicitly resolved
- a packed order cannot be handed to delivery until a manager or authorized system action confirms readiness
- delivery-agent acceptance must occur only after the order is ready for handover
- cancellation and exception transitions require a reason and audit history

### 5.6.6 System Design

#### Role and Authentication Design

- add `darkStoreManager` and `darkStoreEmployee` to the user role enum
- store the dark store identifier on the user record
- use one JWT authentication flow with role and store identifiers in the token or a server-side session lookup
- protect APIs with role middleware and store-scoping middleware
- prevent a manager or employee from accessing another store's data
- keep global admin access separate from store-manager access

#### Data Model Additions

Add a `DarkStore` model:

- `name`
- `code`
- `address`
- `location` or coordinates
- `status` (`active`, `inactive`)
- `openingHours`
- `serviceRadius`
- `managerIds`
- `employeeIds`
- `createdAt`, `updatedAt`

Add or extend user fields:

- `role`
- `darkStoreId`
- `employeeCode`
- `availability` (`available`, `busy`, `offline`)
- `activeTaskCount`

Add a `FulfillmentTask` model:

- `orderId`
- `darkStoreId`
- `assignedEmployeeId`
- `status`
- `priority`
- `dueAt`
- `startedAt`
- `packedAt`
- `handoverAt`
- `exceptionReason`
- `createdAt`, `updatedAt`

Add item-level packing records:

- `orderItemId`
- `productId`
- `requestedQuantity`
- `pickedQuantity`
- `packedQuantity`
- `status` (`pending`, `picked`, `packed`, `short`, `substituted`, `damaged`)
- `substituteProductId`
- `reasonCode`
- `notes`
- `pickedBy`
- `packedBy`

Extend the order model:

- `darkStoreId`
- `fulfillmentTaskId`
- `storeAssignedAt`
- `packingAssignedAt`
- `packingStartedAt`
- `packedAt`
- `readyForHandoverAt`
- `handoverAt`
- `packingException`

#### API Groups

Add:

| Prefix | Responsibility |
| --- | --- |
| `/api/dark-store` | Store profile, status, metrics, and manager operations |
| `/api/dark-store/employee` | Employee profile, availability, and task access |
| `/api/fulfillment` | Task assignment, item progress, exceptions, packing, and handover |
| `/api/inventory` | Store inventory quantities, thresholds, and availability |

Example endpoints:

```text
GET    /api/dark-store/orders
POST   /api/dark-store/orders/:orderId/assign
POST   /api/dark-store/orders/:orderId/reassign
GET    /api/dark-store/employees
POST   /api/dark-store/employees
PATCH  /api/dark-store/employees/:id/status
GET    /api/fulfillment/tasks
GET    /api/fulfillment/tasks/:taskId
PATCH  /api/fulfillment/tasks/:taskId/start
PATCH  /api/fulfillment/tasks/:taskId/items/:itemId
POST   /api/fulfillment/tasks/:taskId/exceptions
POST   /api/fulfillment/tasks/:taskId/pack
POST   /api/fulfillment/tasks/:taskId/handover
GET    /api/inventory
PATCH  /api/inventory/:productId
```

#### Frontend Pages

Manager routes:

```text
/dark-store-manager
/dark-store-manager/orders
/dark-store-manager/employees
/dark-store-manager/inventory
/dark-store-manager/exceptions
/dark-store-manager/metrics
```

Employee routes:

```text
/dark-store-employee
/dark-store-employee/tasks
/dark-store-employee/tasks/:taskId
/dark-store-employee/history
```

Use shared components for role-protected layouts, task cards, item progress, exception dialogs, and status badges.

#### Concurrency and Data Integrity

- use MongoDB transactions for assignment, pack completion, and handover transitions
- use conditional status updates to prevent two employees from claiming the same task
- use optimistic concurrency or a version field for inventory updates
- reserve stock when an order is assigned to a store
- release reserved stock when an order is cancelled or an exception is approved
- never update inventory from the browser; all changes must pass through authenticated APIs
- write an audit record for assignment, reassignment, status changes, exception decisions, inventory changes, and handover

#### Real-Time and Notifications

- notify managers when a task is overdue, an exception occurs, or stock is low
- notify employees when a task is assigned or reassigned
- notify delivery agents when an order becomes ready for handover
- use Socket.IO room names scoped by store and role, for example `dark-store:<storeId>` and `employee:<userId>`
- do not expose other stores' events through shared rooms

#### Security Requirements

- require authentication for every dark-store API
- enforce role checks and store-level ownership on every request
- prevent employee self-promotion to manager
- prevent a manager from modifying another store
- validate all status transitions server-side
- validate quantities as positive integers and prevent quantity overflow
- sanitize notes and reason text
- log authorization failures without exposing sensitive data
- use rate limiting on login and status mutation endpoints

#### Non-Functional Requirements

- a task list should load within 2 seconds for a normal store workload
- assignment and status mutation APIs should return within 500 ms at the 95th percentile under expected load
- support concurrent packing by multiple employees
- preserve task and audit history for operational traceability
- provide mobile-friendly employee screens for phones and tablets
- make the employee workflow usable with a barcode scanner and keyboard
- support retry-safe API requests for unstable store network connections

### 5.6.7 Implementation Todo List

#### Phase 1: Requirements and Domain Model

- [ ] Confirm dark-store and store-manager ownership rules
- [ ] Confirm whether one manager can manage multiple stores
- [ ] Confirm whether an employee can work at multiple stores
- [ ] Define allowed status transitions and exception reason codes
- [ ] Define substitution and shortage policies
- [ ] Define stock reservation and cancellation rules
- [ ] Define delivery handover approval rules
- [ ] Add role and store fields to the user model
- [ ] Create the `DarkStore` model
- [ ] Create the `FulfillmentTask` model
- [ ] Add item-level packing records
- [ ] Extend the order model with store and fulfillment timestamps
- [ ] Add audit-log records for operational mutations

#### Phase 2: Authentication and Authorization

- [ ] Add `darkStoreManager` and `darkStoreEmployee` role values
- [ ] Add role-specific login and dashboard routing
- [ ] Add manager and employee route guards
- [ ] Add role middleware for dark-store APIs
- [ ] Add store-scoping middleware
- [ ] Add tests for cross-store access attempts
- [ ] Add tests for employee privilege escalation attempts
- [ ] Add account creation and deactivation flows for managers

#### Phase 3: Manager Backend

- [ ] Create dark-store profile and status APIs
- [ ] Create store order queue APIs
- [ ] Create order assignment and reassignment APIs
- [ ] Create employee list, availability, and workload APIs
- [ ] Create inventory list and update APIs
- [ ] Create exception review and decision APIs
- [ ] Create store metrics APIs
- [ ] Add transaction-safe assignment logic
- [ ] Add manager audit logging

#### Phase 4: Employee Backend

- [ ] Create employee task-list APIs
- [ ] Create task detail APIs
- [ ] Add task claim/start logic
- [ ] Add item pick and pack mutation APIs
- [ ] Add shortage, damage, and substitution exception APIs
- [ ] Add task completion and packed-order APIs
- [ ] Add handover confirmation APIs
- [ ] Add employee task-history APIs
- [ ] Add optimistic locking or conditional status updates

#### Phase 5: Manager Frontend

- [ ] Create manager layout and navigation
- [ ] Create manager dashboard metrics
- [ ] Create order queue with status filters
- [ ] Create order assignment and reassignment UI
- [ ] Create employee management UI
- [ ] Create inventory and low-stock UI
- [ ] Create exception review UI
- [ ] Create store operational metrics UI
- [ ] Add manager-specific loading, error, and empty states

#### Phase 6: Employee Frontend

- [ ] Create employee layout and navigation
- [ ] Create assigned-task list
- [ ] Create task detail with item list and bin/location
- [ ] Add item pick/pack controls
- [ ] Add barcode/search product lookup
- [ ] Add shortage and substitution dialogs
- [ ] Add packing completion confirmation
- [ ] Create task history screen
- [ ] Add mobile-friendly and offline-resilient behavior

#### Phase 7: Real-Time and Integrations

- [ ] Add scoped Socket.IO rooms for stores, managers, employees, and delivery agents
- [ ] Notify managers of overdue tasks and exceptions
- [ ] Notify employees of assignment and reassignment
- [ ] Notify delivery agents when an order is ready
- [ ] Integrate store inventory with order reservation
- [ ] Integrate handover with delivery-agent assignment
- [ ] Add printable packing labels or QR codes

#### Phase 8: Testing and Release

- [ ] Add unit tests for status transition rules
- [ ] Add unit tests for stock reservation and release
- [ ] Add API tests for role and store authorization
- [ ] Add concurrency tests for simultaneous task claims
- [ ] Add integration tests for full checkout-to-handover flow
- [ ] Add frontend tests for manager assignment flows
- [ ] Add frontend tests for employee pack flows
- [ ] Add mobile/responsive UI tests
- [ ] Add performance tests for task queues and inventory updates
- [ ] Add monitoring for failed transitions, overdue tasks, and exceptions
- [ ] Document deployment, environment variables, and rollback steps

### 5.6.8 Acceptance Criteria

- A dark-store manager can log in and see only their assigned store
- A dark-store employee can log in and see only tasks assigned to them
- A manager can assign an order to an available employee
- An employee can start a task, pick items, and mark the order packed
- An order cannot be marked packed while required items remain unresolved
- A manager can review and resolve shortages or substitutions
- A packed order becomes ready for delivery handover
- A delivery agent cannot accept an order before it is ready for handover
- Cross-store access is denied
- Reassignment does not allow two employees to modify the same task simultaneously
- Inventory reservations are released correctly for cancelled or rejected tasks
- Store metrics reflect completed, overdue, and exception tasks accurately
- All operational mutations are recorded in the audit history

---

## 6. Core User Journeys

### Customer Journey

1. User opens the app and browses grocery items
2. User searches or navigates categories
3. User views product details and adds items to cart
4. User reviews cart and proceeds to checkout
5. User selects an address and payment method
6. User places the order
7. User receives order status updates
8. User can view order history and profile details

### Admin Journey

1. Admin logs in
2. Admin reviews dashboard metrics
3. Admin adds or edits products
4. Admin manages user and delivery agent records
5. Admin inspects order flow and statuses
6. Admin resolves operational issues as needed

### Delivery Agent Journey

1. Delivery agent logs in
2. Agent views available orders pool
3. Agent accepts an order
4. Agent navigates to active delivery details
5. Agent marks order as out for delivery and delivered
6. Agent reviews their earnings and history

---

## 7. Scope

### In Scope

- product catalog and search
- cart management
- guest and authenticated cart behavior
- address-based checkout
- order placement and order status lifecycle
- customer order history
- admin dashboard and product management
- delivery agent assignment and fulfillment workflow
- earnings and delivery history tracking
- role-based access protection

### Out of Scope (Initial Version)

- advanced loyalty programs
- subscription-based grocery plans
- multi-store inventory orchestration
- payment gateway integration beyond placeholder flow
- in-app chat between customer and agent
- AI recommendations and personalized recommendations
- advanced analytics and forecasting

---

## 8. Product Requirements

### 8.1 Functional Requirements

#### Customer Requirements

1. The system shall allow a customer to register and log in using email and password.
2. The system shall allow a customer to browse all products and filter by category or search term.
3. The system shall allow a customer to view product details, including description, price, and images.
4. The system shall allow a customer to add items to a cart and adjust quantities.
5. The system shall allow a customer to view cart totals and proceed to checkout.
6. The system shall allow a customer to select or update a delivery address.
7. The system shall allow a customer to place an order with a selected payment method.
8. The system shall show the order status through lifecycle states such as Pending, Accepted, Out for Delivery, Delivered, and Cancelled.
9. The system shall let a customer view their previous orders and account profile.

#### Admin Requirements

1. The system shall allow an admin to log in with elevated permissions.
2. The system shall show a dashboard with order, user, and delivery-related metrics.
3. The system shall allow an admin to add, edit, and delete products.
4. The system shall allow an admin to view all registered users and delivery agents.
5. The system shall allow an admin to view all orders and their current status.
6. The system shall allow an admin to manage delivery agents and their records.

#### Delivery Agent Requirements

1. The system shall allow a delivery agent to log in and view a dedicated dashboard.
2. The system shall show a pool of available orders that are still pending and unassigned.
3. The system shall prevent an agent from accepting more than one active order at a time.
4. The system shall allow an agent to accept a pending order.
5. The system shall allow an agent to mark an order as Out for Delivery.
6. The system shall allow an agent to mark an order as Delivered.
7. The system shall update earnings based on order commission.
8. The system shall show the agent’s delivery history and earnings overview.

---

## 9. Role-Based Access Rules

### User Role

- can browse products
- can add to cart
- can place orders
- can manage profile and address
- can view order history

### Admin Role

- can manage catalog
- can manage users and agents
- can view global metrics and order operations
- can access all admin screens

### Delivery Agent Role

- can access delivery dashboard and order pool
- can accept and update active orders
- can view earnings and delivery history
- cannot manage product catalog or user records

---

## 10. Core Business Logic

### Cart Logic

- guests can maintain a local cart
- logged-in users sync cart to backend storage
- guest cart can merge into the user cart after login
- cart quantities are tracked by product and size

### Order Lifecycle

Pending -> Accepted -> Out for Delivery -> Delivered

Optional cancellation path:

Pending/Accepted orders may be cancelled depending on business rules.

### Delivery Assignment Logic

- only pending unassigned orders are visible in the available orders list
- a delivery agent can accept only one active order at a time
- once accepted, order status becomes Accepted
- agent can later update to Out for Delivery and Delivered
- order commission is calculated when delivered

### Earnings Logic

- commission is calculated based on the order amount
- current implementation uses a fixed percentage model for delivery agents
- agent totals and historical delivery records must be stored and displayed

---

## 11. Key User Stories

### Customer

- As a customer, I want to browse groceries by category so I can find what I need quickly.
- As a customer, I want to add products to a cart so I can prepare my order.
- As a customer, I want to checkout with my address and payment choice so I can place an order.
- As a customer, I want to see order status so I know when my delivery will arrive.

### Admin

- As an admin, I want to add new products so the catalog stays current.
- As an admin, I want to view all orders so I can monitor performance.
- As an admin, I want to manage users and delivery agents so operations are organized.

### Delivery Agent

- As a delivery agent, I want to see available orders so I can pick up new work.
- As a delivery agent, I want to accept only one active order to avoid overload.
- As a delivery agent, I want to mark orders delivered so I can complete my route.
- As a delivery agent, I want earnings visibility so I can track performance.

---

## 12. Non-Functional Requirements

### Performance

- product pages and catalog should load quickly under normal traffic
- cart updates should feel instant
- dashboard data should refresh without major delays

### Reliability

- order state transitions should be atomic and secure
- invalid or unauthorized actions should be prevented
- delivery assignment rules must prevent duplicate assignments

### Security

- authentication and role-based authorization must be enforced
- user and admin routes must be protected
- sensitive user data must be secured and not exposed to unauthorized roles

### Usability

- interfaces should be simple and mobile-friendly
- ordering flow should minimize friction
- actions should provide visible feedback using toast notifications and status messages

### Scalability

- backend should support additional products, users, orders, and agents over time
- architecture should allow future integration with payments, notifications, and analytics

---

## 13. UX Requirements

- clean, modern grocery storefront experience
- product cards with pricing, category, and action buttons
- cart drawer for quick purchase flow
- simple and clear dashboard views for admins and delivery agents
- map-enabled delivery detail view for active deliveries
- responsive layout for desktop and mobile browsing

---

## 14. Acceptance Criteria

### Customer Checkout

- A user can browse products and add them to the cart
- The cart total updates correctly based on selected quantities
- A logged-in user can place an order successfully with a valid address
- An order appears in the customer order history after checkout
- The initial order status is Pending

### Admin Workflow

- Admin can add a product with name, description, price, category, stock, and image
- Admin can edit existing product details
- Admin can view all users, agents, and orders
- Admin dashboard shows operational metrics

### Delivery Workflow

- A delivery agent sees available pending orders
- Agent can accept a single available order
- System prevents a second active order from being accepted
- Agent can mark the order as Out for Delivery and Delivered
- Agent earnings update after delivery

---

## 15. Functional Modules

### Catalog Module

- product listing
- search and filter
- product detail page
- category-based browsing

### Cart and Checkout Module

- add/remove/update quantities
- guest cart persistence
- authenticated cart sync
- order placement and payment selection

### Order Management Module

- order creation
- status updates
- customer order history
- admin order management

### Delivery Module

- available orders list
- accept delivery request
- active delivery view
- delivery status tracking
- commission and earnings tracking

### User and Admin Management Module

- signup/login
- profile editing
- role validation
- user and agent management screens

---

## 16. Technical Assumptions

The project currently uses:

- React frontend for user interfaces
- Express.js backend for APIs
- MongoDB with Mongoose for data persistence
- role-based route protection
- Socket-based real-time behavior for delivery updates
- Cloudinary for media-related asset handling

These technologies support the business flow for grocery commerce and delivery operations.

---

## 17. Risks and Dependencies

### Risks

- payment flow is not yet fully implemented
- real-time tracking depends on reliable delivery and socket behavior
- address validation and map details can affect delivery success
- stock and inventory consistency must be managed carefully

### Dependencies

- stable backend API connectivity
- valid database records for products, users, and addresses
- delivery agent availability
- accurate geolocation details for active delivery routing

---

## 18. Success Metrics

- number of orders placed per week
- cart completion rate
- percent of orders successfully delivered
- order fulfillment time from acceptance to delivery
- admin efficiency in managing products and order volume
- delivery agent completion rate and earnings

---

## 19. Release Plan

### MVP Release

- shopping catalog
- cart and checkout
- order placement
- user login/signup
- role-based admin and delivery views
- delivery agent order acceptance and fulfillment

### Future Releases

- payment gateway integration
- order notifications and alerts
- advanced search and category filters
- customer support and chat
- analytics dashboard
- loyalty and promotions

---

## 20. Final Product Summary

GroceCart is a grocery commerce and delivery platform built for five major user groups: shoppers, admins, delivery agents, dark-store managers, and dark-store employees. It combines product browsing, cart management, secure ordering, operational dashboards, and fulfillment workflows in one end-to-end system.

The MVP delivers the core digital grocery experience and operational backend required to run a small to mid-scale grocery business efficiently.
