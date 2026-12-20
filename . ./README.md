# Task Buddy

Plan Realistically. Work Fairly. Finish On Time.

React + Node/Express + MySQL. This is **release 1** (phases 1 to 4 of the roadmap).

## What works in this release

| Area | Included |
|---|---|
| Accounts | Register, sign in, sign out, profile (name, daily working hours). Passwords hashed (bcryptjs, 12 rounds). JWT sessions. |
| Projects | Create, edit, archive/restore, deadline, add members by email, remove/leave. Owner vs member roles. |
| Tasks | Create, edit, delete, status, priority, due date, **estimate hours**, **next action**, assignee, search, filter, sort, pagination. |
| Kanban | To Do, In Progress, Waiting On, In Review, Done. Drag and drop saved to MySQL. The board reloads from the database after every move. |
| **Today Plan** | Picks up to 5 tasks by deadline, priority, dependencies and your daily hours. Shows **why** each task was chosen, a time-fit bar, and lists what did not fit (nothing is silently dropped). |
| **Deadline feasibility** | Remaining estimated hours vs team hours before the deadline. Feasible / At risk / Unlikely, with reasons and suggested fixes. |
| **Dependencies / Waiting-On** | A task can wait on other tasks. Blocked tasks cannot be started or completed, never appear in the plan, and circular chains are rejected. |
| Comments, activity history | Per task comments; per project activity log. |

## Not built yet (next releases)
Contribution tracker, Focus Mode, calendar, analytics, notifications, weekly summary, badges, password reset by email, email verification, file uploads, real-time updates (Socket.IO), automated API tests.

## Requirements
Node 18+ (20 or 22 recommended) and MySQL 8.0.16+ (CHECK constraints).

## Setup

```bash
# 1. Database (MySQL Workbench: File > Open SQL Script > database/schema.sql > run)
mysql -u root -p < database/schema.sql

# 2. Backend
cd server
cp .env.example .env        # then edit DB_PASSWORD and JWT_SECRET
npm install
npm start                   # http://localhost:3001  (use npm run dev for auto-restart)

# 3. Frontend (new terminal)
cd client
npm install
npm run dev                 # http://localhost:5173
```

Open http://localhost:5173, create an account, create a project, add a few tasks **with estimates and due dates**, then go back to Home.

Unit tests for the planning and feasibility logic (no database needed): `cd server && npm test`.

## Try the signature features
1. Settings: set your daily hours (for example 4).
2. Create a project with a deadline next week; add tasks with estimates, assigned to you.
3. Home shows Today's plan with the reason for each pick and the time-fit bar.
4. Project > Feasibility explains whether the deadline is realistic.
5. Open a task > Waiting on > pick another task. The task becomes Blocked and leaves your plan until the other one is done.

## Structure
```
database/schema.sql        tables, keys, indexes, constraints
server/src/routes          HTTP endpoints, validation (zod), authorization checks
server/src/services        planner.js (pure logic, unit-tested), projectService.js (shared DB helpers)
server/src/middleware      auth, validation, error handling
client/src/pages           Login, Home, Tasks, Projects, ProjectDetail, Settings
client/src/components      Layout, TaskModal, Modal, TaskRow, Logo
client/public/img          the four illustrations (team, focus, board, timeline)
```

## ER diagram
```mermaid
erDiagram
  users ||--o{ project_members : joins
  projects ||--o{ project_members : has
  users ||--o{ projects : owns
  projects ||--o{ tasks : contains
  users ||--o{ tasks : "assigned to"
  tasks ||--o{ task_dependencies : "waits on"
  tasks ||--o{ comments : has
  users ||--o{ comments : writes
  projects ||--o{ activity_logs : records
```
Task health (on track / due soon / overdue / blocked) is calculated on request, not stored, so it can never go stale.

## API (all under /api, JSON `{success, data}` or `{success:false, error:{message, details}}`)
- POST /auth/register, /auth/login; GET, PATCH /auth/me
- GET, POST /projects; GET, PATCH /projects/:id; POST /projects/:id/members; DELETE /projects/:id/members/:userId; GET /projects/:id/feasibility, /projects/:id/activity
- GET, POST /projects/:pid/tasks (q, status, assignee, sort, page, limit)
- GET /tasks/mine; GET, PATCH, DELETE /tasks/:id; POST /tasks/:id/dependencies; DELETE /tasks/:id/dependencies/:depId; POST /tasks/:id/comments
- GET /dashboard (today plan, stats, risk alerts)

## Design decisions worth knowing
- **Authorization is server-side on every route.** A non-member gets 404, not 403, so project ids are not revealed.
- **Concurrent edits:** the client sends the task's `updatedAt`; if someone else changed it, the API returns 409 instead of overwriting.
- **bcryptjs** is used instead of native bcrypt: same hashing, no compiler needed on Windows.
- **Token storage:** the JWT is kept in localStorage for simplicity. Before a public launch, move it to an httpOnly cookie with CSRF protection.
- **Feasibility assumes** each member gives all their daily hours to the project and works Monday to Friday. The screen says so.

## Testing status (honest)
- Planner and feasibility logic: 6 unit tests, passing.
- Backend syntax checked. **The full stack has not been run against a live MySQL or browser yet.** Expect to fix small issues on first run, and send me the exact error.
