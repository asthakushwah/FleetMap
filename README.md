# FleetMap 🚚

A fleet tracking and geofencing platform for monitoring vehicles, managing geographical boundaries, and tracking fleet activity.

**Status:** In Development

## Features
- Fleet dashboard with vehicle statistics
- Vehicle management and status monitoring
- Interactive live vehicle map
- Geofence creation and management
- Geofence events and route deviation tracking
- Simulated real-time vehicle movement

## Tech Stack
- **Frontend:** React, Vite, Tailwind CSS, Leaflet
- **Backend:** Node.js, Express.js, Socket.IO
- **Database:** Supabase (PostgreSQL)
- **Maps:** OpenStreetMap

## Getting Started

**1. Clone the repository**
```bash
git clone https://github.com/asthakushwah/FleetMap.git
cd FleetMap
```

**2. Install dependencies**
```bash
cd client && npm install
cd ../server && npm install
```

**3. Configure environment variables**

Create `client/.env`:
```env
VITE_API_URL=http://localhost:3001/api
```

Create `server/.env`:
```env
PORT=3001
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
CLIENT_URL=http://localhost:5173
```

Run the SQL migration in `server/supabase/migrations/001_initial_schema.sql` using the Supabase SQL Editor.

**4. Start the application**

Backend (Terminal 1):
```bash
cd server
npm run dev
```

Frontend (Terminal 2):
```bash
cd client
npm run dev
```

