# GroceCart

GroceCart is a full-stack grocery commerce and delivery platform. Customers can browse products, manage a cart, place orders, and follow deliveries. Admins manage the catalogue and operations, delivery agents complete assigned orders, and dark-store teams handle picking and packing.

## Features

- Customer storefront with product search, categories, product details, cart, addresses, checkout, and order history
- Guest-cart persistence and authenticated-cart support
- Role-based customer, admin, delivery-agent, dark-store-manager, and dark-store-employee experiences
- Admin tools for products, users, delivery agents, orders, and dashboard metrics
- Delivery workflow for accepting, tracking, and completing orders, with earnings history
- Real-time delivery-location updates through Socket.IO
- Cloudinary-backed product image uploads
- Redis caching for the public catalogue

## Roadmap / Later Work

The following items remain for a later implementation phase:

- Add hybrid MongoDB text and embedding search.
- Choose and configure an embedding provider and vector-search backend:
  - OpenAI embeddings (paid) or another paid provider, or
  - Ollama/local model or another free/local provider.
- Choose a vector backend:
  - MongoDB Atlas Vector Search, or
  - Chroma, Qdrant, Pinecone, or another self-hosted/managed option.
- Add product embedding fields and embedding model/version metadata.
- Generate embeddings for the existing catalogue and update embeddings when products change.
- Combine normalized keyword and vector scores.
- Preserve the existing keyword fallback when embeddings or vector search fail.
- Track embedding/search API usage and estimated costs.
- Add a 30-query relevance comparison between keyword-only and hybrid search.
- Complete a production-scale hybrid search test and frontend build.

## Architecture

```text
Browser / React + Vite
        |
        | HTTP + WebSocket
        v
Nginx (Docker frontend)
        |
        +--> Express API + Socket.IO
                  |
                  +--> MongoDB replica set
                  +--> Redis cache
                  +--> Cloudinary
                  +--> Razorpay
                  +--> SMTP / email
                  +--> OpenAI (optional)
```

## API overview

| Area | Routes |
| --- | --- |
| Auth | `/api/user/signup`, `/api/user/signin`, `/api/user/google-signin`, `/api/user/forgot-password`, `/api/user/reset-password` |
| Products | `/api/products/list`, `/api/products/search`, `/api/products/:id` |
| Orders | `/api/order/place`, `/api/order/me`, `/api/order/:orderId/cancel`, `/api/order/:orderId/reorder`, `/api/order/:orderId/rating` |
| Addresses | `/api/address/add`, `/api/address/all`, `/api/address/default`, `/api/address/:addressId` |
| Delivery | `/api/delivery/available-orders`, `/api/delivery/accept-order`, `/api/delivery/mark-out-for-delivery`, `/api/delivery/mark-delivered` |
| Store | `/api/store/dashboard`, `/api/store/stock/receive`, `/api/store/orders/:orderId/assign`, `/api/store/orders/:orderId/pack` |
| Assistant | `/api/assistant/chat`, `/api/assistant/recipe`, `/api/assistant/frequently-bought/:productId` |
| Health | `/health`, `/ready` |

Protected routes require `Authorization: Bearer <token>`.

## Load testing

Run k6 against a running environment with:

```bash
k6 run -e BASE_URL=http://127.0.0.1:8000 -e AUTH_TOKEN=<customer-token> Backend/scripts/k6-load-test.js
```

Record the k6 `http_req_failed`, `http_req_duration` p95, and throughput values for the before/after comparison. The repository intentionally does not contain fabricated benchmark numbers; rerun the same script against the pre-change and post-change deployments.

## Demo accounts

Use only local/non-production sample values:

```text
Admin: demo-admin@example.com / set through ADMIN_EMAIL and ADMIN_PASSWORD
Customer: create through /signin -> Create an account
Manager/picker: create through an authenticated admin store-staff API
```

Do not put real demo passwords in public documentation or Git.

## Testing

```powershell
cd Backend
npm test

cd ../Frontend
npm run lint
npm run build

cd ..
docker compose config
docker compose build backend frontend
```

## Backup and restore

MongoDB backups require `mongodump`/`mongorestore` and a configured `MONGODB_URL`:

```powershell
cd Backend
npm run backup:mongo
```

Backups are written to `Backend/backups` by default. Store them outside the repository and encrypt production backups.

## Known gaps / untested

- Hybrid vector/embedding search is not implemented.
- Real Razorpay test/live credentials were not verified end-to-end.
- Real SMTP delivery was not verified with a production account.
- Full customer-manager-picker-delivery E2E automation is not yet present.
- SMS/notification provider integrations are not implemented.
- MongoDB backup restore was not validated in this repository.
- Production monitoring, alerting, disaster recovery, and SLA targets are not configured.

