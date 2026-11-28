# AgriTwin

**Smart Agriculture Digital Twin & Simulation Platform**

AgriTwin keeps a virtual copy of a farm in sync with simulated IoT sensor data, analyses it with an explainable risk engine, and lets an operator test what-if scenarios before touching the real system.

> Sensor readings are simulated and every risk, yield and recommendation value is a model-based estimate. None of it is guaranteed real-world agricultural advice.

## The Digital Twin workflow

```
Sensor Simulator -> Ingestion -> Digital Twin State -> Real-time Sync (WebSocket)
        -> Analytics + Risk Detection -> What-If Simulation -> Recommended Action
```

The twin is not a set of charts. A backend engine owns the current state of the farm, every plot, crop, sensor, the environment, irrigation and alerts. Sensor updates change that state through controlled backend logic, and the browser only displays what the engine broadcasts.

## Features

- **Operational control-room UI**: persistent collapsible sidebar, dense tables, status indicators, semantic colours (green healthy, amber warning, red critical, blue water), mobile navigation drawer.
- **Interactive farm twin**: 2D plot map driven by live state (condition colour, soil moisture bar, irrigation indicator, rain overlay, heat tag), a plot detail drawer, and an optional lazy-loaded 3D view with automatic fallback to 2D.
- **Live sensors**: 44 simulated sensors (soil moisture, soil and air temperature, humidity, rainfall, pH, light, reservoir level, energy) with search, filters, sorting, details and history.
- **Sensor simulator** with START / PAUSE / RESET and 1x, 2x, 5x, 10x speed. Values evolve physically: moisture falls with heat and light, rises with rain and irrigation, temperature follows a daily cycle.
- **Irrigation**: OFF / AUTO / MANUAL per plot, moisture thresholds, confirmation with duration and water estimate, reservoir tracking, event history.
- **Weather**: simulated environment with rain and heatwave events that change the twin.
- **Alerts**: seven alert types, severity, filtering, sorting, search, acknowledge, resolve, cause, trigger, recommended action and history. Alerts open and resolve automatically as conditions change.
- **Analytics**: moisture, temperature, water, rainfall, crop health, plot comparison and resource efficiency, all computed from stored data.
- **Simulation Lab**: change temperature, rainfall, irrigation, soil moisture and humidity, compare Current / Baseline / Simulated, read the impact analysis and a recommended action. Running never modifies the twin; Apply needs explicit confirmation.
- **Graceful failure handling**: backend down, database down, WebSocket loss, simulator fault and invalid input all produce clear messages.

## Architecture

```
frontend (React, Vite)  <--REST + Socket.IO-->  backend (Express, TypeScript)
                                                   |- Digital Twin Engine (in-memory state)
                                                   |- Sensor Simulator, risk engine, scenario engine
                                                   '- Prisma  ->  PostgreSQL
```

More detail: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Technology

| Layer | Technology |
|-------|------------|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS 4, React Router, Recharts, Framer Motion, React Three Fiber (3D, lazy) |
| Backend | Node.js, Express 5, TypeScript, Socket.IO, Zod |
| Database | PostgreSQL, Prisma 6 |
| Security | Helmet, CORS, rate limiting, Zod validation, environment variables, sanitized errors |
| Tests | Vitest, Supertest, Testing Library |

## Folder structure

```
AgriTwin/
  backend/
    prisma/            schema.prisma, seed.ts
    src/
      digitalTwin/     engine, alert rules, irrigation logic, Prisma store
      simulator/       physics, environment, seeded RNG
      prediction/      risk engine, yield model
      simulation/      what-if scenario engine
      services/ controllers/ routes/ validators/ middleware/
      websocket/ database/ config/ utils/ types/
  frontend/
    src/
      pages/ components/ layouts/ context/ hooks/
      digital-twin/    farm grid, plot drawer, irrigation dialog, 3D view
      simulation/ charts/ services/ types/ utils/
  docs/  tests/  screenshots/
  .env.example  .gitignore  LICENSE  README.md
```

## Installation (Windows PowerShell)

Requirements: Node.js 20 or newer (developed on Node 24), npm, and a PostgreSQL database (local, Docker, or a hosted free instance such as Neon).

```powershell
cd AgriTwin
npm install
npm run install:all
Copy-Item .env.example backend\.env
notepad backend\.env
```

Set `DATABASE_URL` in `backend\.env`. Example formats:

```
postgresql://postgres:postgres@localhost:5432/agritwin?schema=public
postgresql://user:password@ep-example.neon.tech/neondb?sslmode=require&connect_timeout=30
```

