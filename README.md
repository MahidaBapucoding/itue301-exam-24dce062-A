# SwiftParcel Courier Booking & Tracking System
**ITUE301 AWDF External Practical - Set A**  
Student: **MAHIDA HARDIKSINH RAJENDRASINH** · Roll no: **24DCE062**

## Features
Customer registration and sign-in; JWT-protected booking and parcel history; server-side charge calculation; owner-only cancellation; agent parcel queue and next-status updates; cached hubs; asynchronous booking notifications; responsive React UI; lazy-loaded agent panel.

## Folders
- `frontend/` React, Vite, React Router UI
- `backend/` Express and Mongoose API
- `backend/models/` Customer, Hub and Parcel schemas
- `backend/middleware/` request logger, JWT guard, role authorization and parcel validation
- `backend/events/` shared parcel EventEmitter
- `backend/listeners/` delayed notification listener
- `backend/scripts/seed.js` three example hubs (one non-operational)
- `backend/scripts/verify.js` API integration verification
- `backend/scripts/makeAgent.js` local role promotion helper

## Prerequisites and setup (Windows CMD)
Install Node.js 20+ and MongoDB Community Server. Start MongoDB so it listens on `127.0.0.1:27017`. In CMD:

```cmd
cd backend
copy ..\.env.example .env
```
Edit `backend\.env` and replace `JWT_SECRET` with a private random value. Install dependencies and seed hubs:

```cmd
npm install
npm run seed
npm run dev
```

In a second CMD window:

```cmd
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**. The API is **http://localhost:5000** (health check `/api/v1/health`). `frontend/.env.example` sets `VITE_API_URL=http://localhost:5000`; copy it to `frontend/.env` only if you need to change the API URL.

### Customer and agent demo accounts
Use **Create an account** in the website to register a customer. Public registration always creates the `customer` role, even if a client submits another role. To promote an account for an agent demonstration, register it as a customer first, then from `backend` run:

```cmd
npm run make-agent -- agent@example.com
```

Confirm the email shown by the script. Sign out, then sign in as that account again; its refreshed JWT contains the agent role. No default credentials are stored in the project.

## API
Protected requests use `Authorization: Bearer <token>`. Login returns a one-hour JWT. Responses use JSON; errors have `{ "success": false, "message": "..." }`.

| Method | Path | Access | Result |
|---|---|---|---|
| POST | `/api/v1/auth/register` | Public | 201 customer registered |
| POST | `/api/v1/auth/login` | Public | 200 JWT and customer |
| GET | `/api/v1/hubs` | Public | 200 list; X-Cache HIT/MISS |
| PATCH | `/api/v1/hubs/:id` | Agent | Toggle hub operation; invalidate cache |
| POST | `/api/v1/parcels` | Customer | 201 booked parcel |
| GET | `/api/v1/parcels/my` | Customer | 200 own parcels, newest first, hub populated |
| GET | `/api/v1/parcels/agent` | Agent | 200 parcel queue with customer and hub details |
| PATCH | `/api/v1/parcels/:id/cancel` | Owner customer | 200 cancel; 400 when not booked; 403 if not owner |
| PATCH | `/api/v1/parcels/:id/status` | Agent | 200 next status; 400 for skipped/backward move |

### Postman request examples
Register with `POST http://localhost:5000/api/v1/auth/register`:
```json
{"name":"Asha Patel","email":"asha@example.com","password":"parcel123","phone":"9876543210"}
```
Sign in with `POST /api/v1/auth/login`:
```json
{"email":"asha@example.com","password":"parcel123"}
```
Copy the returned `token` into Postman's Bearer Token field. Book with `POST /api/v1/parcels`:
```json
{"originHubId":"<operational hub ObjectId from GET /api/v1/hubs>","destinationCity":"Mumbai","weightKg":2,"serviceType":"express","charge":1}
```
The server ignores the supplied charge and returns ₹135 for 2 kg express. Change the hub ID to the seeded non-operational hub to demonstrate HTTP 400. Cancel with `PATCH /api/v1/parcels/<id>/cancel` (no body). For an agent, update with `PATCH /api/v1/parcels/<id>/status` and `{"status":"in-transit"}`, then progress to `out-for-delivery` and `delivered`. Hub toggle: `PATCH /api/v1/hubs/<id>` (no body). List customer parcels with `GET /api/v1/parcels/my`; list agent queue with `GET /api/v1/parcels/agent`.

HTTP statuses include 200, 201, 400 validation/state errors, 401 missing/invalid/expired JWT, 403 role/owner denial, 404 missing route/resource, 409 duplicate key, and generic 500. Mongoose validation errors return a list of messages; duplicate key and invalid ObjectId errors are mapped to 409 and 400. Stack traces are not sent to clients.

## Richardson Maturity Model
Level 2: resources have distinct URI paths and standard HTTP methods/status codes represent operations. The API does not advertise hypermedia controls, so it does not reach Level 3.

## Lazy loading measurements
Measured with the local Vite build. A static-import baseline was built, then restored to React.lazy and built again.

| Build | Main JS | AgentPanel chunk |
|---|---:|---:|
| Static import baseline | 276.08 kB (87.11 kB gzip) | Not split |
| React.lazy | 274.81 kB (87.09 kB gzip) | 2.67 kB (1.22 kB gzip) |

The main bundle is 1.27 kB smaller in this measured build, with nearly identical gzip size, and AgentPanel is emitted separately. In Chrome DevTools > Network, enable Slow 3G, clear the log and open a non-agent route; confirm the AgentPanel chunk is absent. Then open `/agent` as an agent and confirm the chunk request.

## Hub cache timing
GET `/api/v1/hubs` uses node-cache for 60 seconds with key `hubs:all`. HIT returns the cached result; MISS queries MongoDB. An agent hub update deletes the key, so the next request is MISS and the following request is HIT.

| Request | 1 | 2 | 3 | Average |
|---|---:|---:|---:|---:|
| MISS | | | | |
| HIT | | | | |

Postman response-time readings have not been captured. Record six real readings in Postman and calculate each average before submitting the evidence.

## Asynchronous notifications and scaling
Parcel booking emits `parcel-booked` with trackingId, destination city and customer email. A listener simulates SMS after two seconds; the POST response does not wait for notification completion. Console output showed the 201 request completion before `[NOTIFY] done`.

With three API instances behind a load balancer, each node-cache is local, so invalidation on one instance does not clear the other instances. Each in-process EventEmitter also serves only the instance that handled the booking. Redis with shared invalidation/pub-sub and a durable queue such as RabbitMQ, SQS or Kafka replace these process-local services. Stateless HTTP instances use those shared services for cross-instance coordination.

## Verification and report
`npm run build` succeeded and emitted a separate AgentPanel chunk. `backend/scripts/verify.js` passed checks for registration and role override, password hashing, login/JWT, 401/403, booking and server charge, non-operational hub rejection, customer listing and populated hub, cancellation, status progression, 404/CastError, and cache MISS/HIT/invalidation. The run also showed the POST response before delayed notification completion. Run `node scripts/verify.js` from `backend` while MongoDB and the API are running.

The local PDF report is intentionally excluded from Git. Its eight screenshot areas are labeled placeholders; capture genuine browser, Postman, console and Compass images and add the actual Postman cache timings before submission.

## GitHub
https://github.com/MahidaBapucoding/itue301-exam-24dce062-A


