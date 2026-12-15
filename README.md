# AeroCast Backend API

## Overview
Node.js, Express and MongoDB REST API for **AeroCast**, a web-based simulator of a TV broadcast control room (OB Van). A Director creates a live **Production**, adds video **Sources** (CAM1, CAM2, EVS Replay), switches between Preview (PVW) and Program (PGM), and shares a QR code so the audience can watch only the Program output.

The API handles JWT authentication, role management (Director, Engineer, Replay Operator), Production CRUD, and Source CRUD. Real-time synchronization is planned on top of it.

## Related Links
- **Live App:** [Insert Render URL]
- **Frontend Repository:** [Insert Frontend GitHub Link]

## Technologies Used
- Node.js and Express
- MongoDB and Mongoose
- JSON Web Tokens (JWT)
- bcrypt
- CORS
- dotenv

## Features
- Sign-up, sign-in and token verification with JWT
- Role management: `director`, `engineer`, `replay_operator`
- Full CRUD for Productions
- Full CRUD for Sources (cameras, replay, graphics)
- Owner authorization: only the creator of a production can change it or its sources
- A unique, random `shareToken` for each production, used for the audience link and QR code

## Project Structure
```text
server/
├── config/          # Database connection
├── controllers/     # Request handling (auth, productions, sources)
├── middleware/      # JWT verification
├── models/          # Mongoose schemas (User, Production, Source)
├── routes/          # Express route definitions
├── server.js        # Entry point
└── package.json
```

## Getting Started

### Prerequisites
- Node.js
- MongoDB locally or a MongoDB Atlas account

### Installation
1. Clone the repository
```bash
git clone [Insert Backend GitHub Link]
cd aerocast-backend
```
2. Install dependencies
```bash
npm install
```
3. Create a `.env` file in the root directory
```env
PORT=3000
MONGODB_URI=your-connection-string
JWT_SECRET=a-long-random-secret
CLIENT_URL=http://localhost:5173
```
4. Start the development server
```bash
npm run dev
```
The API runs at `http://localhost:3000`.

## Database Models

### User
| Field | Type | Rules |
| :--- | :--- | :--- |
| username | String | Required, unique |
| email | String | Required, unique |
| hashedPassword | String | Required, hashed with bcrypt |
| role | String | Enum: `director`, `engineer`, `replay_operator` |

### Production
| Field | Type | Rules |
| :--- | :--- | :--- |
| title | String | Required |
| status | String | Enum: `draft`, `live`, `ended` |
| shareToken | String | Unique, random, generated on creation |
| owner | ObjectId | Ref: User |
| pgmSourceId | ObjectId | Ref: Source, the source currently on Program |
| pvwSourceId | ObjectId | Ref: Source, the source currently on Preview |

### Source
| Field | Type | Rules |
| :--- | :--- | :--- |
| production | ObjectId | Ref: Production |
| name | String | Required, unique per production (CAM1, CAM2, EVS) |
| videoUrl | String | Required |
| type | String | Enum: `camera`, `replay`, `graphics` |
| status | String | Enum: `ok`, `down` |

### Entity Relationships
```mermaid
erDiagram
    USER ||--o{ PRODUCTION : owns
    PRODUCTION ||--o{ SOURCE : has
    PRODUCTION ||--o{ TAKELOG : has
    SOURCE ||--o{ TAKELOG : "appears in"
    USER ||--o{ TAKELOG : performs
    PRODUCTION |o..o| SOURCE : "current PGM"
    PRODUCTION |o..o| SOURCE : "current PVW"
```
- A User owns many Productions, and each Production has one owner.
- A Production has many Sources, and each Source belongs to one Production.
- A Production has many TakeLogs (planned).
- A Source can appear in many TakeLogs (planned).
- A User performs many TakeLogs (planned).
- A Production references at most one Source as current PGM and one as current PVW.
- The audience (Viewer) has no account and accesses a production through its `shareToken`.

## API Endpoints

### Auth
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| POST | /auth/sign-up | Public | Register a user with a role |
| POST | /auth/sign-in | Public | Sign in and receive a JWT |

### Productions
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| POST | /productions | Authenticated | Create a production |
| GET | /productions | Authenticated | List my productions |
| GET | /productions/:id | Owner | Get production details |
| PUT | /productions/:id | Owner | Update a production |
| DELETE | /productions/:id | Owner | Delete a production |

### Sources
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| POST | /productions/:productionId/sources | Owner | Add a source |
| GET | /productions/:productionId/sources | Owner | List the sources of a production |
| PUT | /sources/:sourceId | Owner | Update a source |
| DELETE | /sources/:sourceId | Owner | Delete a source |

## Status Codes
| Code | Meaning |
| :--- | :--- |
| 200 | Successful request |
| 201 | Resource created |
| 400 | Validation error |
| 401 | Authentication required or invalid token |
| 403 | Authenticated but not the owner |
| 404 | Resource not found |
| 409 | Conflict, for example a duplicate source name |
| 500 | Unexpected server error |

## Future Enhancements
- Socket.io for real-time PVW and PGM synchronization with the audience
- TakeLog model to record every CUT and AUTO
- Public read-only route for viewers by `shareToken`
- Security hardening: Helmet and rate limiting

## Author
Sayed Jaafar ([SjaafarAliKh](https://github.com/SjaafarAliKh)). Final project of the Software Engineering Bootcamp at General Assembly.