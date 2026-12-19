# AeroCast — Backend API

## Overview
This repository contains the Node.js, Express, and MongoDB backend for **AeroCast**, a real-time OB Van Control Room Simulator. The API handles user authentication (JWT + roles), production management, video source management, broadcast take logging, and real-time Socket.io synchronization between the control room (Director) and the audience (Viewer).

## Related Links
- **Backend API:** https://aerocast-backend.onrender.com
- **Frontend Application:** https://aerocast-frontend.onrender.com
- **Frontend Repository:** https://github.com/SjaafarAliKh/AeroCast-frontend

## Technologies Used
- Node.js
- Express.js
- MongoDB
- Mongoose
- JSON Web Tokens (JWT)
- bcrypt
- dotenv
- helmet
- cors
- express-rate-limit
- morgan
- socket.io

## Features
- User registration and login (JWT)
- Role-based user profiles: `director`, `engineer`, `replay_operator` (control room currently owner-scoped)
- Authentication middleware (`verifyToken`)
- Production CRUD with ownership checks
- Source CRUD with owner checks + unique name per production
- Cascade delete (production → sources + take logs)
- Broadcast Take Log (`CUT` / `AUTO` events per production)
- Real-time Socket.io (`/viewer` public read-only, `/control` JWT-protected + owner check)
- `set_pvw` event (persist PVW source)
- `pgm_sync` event (sync playback position, rate, and play/pause without adding `TakeLog` entries)
- Rate Limiting (auth + standard)
- Helmet security headers
- Clear error handling with proper HTTP status codes
- Strong `shareToken` (12-byte base64url) for public viewer access
- Fallback to DB on server restart (`roomState` recovery)

## Project Structure
```text
backend/
├── config/
│   ├── db.js
│   └── socket.js
├── controllers/
│   ├── auth.controller.js
│   ├── production.controller.js
│   ├── source.controller.js
│   └── takeLog.controller.js
├── middleware/
│   ├── verifyToken.js
│   └── rateLimiters.js
├── models/
│   ├── User.js
│   ├── Production.js
│   ├── Source.js
│   └── TakeLog.js
├── routes/
│   ├── auth.routes.js
│   ├── production.routes.js
│   ├── source.routes.js
│   └── takeLog.routes.js
├── .env
├── server.js
└── package.json
```

## Folder Responsibilities
| Folder | Purpose |
|--------|---------|
| config | Database connection and Socket.io setup |
| controllers | HTTP request and response handling |
| middleware | JWT auth, rate limiting |
| models | Mongoose schemas (User, Production, Source, TakeLog) |
| routes | Express route definitions |
| server.js | Express app, Socket.io init, DB connection |

## Getting Started

### Prerequisites
- Node.js
- MongoDB (local or Atlas)

### Installation
1. Clone the repository
```bash
git clone https://github.com/SjaafarAliKh/AeroCast-backend.git
cd AeroCast-backend
```

2. Install dependencies
```bash
npm install
```

3. Create the environment file

Create `.env` in the root directory:
```env
PORT=3000
MONGODB_URI=your-connection-string
CLIENT_URL=http://localhost:5173,https://aerocast-frontend.onrender.com
JWT_SECRET=replace-with-a-strong-random-secret
NODE_ENV=development
```

4. Start the development server
```bash
npm run dev
```

The API should be available at: `http://localhost:3000`

## Database Models

### User
| Field | Type | Rules |
|-------|------|-------|
| username | String | Required, unique, trimmed |
| email | String | Required, unique, lowercase |
| hashedPassword | String | Required, hashed (bcrypt) |
| fullName | String | Required, trimmed |
| role | String | Enum: `director`, `engineer`, `replay_operator` |
| createdAt | Date | Automatic |
| updatedAt | Date | Automatic |

### Production
| Field | Type | Rules |
|-------|------|-------|
| title | String | Required |
| status | String | Enum: `draft`, `live`, `ended` |
| shareToken | String | Unique, 12-byte base64url |
| owner | ObjectId | Ref: User |
| pgmSourceId | ObjectId | Ref: Source (nullable) |
| pvwSourceId | ObjectId | Ref: Source (nullable) |
| programStartedAt | Date | Nullable |
| programMediaTime | Number | Default: `0` (media position in seconds) |
| createdAt | Date | Automatic |
| updatedAt | Date | Automatic |

### Source
| Field | Type | Rules |
|-------|------|-------|
| production | ObjectId | Ref: Production |
| name | String | Required, unique per production |
| videoUrl | String | Required |
| type | String | Enum: `camera`, `replay`, `graphics` |
| status | String | Enum: `ok`, `down` |

### TakeLog
| Field | Type | Rules |
|-------|------|-------|
| production | ObjectId | Ref: Production |
| source | ObjectId | Ref: Source |
| performedBy | ObjectId | Ref: User |
| action | String | Enum: `CUT`, `AUTO` |
| createdAt | Date | Automatic |

## Entity Relationships
- A **User** owns many **Productions**.
- A **Production** has many **Sources** and many **TakeLogs**.
- A **Source** appears in many **TakeLogs**.
- A **User** performs many **TakeLogs**.
- The audience (Viewer) has no account — access is by `shareToken` only.


