# OctoFit Tracker architecture

OctoFit Tracker is a three-tier application for a school fitness program. The starter code includes API contracts and intentionally incomplete implementation points so you can use GitHub Copilot agent mode in a test-driven loop.

![Three-tier OctoFit architecture](../.github/images/octofit-architecture.svg)

## Tier boundaries

- **Presentation tier**: React 19, Vite, React Router, Bootstrap, and a shared API client in `octofit-tracker/frontend/src`.
- **Logic tier**: Express and TypeScript routes/services in `octofit-tracker/backend/src` expose `/api/*` behavior on port `8000`.
- **Data tier**: Mongoose models and seed data in `octofit-tracker/backend/src/models` and `src/scripts/seed.ts` persist to MongoDB on port `27017`.

## Ports and environment rules

- MongoDB: `27017`
- Express API: `8000`
- Vite frontend: `5173`
- The browser calls relative `/api` paths. Vite proxies them to `http://localhost:8000`, so the unauthenticated API port stays private in Codespaces. `VITE_API_BASE_URL` can override the base URL.

## API contract

| Capability | Method and path | Expected behavior |
| --- | --- | --- |
| Activity tracking | `GET /api/activities`, `POST /api/activities` | List and create valid activity records. POST accepts `userId`, `teamId`, `type`, and `minutes`; `userId` and `teamId` must be well-formed IDs for an existing user and team; otherwise respond with a deliberate 4xx (never a 500 from a cast error). A created activity stores the submitted `user`, `team`, `type`, and `minutes` plus computed `points` and `occurredAt`. |
| Teams | `GET /api/teams`, `POST /api/teams` | List and create teams with members. Created and listed teams keep the submitted `name` and `mascot`. Reject a team without a name with `400`. |
| Leaderboard | `GET /api/leaderboard` | Return teams ordered by the sum of their activity points, highest first. Each entry has `teamName`, `totalPoints`, and a 1-based `rank`. |
| Workout suggestions | `GET /api/workouts/suggestions/:userEmail` | Recommend workouts from recent activity patterns for the matching seeded user's email address. The first suggestion's `focus` matches that user's goal or recent activity, with a `reason` explaining why. An email with no matching user returns a deliberate 4xx (for example, `404`). |

## Implementation decisions

- Presentation tier decision: Build four React routes with shared `CapabilityCard` loading/error scaffolding and fetch UI components that use `src/api/client.ts`.
- Logic tier decision: Keep HTTP routing in `src/routes/api.ts` and validation, aggregation, and recommendation behavior in `src/services/octofitService.ts`.
- Data tier decision: Enforce required fields and defaults with Mongoose in `src/models`; use the shared database configuration and stable seed upserts.
- Activity tracking approach: Validate positive minutes and existing user/team references, compute points from minutes, and store the creation timestamp.
- Team management approach: Require a name and mascot, default members to an empty array, validate member ObjectIds and preserve submitted team data.
- Leaderboard approach: Aggregate activity points by team, include teams with zero points, sort by points descending, and assign a 1-based rank.
- Workout suggestions approach: Match a workout to the user's fitness goal or latest activity focus and include an explanatory reason.

## Test plan.

The commands below passed after implementation.

- Data-tier command: `npm run test:data --prefix octofit-tracker/backend` - 5 tests passed; confirms validation and idempotent seeding.
- API command: `npm run test:api --prefix octofit-tracker/backend` - 4 tests passed; confirms activities, teams, leaderboard, and workout suggestions.
- Frontend command: `npm test --prefix octofit-tracker/frontend` - 15 tests passed; confirms loading, success, empty, error, and routing behavior.
- Backend build command: `npm run build --prefix octofit-tracker/backend` - passed TypeScript validation.
- Frontend build command: `npm run build --prefix octofit-tracker/frontend` - passed TypeScript and Vite production build validation.
