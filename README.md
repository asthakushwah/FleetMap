# FleetMap 🗺️

**Full-Stack Fleet Tracking & Geofencing Platform**

A production-minded fleet management application with real-time vehicle tracking, circular geofence detection, entry/exit event alerts, and a server-side movement simulator — all built from scratch.

---

## Features

| Feature | Description |
|---------|-------------|
| 🚛 **Live Fleet Tracking** | 8 vehicles moving on realistic routes around Bhopal, India |
| 🔵 **Geofence Management** | Create, edit, enable/disable circular geofences with map-click interface |
| ⚡ **Real-Time Updates** | Socket.IO delivers location updates and geofence events to all clients |
| 📍 **Haversine Detection** | Backend detects boundary crossings using the Haversine great-circle formula |
| 📋 **Event History** | All ENTER/EXIT events persisted in MongoDB, survives server restarts |
| 📊 **Dashboard** | Real stats from live data — vehicle counts, active geofences, recent events |
| 🛣️ **Route Monitoring** | Detects and alerts when vehicles deviate from assigned routes |
| 🔔 **Toast Notifications** | Live browser notifications for geofence entries and exits |

---

## Tech Stack

### Frontend
- React 18 + Vite 5
- Tailwind CSS 3 (dark navy theme)
- React Leaflet 4 + Leaflet 1.9 (OpenStreetMap tiles)
- Socket.IO Client 4
- React Router 6
- Axios
- Lucide React

### Backend
- Node.js 18+ + Express 4
- MongoDB + Mongoose 8
- Socket.IO 4
- Zod (request validation)
- express-rate-limit

---

## Project Structure

```
fleetmap/
  client/
    src/
      components/      # Reusable UI (StatusBadge, GeofenceEventListener)
      context/         # React contexts (Socket, Toast, Vehicle)
      layouts/         # AppLayout with sidebar
      pages/           # Dashboard, Vehicles, LiveMap, Geofences, Alerts, Settings
      services/        # API service functions + Socket.IO singleton
      utils/           # time.js helper functions
  server/
    src/
      config/          # database.js, seed.js
      controllers/     # vehicleController, geofenceController, eventController, dashboardController
      middleware/       # errorHandler.js, rateLimiter.js
      models/          # Vehicle, Geofence, GeofenceEvent, VehicleGeofenceState, RouteDeviation
      routes/          # vehicles.js, geofences.js, events.js, dashboard.js
      services/        # geofenceService.js, locationService.js, routeService.js
      simulation/      # vehicleSimulator.js
      utils/           # haversine.js
      app.js           # Express factory
      server.js        # HTTP + Socket.IO startup
    tests/             # haversine.test.js, geofencing.test.js
```

---

## Quick Start

### Prerequisites
- Node.js 18+
- MongoDB running locally on `mongodb://localhost:27017` (or MongoDB Atlas)

### 1. Clone and set up environment

```bash
git clone <repo-url>
cd fleetmap

# Server environment
cp server/.env.example server/.env
# Edit server/.env if using MongoDB Atlas

# Client environment
cp client/.env.example client/.env
```

### 2. Install dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 3. Seed the database

```bash
cd server && npm run seed
```

This creates 8 vehicles and 3 geofences (including the Bhopal Warehouse).

### 4. Start the backend

```bash
cd server && npm run dev
```

Server starts on `http://localhost:3001`.

### 5. Start the frontend

```bash
cd client && npm run dev
```

App opens at `http://localhost:5173`.

---

## Available Scripts

| Command | Description |
|---------|-------------|
| `server: npm run dev` | Start backend with hot reload |
| `server: npm run seed` | Seed vehicles and geofences |
| `server: npm test` | Run all backend tests |
| `client: npm run dev` | Start Vite dev server |
| `client: npm run build` | Build production bundle |

---

## API Endpoints

### Vehicles
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/vehicles` | List all vehicles (supports ?status, ?search) |
| GET | `/api/vehicles/:id` | Get vehicle by ID |
| POST | `/api/vehicles` | Create vehicle |
| PATCH | `/api/vehicles/:id` | Update vehicle |
| DELETE | `/api/vehicles/:id` | Delete vehicle |
| GET | `/api/vehicles/:id/history` | Get vehicle event history |

### Geofences
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/geofences` | List all geofences |
| GET | `/api/geofences/:id` | Get geofence by ID |
| POST | `/api/geofences` | Create geofence |
| PATCH | `/api/geofences/:id` | Update geofence |
| DELETE | `/api/geofences/:id` | Delete geofence |