## Tech stack

| Area | Technology |
| --- | --- |
| Frontend | React, Vite, Tailwind CSS, React Router |
| Backend | Node.js, Express, Socket.IO |
| Data | MongoDB with Mongoose, Redis |
| Services | Cloudinary, Google OAuth, Geoapify |
| Containerization | Docker Compose and Nginx |

## Repository layout

```text
.
├── Frontend/       # React/Vite client
├── Backend/        # Express API, Socket.IO server, and database models
├── docker-compose.yml
└── PRD.md          # Product requirements document
```

## Prerequisites

- Node.js 20+ and npm
- MongoDB
- Redis
- Cloudinary account (for product images)

Docker Desktop is required only for the containerized setup.

## Environment configuration

Create local environment files from the provided examples:

```powershell
Copy-Item Backend/.env.example Backend/.env
Copy-Item Frontend/.env.example Frontend/.env
```

Update the placeholder values before running the app.

### Backend variables

| Variable | Purpose |
| --- | --- |
| `PORT` | API and Socket.IO port (default: `8000`) |
| `MONGODB_URL` | MongoDB connection string |
| `REDIS_URL` | Redis connection string |
| `JWT_SECRET` / `JWT_EXPIRES` | Authentication token configuration |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth credentials |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Initial admin credentials |
| `CLOUDINARY_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Cloudinary credentials |
| `CORS_ORIGIN` | Comma-separated allowed client origins |
| `OPENAI_API_KEY` | Optional server-only key that enables LLM-powered shopping conversations |
| `OPENAI_MODEL` | Optional OpenAI chat model name (defaults to `gpt-4.1-mini`) |

### Frontend variables

| Variable | Purpose |
| --- | --- |
| `VITE_BACKEND_URL` | Backend base URL, such as `http://localhost:8000` for local development |
| `VITE_GOOGLE_CLIENT_ID` | Google OAuth client ID |
| `VITE_GEOAPIFY_KEY` | Geoapify key used by map-related views |

The Geoapify key must be active and have Routing API access enabled. If using
domain restrictions, allow the frontend's development and production origins.
Restart the frontend dev server or rebuild after changing this variable.

## Shopping assistant

The floating **Ask GroceCart** button is available throughout the shopper
experience. It reads the current catalogue on the server, suggests only
in-stock products, and lets the customer add a recommendation to their cart.

Set `OPENAI_API_KEY` in `Backend/.env` to enable LLM replies. The key is never
sent to the browser. Without a key, the same UI remains available and returns
fast catalogue-matching suggestions, which is useful for local development.

## Run locally

Install dependencies in each application directory:

```powershell
Set-Location Backend
npm install

Set-Location ../Frontend
npm install
```

Start MongoDB and Redis locally, then run the backend and frontend in separate terminals:

```powershell
# Terminal 1
Set-Location Backend
npm run dev

# Terminal 2
Set-Location Frontend
npm run dev
```

Open the Vite URL shown in the frontend terminal, normally `http://localhost:5173`.

## Run with Docker and Docker Compose

### 1. Prerequisites

- Install Docker Desktop and start it.
- Open PowerShell.
- Verify Docker is available:

  ```powershell
  docker --version
  docker compose version
  ```

- Change to the repository root:

  ```powershell
  Set-Location C:\Users\amans\Desktop\projects\GroceCart-New
  ```

### 2. Create environment files

Create local copies of the example files:

```powershell
Copy-Item Backend/.env.example Backend/.env
Copy-Item Frontend/.env.example Frontend/.env
```

Edit both files:

```powershell
notepad Backend/.env
notepad Frontend/.env
```