### Entity Relationship Diagram (ERD)

![AeroCast ERD](docs/aerocast-erd.png)

<summary>Mermaid ER Diagram source</summary>

```mermaid
erDiagram
    USER ||--o{ PRODUCTION : "owns"
    USER ||--o{ TAKELOG : "performs"

    PRODUCTION ||--o{ SOURCE : "contains"
    PRODUCTION ||--o{ TAKELOG : "records"
    PRODUCTION }o--o| SOURCE : "pgmSourceId"
    PRODUCTION }o--o| SOURCE : "pvwSourceId"

    SOURCE ||--o{ TAKELOG : "appears in"

    USER {
        ObjectId _id PK
        String username UK "unique, required"
        String email UK "unique, required"
        String hashedPassword "bcrypt"
        String fullName "required"
        String role "enum: director, engineer, replay_operator"
        Date createdAt
        Date updatedAt
    }

    PRODUCTION {
        ObjectId _id PK
        String title "required"
        String status "enum: draft, live, ended"
        String shareToken UK "unique, 12-byte base64url"
        ObjectId owner FK "ref: User"
        ObjectId pgmSourceId FK "ref: Source"
        ObjectId pvwSourceId FK "ref: Source"
        Date programStartedAt
        Number programMediaTime
        Date createdAt
        Date updatedAt
    }

    SOURCE {
        ObjectId _id PK
        ObjectId production FK "ref: Production"
        String name "unique per production"
        String videoUrl "required"
        String type "enum: camera, replay, graphics"
        String status "enum: ok, down"
        Date createdAt
        Date updatedAt
    }

    TAKELOG {
        ObjectId _id PK
        ObjectId production FK "ref: Production"
        ObjectId source FK "ref: Source"
        ObjectId performedBy FK "ref: User"
        String action "enum: CUT, AUTO"
        Date createdAt
    }
```

## API Base URL
- Local development: `http://localhost:3000`
- Production: `https://aerocast-backend.onrender.com`

## Endpoints

### Auth (`/auth`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/auth/sign-up` | Public | Register a new user |
| POST | `/auth/sign-in` | Public | Login, receive JWT |
| GET | `/auth/me` | Authenticated | Current user profile |

### Productions (`/productions`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/productions` | Authenticated | Create a production |
| GET | `/productions` | Authenticated | List my productions |
| GET | `/productions/:id` | Owner | Production details |
| PUT | `/productions/:id` | Owner | Update title / status |
| DELETE | `/productions/:id` | Owner | Delete (cascade) |

### Sources (`/productions/:productionId/sources`, `/sources/:sourceId`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| POST | `/productions/:productionId/sources` | Owner | Create a source |
| GET | `/productions/:productionId/sources` | Owner | List sources |
| PUT | `/sources/:sourceId` | Owner | Update source |
| DELETE | `/sources/:sourceId` | Owner | Delete source |

### TakeLogs (`/productions/:productionId/takes`)
| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET | `/productions/:productionId/takes` | Owner | List take logs |

### Socket.io Events
| Namespace | Event | Direction | Description |
|-----------|-------|-----------|-------------|
| `/control` | `join_control` | Client → Server | Owner joins control room (by `shareToken`) and receives current `pgm_change` |
| `/control` | `set_pvw` | Client → Server | Persist PVW source |
| `/control` | `cut_pgm` | Client → Server | Instant cut to PGM (logs `TakeLog`, updates `Production`, broadcasts `pgm_change`) |
| `/control` | `auto_pgm` | Client → Server | 1-second AUTO transition with previous-state metadata (broadcasts `pgm_change`) |
| `/control` | `pgm_sync` | Client → Server | Sync playback position, rate, and play/pause (updates `programMediaTime`, broadcasts `pgm_change`) |
| `/control` | `take_logged` | Server → Client | Take log confirmation |
| `/control` | `control_error` | Server → Client | Auth/ownership/validation error |
| `/viewer` | `join_room` | Client → Server | Viewer joins (by `shareToken`) and receives `pgm_change` |
| `/viewer` | `pgm_change` | Server → Client | PGM state update with `serverTime` (cached or DB fallback) |
| `/viewer` | `room_error` | Server → Client | Invalid `shareToken` |

## Status Codes
| Status | Meaning in this API |
|--------|---------------------|
| 200 | Successful request |
| 201 | Resource created |
| 400 | Invalid request / validation error |
| 401 | Authentication required or invalid |
| 403 | Authenticated but not permitted |
| 404 | Resource not found |
| 409 | Resource conflict (duplicate) |
| 429 | Too many requests (rate limit) |
| 500 | Unexpected server error |

## Testing
```bash
npm test
```

*Automated tests are planned for future implementation.*

## Future Enhancements (Stretch Goals)
- Multi-user invite tokens and role-enforced RBAC
- DSK / Scorebug overlay
- Web Audio API (PFL / VU meters)
- Automated tests (Jest + Supertest)

## Author
Sayed Jaafar ([SjaafarAliKh](https://github.com/SjaafarAliKh)).

## Credits
Built as the final project of the Software Engineering Bootcamp at General Assembly Middle East.