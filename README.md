# SwiftParcel Courier Booking & Tracking System
**ITUE301 AWDF External Practical – Set A**  
Student: **MAHIDA HARDIKSINH RAJENDRASINH** · Roll no: **24DCE062**

## Features
Customer registration and JWT login; protected parcel booking and parcel history; server-calculated charges; cancellation and sequential agent status updates; cached hubs; asynchronous booking notifications; React Router and lazy-loaded agent panel.

## Structure
`frontend/` React + Vite UI · `backend/` Express/Mongoose API · `backend/models/` three schemas · `backend/middleware/` request logging, auth, role and input validation · `backend/events/` shared event emitter · `backend/listeners/` asynchronous simulated SMS · `backend/scripts/seed.js` hub seed data.

## Prerequisites and setup (Windows CMD)
Install Node.js 20+ and MongoDB Community Server; start MongoDB service and ensure `mongod` listens on `127.0.0.1:27017`. Copy root `.env.example` to `backend/.env` and set a private JWT secret. Copy `frontend/.env.example` to `frontend/.env` if changing API URL.

```cmd
cd backend
npm install
npm run seed
npm run dev
```
In a second CMD:
```cmd
cd frontend
npm install
npm run dev
```
Open the Vite URL (normally http://localhost:5173). Production bundles: `npm run build` from frontend. API defaults to port 5000. Register a customer then sign in; login returns a one-hour Bearer JWT. To test an agent, update that customer's role to `agent` in MongoDB, then sign in again.

## API
All routes use JSON. Success envelope is `{ "success": true, "data": ... }` unless noted; errors are `{ "success": false, "message": "..." }`. Protected requests send `Authorization: Bearer <token>`.

| Method | Path | Access | Result |
|---|---|---|---|
| POST | `/api/v1/auth/register` | Public | 201 customer created |
| POST | `/api/v1/auth/login` | Public | 200 token |
| GET | `/api/v1/hubs` | Public | 200 hubs; X-Cache MISS/HIT |
| PATCH | `/api/v1/hubs/:id` | Agent | Toggle operation and invalidate cache |
| POST | `/api/v1/parcels` | Customer | 201 parcel booked |
| GET | `/api/v1/parcels/my` | Customer | 200 newest-first parcels with hub name/city |
| PATCH | `/api/v1/parcels/:id/cancel` | Owner customer | 200 cancelled; 400 when not booked; 403 for non-owner |
| PATCH | `/api/v1/parcels/:id/status` | Agent | 200 next status; 400 for skipped/backward move |

### Postman JSON examples
Register: `POST http://localhost:5000/api/v1/auth/register`
```json
{"name":"Asha Patel","email":"asha@example.com","password":"parcel123","phone":"9876543210","role":"agent"}
```
The supplied role is ignored; new registrations are customers. Login: `POST /api/v1/auth/login` with `{"email":"asha@example.com","password":"parcel123"}`. Copy `token` to Bearer Token authorization.

Booking: `POST /api/v1/parcels`
```json
{"originHubId":"<operational hub ObjectId from GET /api/v1/hubs>","destinationCity":"Mumbai","weightKg":2,"serviceType":"express","charge":1}
```
The server ignores the supplied charge: 2 kg express is ₹135. Returns 201 and saved `data.trackingId`. Non-operational or missing hub returns 400. Invalid parcel fields return 400; duplicate email/tracking ID returns 409. Bad/missing/expired JWT returns 401; wrong role or parcel owner returns 403; missing route/resource returns 404; unexpected errors return generic 500 without stack traces.

Status: `PATCH /api/v1/parcels/<id>/status` body `{"status":"in-transit"}` and agent bearer token. Hub toggle: `PATCH /api/v1/hubs/<id>` with agent bearer token. Cancel body is not required. List: `GET /api/v1/parcels/my` with customer bearer token.

## Richardson Maturity Model
This API is Level 2: resources have distinct URI paths and standard HTTP methods/status codes represent operations. It does not advertise hypermedia controls, so it does not reach Level 3.

## Bundle and lazy loading evidence
Run `npm run build` and record the Vite output here; byte figures depend on the installed dependency versions and must be measured in the actual build.

| Build | Main JS | AgentPanel chunk |
|---|---:|---:|
| Before lazy loading (static import) | 270.73 kB (85.84 kB gzip) | N/A |
| After lazy loading | 271.79 kB (86.30 kB gzip) | 0.27 kB (0.17 kB gzip) |

To capture baseline, temporarily change the `React.lazy` import to a static import, build and record Vite’s output, then restore lazy loading and build again. In Chrome DevTools → Network, enable **Slow 3G**, clear the log, open a non-agent route and confirm the AgentPanel chunk is absent; navigate to `/agent` while signed in as an agent and confirm its separate chunk request. No measurements have been recorded unless actual build/browser evidence is added above.

## Cache timing evidence
Use Postman to request `GET /api/v1/hubs`, recording Postman response times and the `X-Cache` header. Repeat once per request after starting the API or invalidating cache through an agent hub toggle.

| Request | 1 | 2 | 3 | Average |
|---|---:|---:|---:|---:|
| MISS | | | | |
| HIT | | | | |

HIT serves the 60-second `hubs:all` in-process cache and avoids a MongoDB query; MISS queries MongoDB and populates the cache. No Postman response-time measurements have been captured yet; fill the table with six actual Postman readings. The build was measured locally: static-import baseline main bundle 270.73 kB (85.84 kB gzip); lazy build main bundle 271.79 kB (86.30 kB gzip) plus a separate AgentPanel chunk of 0.27 kB (0.17 kB gzip). In this app the panel is tiny, so the main chunk is slightly larger after splitting; the concrete evidence is that the panel is emitted separately and is only requested on its route.

## Event-driven notification evidence
After a successful booking, the API returns 201 immediately and emits `parcel-booked` to one shared Node.js EventEmitter. The listener simulates SMS asynchronously after two seconds and logs `[NOTIFY] start` and `[NOTIFY] done`. Capture server console showing the POST response before `[NOTIFY] done`; add actual evidence before claiming it was observed.

## Scaling analysis
With three API instances behind a load balancer, each instance has its own node-cache, so an update only invalidates that instance and other instances can serve stale hub data until TTL expiry. Each process also owns a separate EventEmitter, so a booking handled by one instance triggers only that instance’s listener. A shared Redis cache with pub/sub invalidation and a durable queue such as RabbitMQ/SQS/Kafka replace those process-local tools. Keep HTTP instances stateless by storing sessions and cross-instance coordination in shared services.

## Verification and report evidence
Backend integration verification was executed against local MongoDB using `backend/scripts/verify.js`: registration ignores role, bcrypt password hashing, login/JWT, 401, 403, booking/server charge, non-operational hub, customer listing and populated origin hub, cancellation rules, sequential status transitions, 404, CastError handling, and cache MISS/HIT/invalidation all passed. The server console showed both 201 responses before `[NOTIFY] done` two seconds later. Frontend production build succeeded and emitted a separate AgentPanel chunk. Browser interaction, Postman timing and screenshot evidence remain to be captured manually. Run through the flows above against a live MongoDB for those remaining visual checks. Required screenshots: parcel list/filter UI; Postman booking 201; Task 4 400/409; build output with separate AgentPanel chunk; DevTools Slow 3G request; cache MISS then HIT; server console notification ordering; MongoDB Compass saved Parcel. Capture genuine screenshots from your local sessions; placeholders must be labeled and never treated as evidence.

PDF report: `24DCE062_SetA_Report.pdf` (pending generation from genuine screenshots).

## GitHub
Repository: https://github.com/MahidaBapucoding/itue301-exam-24dce062-A


The generated PDF report is included at the repository root. Its eight screenshot panels are explicit manual-capture placeholders; replace each with genuine evidence before submission.