At minimum, replace the placeholder values in `Backend/.env`, including
`JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and Cloudinary credentials.
Keep `Frontend/.env` values as follows for Docker Compose:

```env
VITE_BACKEND_URL=
VITE_GEOAPIFY_KEY=your_geoapify_key
```

`VITE_BACKEND_URL` is empty because Nginx proxies `/api` and `/socket.io` to
the backend. `VITE_GEOAPIFY_KEY` is injected when the frontend image is built.

### 3. Validate the Compose configuration

```powershell
docker compose --env-file Frontend/.env config
```

This should print the resolved services without starting them.

### 4. Build and run the complete project

Build all images and start all containers in the background:

```powershell
docker compose --env-file Frontend/.env up --build -d
```

The Compose stack starts:

- MongoDB with persistent data
- Redis with persistent data
- the Express and Socket.IO backend
- the Vite-built frontend served by Nginx

### 5. Check container status

```powershell
docker compose ps
```

Wait until MongoDB and Redis show a healthy status. The backend and frontend
should show `Up`.

### 6. Open the application

Open:

```text
http://localhost
```

The frontend uses Nginx to proxy `/api` and `/socket.io` to the backend.

### 7. View logs

View all logs:

```powershell
docker compose logs -f
```

View only the backend or frontend:

```powershell
docker compose logs -f backend
docker compose logs -f frontend
```

Stop following logs with `Ctrl+C`.

### 8. Run commands inside containers

Open a shell in the backend:

```powershell
docker compose exec backend sh
```

Open a shell in the frontend/Nginx container:

```powershell
docker compose exec frontend sh
```

Exit a container shell with:

```powershell
exit
```

### 9. Stop and restart the project

Stop containers without deleting them:

```powershell
docker compose stop
```

Start existing containers:

```powershell
docker compose start
```

Restart containers:

```powershell
docker compose restart
```

Stop and remove containers and the Compose network:

```powershell
docker compose down
```

### 10. Rebuild after code or environment changes

After changing frontend code or `Frontend/.env`:

```powershell
docker compose --env-file Frontend/.env up --build -d
```

After changing backend code:

```powershell
docker compose up --build -d backend
```

Force a complete rebuild without cached layers:

```powershell
docker compose --env-file Frontend/.env build --no-cache
docker compose --env-file Frontend/.env up -d
```

### 11. Remove stored database data

This deletes MongoDB and Redis data:

```powershell
docker compose down -v
```

Use this only when you intentionally want a clean database and cache.

### Docker CLI alternative

Use this method when you want to build and run each Dockerfile manually.

Create a network and persistent volumes:

```powershell
docker network create grocecart-network
docker volume create grocecart-mongo-data
docker volume create grocecart-redis-data
```

Run MongoDB and Redis:

```powershell
docker run -d --name grocecart-mongodb `
  --network grocecart-network `
  -v grocecart-mongo-data:/data/db `
  mongo:8

docker run -d --name grocecart-redis `
  --network grocecart-network `
  -v grocecart-redis-data:/data `
  redis:7-alpine redis-server --appendonly yes
```

Build and run the backend:

```powershell
docker build -t grocecart-backend ./Backend

docker run -d --name grocecart-backend `
  --network grocecart-network `
  --env-file Backend/.env `
  -e PORT=8000 `
  -e MONGODB_URL=mongodb://grocecart-mongodb:27017/grocecart `
  -e REDIS_URL=redis://grocecart-redis:6379 `
  -e CORS_ORIGIN=http://localhost `
  -p 8000:8000 `
  grocecart-backend
```

Build and run the frontend. Replace `<YOUR_GEOAPIFY_KEY>` with your key:

```powershell
docker build `
  --build-arg VITE_BACKEND_URL="" `
  --build-arg VITE_GEOAPIFY_KEY="<YOUR_GEOAPIFY_KEY>" `
  -t grocecart-frontend ./Frontend

docker run -d --name grocecart-frontend `
  --network grocecart-network `
  -p 80:80 `
  grocecart-frontend
```

Open `http://localhost`.

Run commands inside manually started containers:

```powershell
docker exec -it grocecart-backend sh
docker exec -it grocecart-frontend sh
```

Stop and remove manually started containers:

```powershell
docker stop grocecart-frontend grocecart-backend grocecart-redis grocecart-mongodb
docker rm grocecart-frontend grocecart-backend grocecart-redis grocecart-mongodb
```

Remove the manual network and volumes:

```powershell
docker network rm grocecart-network
docker volume rm grocecart-mongo-data grocecart-redis-data
```

## Available scripts

| Directory | Command | Description |
| --- | --- | --- |
| `Backend` | `npm run dev` | Start the API with Nodemon |
| `Backend` | `npm start` | Start the API with Node.js |
| `Frontend` | `npm run dev` | Start the Vite development server |
| `Frontend` | `npm run build` | Build the production frontend |
| `Frontend` | `npm run lint` | Run ESLint |
| `Frontend` | `npm run preview` | Preview the production build |

## API route groups

| Prefix | Responsibility |
| --- | --- |
| `/api/user` | Authentication and user account actions |
| `/api/products` | Public product catalogue |
| `/api/cart` | Cart management |
| `/api/order` | Customer orders and order status |
| `/api/address` | Delivery addresses |
| `/api/admin` | Administrative operations |
| `/api/delivery` | Delivery-agent workflow |

## Order lifecycle

```text
Pending → Accepted → Out for Delivery → Delivered
```

Cancellation may be available for eligible pending or accepted orders, depending on the applied business rules.

## Documentation

See [PRD.md](PRD.md) for the detailed product requirements, user journeys, scope, and acceptance criteria.
