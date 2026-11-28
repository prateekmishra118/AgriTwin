# Tests

Automated tests live next to the code they verify:

| Area | Location | Runner |
|------|----------|--------|
| Sensor simulation physics, environment | `backend/src/simulator/*.test.ts` | Vitest |
| Risk engine, yield model | `backend/src/prediction/*.test.ts` | Vitest |
| Alert rules, irrigation logic | `backend/src/digitalTwin/*.test.ts` | Vitest |
| Digital Twin engine (updates, irrigation effects, alerts, failures) | `backend/src/digitalTwin/twinEngine.test.ts` | Vitest |
| Simulation Lab calculations | `backend/src/simulation/*.test.ts` | Vitest |
| Critical API routes and validation | `backend/src/routes/api.test.ts` | Vitest + Supertest |
| Frontend components, pages, API client | `frontend/src/**/*.test.{ts,tsx}` | Vitest + Testing Library |

Run everything from the project root:

```powershell
npm test
```

## Live smoke test

`smoke-test.ps1` exercises a running backend (database seeded, server started with `npm run dev`):

```powershell
powershell -ExecutionPolicy Bypass -File tests\smoke-test.ps1
```

It checks health, the live twin, simulator controls, irrigation, the Simulation Lab guarantee that running a scenario does not modify the twin, and the confirmation requirement for applying one.