The `.env` file must live in `backend\`. Never commit it.

### Environment variables

| Variable | Default | Purpose |
|----------|---------|---------|
| `PORT` | 4000 | API port |
| `NODE_ENV` | development | Set `production` to hide internal error details |
| `CLIENT_URL` | http://localhost:5173 | Allowed browser origin (CORS and WebSocket) |
| `DATABASE_URL` | none | PostgreSQL connection string (required) |
| `SIMULATOR_TICK_MS` | 3000 | Real time between simulator ticks |
| `SIMULATOR_AUTOSTART` | true | Start the simulator when the server starts |
| `SIMULATOR_PERSIST_EVERY` | 5 | Save twin state to the database every N ticks |

### Database setup

```powershell
cd backend
npm run prisma:migrate -- --name init
npm run db:seed
cd ..
```

`prisma:migrate` creates the tables and a `prisma\migrations` folder that you should commit. `db:seed` loads the demo farm (6 plots, 44 sensors, 24 hours of history, irrigation events, alerts). Running the seed again clears and recreates demo data. It is also the way to fully reset the demo.

Useful Prisma commands: `npm run prisma:generate`, `npm run prisma:studio`, `npm run prisma:deploy` (production migrations).

## Running

```powershell
npm run dev
```

This starts the backend on http://localhost:4000 and the frontend on http://localhost:5173. Open http://localhost:5173.

Expected backend output:

```
AgriTwin API running at http://localhost:4000
Health check: http://localhost:4000/api/health
WebSocket: ws://localhost:4000
Environment: development
Database connection verified.
Digital twin initialized.
Sensor simulator running (tick 3000 ms).
```

Run them separately with `npm run dev:backend` and `npm run dev:frontend`. The sensor simulator runs inside the backend; control it from the Dashboard or Settings page, or set `SIMULATOR_AUTOSTART=false` to start paused.

## Testing

```powershell
npm test
npm run type-check
npm run build
```

With the stack running, a live smoke test is available:

```powershell
powershell -ExecutionPolicy Bypass -File tests\smoke-test.ps1
```

See [tests/README.md](tests/README.md).

## How the Simulation Lab works

1. Pick a plot. The lab loads its current state, preferred ranges and current irrigation plan.
2. Adjust temperature, rainfall, irrigation level, humidity and optionally the starting soil moisture.
3. **Run Simulation** projects the plot forward over 12, 24 or 48 hours using the same physics as the live twin, once for the unchanged baseline and once for your scenario. The live twin is read, never written.
4. Results compare Current, Baseline and Simulated values for soil moisture, water usage, crop stress, crop health, risk and estimated yield.
5. The impact analysis explains the result by re-running the model with one factor changed at a time. The recommended action comes from searching irrigation levels for the lowest one that keeps moisture in range.
6. **Apply Scenario** changes the real twin (moisture override, irrigation mode and threshold, a 24-hour microclimate offset) and only after confirmation.


## API overview

All responses are `{ success, message, data }` or `{ success: false, message, errors? }`.

| Method | Route | Description |
|--------|-------|-------------|
| GET | /api/health | API, database and twin status |
| GET | /api/farm | Farm summary |
| GET | /api/plots, /api/plots/:id | Plots with live state, plot detail |
| GET | /api/digital-twin/state | Full live twin snapshot |
| GET | /api/sensors, /api/sensors/readings | Live sensors, history |
| GET | /api/crops | Crops and health evaluation |
| GET, POST | /api/irrigation | Overview, START / STOP / SET_MODE |
| GET | /api/weather | Environment and history |
| POST | /api/weather/events | Trigger rain, heatwave, clear |
| GET | /api/alerts, /api/alerts/:id | List with filters, detail |
| POST | /api/alerts/:id/acknowledge, /resolve | Alert workflow |
| GET | /api/analytics | Trend and comparison data |
| GET, POST | /api/simulations | List, create |
| POST | /api/simulations/:id/run, /apply | Run (read-only), apply (needs `confirm: true`) |
| GET, POST | /api/simulator/* | Status, start, pause, reset, speed, fault injection |

## Limitations

- Sensor data is simulated. The physics and rules are simplified models, not calibrated agronomy.
- Risk scores, yields and recommendations are explainable estimates, not predictions.
- There is no user authentication. A single demo operator is assumed.
- The twin is a single in-memory engine, so run one backend instance.
- Environment events apply farm-wide.

## Future improvements

- Authentication and roles
- Real MQTT or HTTP sensor ingestion
- Weather API integration
- Calibrated crop models
- Docker Compose and cloud deployment guides
- Push notifications for critical alerts

## License

MIT, see [LICENSE](LICENSE).
