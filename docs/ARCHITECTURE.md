# Architecture

## Digital Twin Engine

`backend/src/digitalTwin/twinEngine.ts` is the heart of the system. It holds the live state of the farm in memory and is the only component that changes it.

On every tick the engine:

1. advances simulated time in 5-minute sub-steps (so 10x speed stays numerically stable);
2. evolves the environment (daily temperature and light cycle, random rain events, optional heatwave);
3. for each plot decides irrigation (AUTO threshold logic, MANUAL timed runs, OFF), then advances the plot physics;
4. recomputes crop condition with the risk engine;
5. generates sensor readings with noise, rejecting implausible ones (physical limits, jump size);
6. creates and resolves alerts through a deduplicating diff;
7. persists state (every few ticks, or immediately after important events) and broadcasts one `twin:update` message over Socket.IO.

The engine depends on a small `TwinStore` interface. Production uses `PrismaTwinStore`; tests use an in-memory fake, which is how the engine's behaviour is verified without a database.

## Pure domain modules

| Module | Responsibility |
|--------|----------------|
| `simulator/physics.ts` | Moisture, temperature, humidity, pH, rain accumulation and sensor noise |
| `simulator/environment.ts` | Daily cycle and weather events |
| `prediction/riskEngine.ts` | Water stress, heat stress, excess moisture, stress index, reasons |
| `prediction/yieldModel.ts` | Estimated yield from stress |
| `digitalTwin/alertRules.ts` | Alert conditions, causes, triggers, recommendations, diffing |
| `digitalTwin/irrigationLogic.ts` | Start and stop decisions |
| `simulation/scenarioEngine.ts` | What-if projection, impact reasons, recommended irrigation |

None of them touch the database, so they are fully unit-tested.

## Data flow to the browser

The frontend keeps one `TwinContext` fed by the initial REST snapshot and then by Socket.IO events (`twin:update`, `simulator:status`, `alert:*`, `notification`). Pages read live state from that context; history, alerts, analytics and simulations come from REST.

## Database

PostgreSQL through Prisma. 14 entities: User, Farm, Plot, Crop, Sensor, SensorReading, DigitalTwinState, IrrigationZone, IrrigationEvent, WeatherReading, Alert, Recommendation, Simulation, SimulationResult. `SensorReading` is append-only with an index on sensor and time; history older than 7 simulated days is pruned.

## Performance choices

- Live state is served from memory, so reads do not hit the database.
- Persistence is batched and throttled (`SIMULATOR_PERSIST_EVERY`), with history rows written at 15-minute simulated boundaries.
- History endpoints are time-bounded and downsampled before being sent to the browser.
- One WebSocket message per tick.

## Simulation Lab guarantee

`runSimulation` reads a copy of the plot state and never writes. `applySimulation` requires status `RUN` and `confirm: true`, then calls `engine.applyScenario`. Both behaviours are covered by tests at engine, API and UI level.