### Events
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/events` | List events (supports ?eventType, ?vehicleId, ?geofenceId, ?page, ?limit) |
| GET | `/api/events/:id` | Get event by ID |

### Dashboard
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/dashboard/stats` | Aggregate fleet statistics |

### System
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/health` | Health check |

---

## Environment Variables

### Backend (`server/.env`)
```
PORT=3001
MONGODB_URI=mongodb://localhost:27017/fleetmap
CLIENT_URL=http://localhost:5173
NODE_ENV=development
SIMULATION_ENABLED=true
SIMULATION_INTERVAL_MS=2000
ROUTE_DEVIATION_THRESHOLD_METERS=300
```

### Frontend (`client/.env`)
```
VITE_API_URL=http://localhost:3001/api
```

---

## Socket.IO Events

### Server → Client
| Event | Payload | Description |
|-------|---------|-------------|
| `vehicle:location` | `{ vehicleId, latitude, longitude, speed, heading, status, timestamp }` | Location update |
| `vehicle:status` | `{ vehicleId, status }` | Status change |
| `geofence:enter` | `{ vehicleId, vehicleName, geofenceId, geofenceName, timestamp, ... }` | Entry event |
| `geofence:exit` | `{ vehicleId, vehicleName, geofenceId, geofenceName, timestamp, ... }` | Exit event |
| `route:deviation` | `{ vehicleId, vehicleName, distanceFromRoute, timestamp }` | Deviation alert |

---

## Geofencing Algorithm

```
For each vehicle location update:
  1. Validate coordinates (reject out-of-range values)
  2. Fetch all enabled geofences from MongoDB
  3. For each geofence:
     a. Compute Haversine distance from vehicle to geofence center
     b. Determine isInside = (distance ≤ radius)
     c. Load previous state from VehicleGeofenceState collection
     d. If no previous state: record current state, skip event generation
     e. If !wasInside && isInside: create ENTER event, broadcast
     f. If wasInside && !isInside: create EXIT event, broadcast  
     g. Update stored state
```

**The Haversine Formula:**
```
a = sin²(Δlat/2) + cos(lat1) × cos(lat2) × sin²(Δlng/2)
d = 2 × R × atan2(√a, √(1−a))
where R = 6,371,000 meters (Earth's mean radius)
```

---

## Deployment

### MongoDB Atlas
1. Create a free cluster at [mongodb.com/atlas](https://mongodb.com/atlas)
2. Add your IP to Network Access
3. Create a database user
4. Copy the connection string to `MONGODB_URI`

### Render (Backend)
1. Create a new Web Service from your GitHub repo
2. Set Root Directory: `server`
3. Build Command: `npm install`
4. Start Command: `npm start`
5. Add all environment variables from `server/.env`
6. Set `CLIENT_URL` to your Vercel frontend URL

### Vercel (Frontend)
1. Import your GitHub repo
2. Set Root Directory: `client`
3. Build Command: `npm run build`
4. Output Directory: `dist`
5. Add `VITE_API_URL` = your Render backend URL
6. Add `vercel.json` for SPA routing:
```json
{ "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }] }
```

---

## Security Note

This demo does not implement authentication. Before deploying publicly:
- Add JWT or session authentication
- Restrict CORS origins to your production domain
- Tighten rate limits
- Never expose the seed endpoint publicly

---

## Architecture Interview Summary

**Q: How does geofence detection work?**

The backend uses the Haversine formula to compute the great-circle distance between a vehicle's GPS coordinates and a geofence center. If the distance ≤ radius, the vehicle is inside. On every location update, we compare the current state with the persisted previous state (stored in MongoDB's `VehicleGeofenceState` collection). A transition from outside→inside generates an ENTER event; inside→outside generates EXIT. This prevents duplicate events for repeated updates.

**Q: Why persist the geofence state in MongoDB?**

If we kept the inside/outside state only in a JavaScript variable, it would reset on every server restart, causing false ENTER events for vehicles that were already inside the geofence before the restart. MongoDB persistence survives restarts and scales to multiple server instances.

**Q: Why Haversine instead of Euclidean distance?**

Latitude/longitude coordinates lie on a sphere. One degree of longitude is ~111 km at the equator but 0 km at the poles. Euclidean distance on raw degrees would give incorrect results. Haversine accounts for Earth's curvature and gives accurate distances for any two points on the globe.
