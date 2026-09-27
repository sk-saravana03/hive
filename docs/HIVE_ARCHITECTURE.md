# Hive — System Architecture & Technical Specifications

> **System Designation**: Hive — The Autonomous Institutional Network for Higher Education  
> **Release Engineering Version**: 21.0.0 (Production Freeze)  
> **Target Institution Benchmark**: PSG College of Arts & Science (`psgcas.ac.in`)  
> **Architecture Pattern**: Decoupled MERN + Event-Driven Realtime WebSocket Mesh  

---

## 1. Executive Summary & Architectural Invariants

Hive is a full-stack, enterprise-grade social and professional networking platform designed specifically for higher education institutions. Hive bridges the communication, collaboration, and governance gaps between students, faculty, staff, alumni, and campus leadership.

### Core Architectural Invariants
1. **Strict Canonical User Roles**: The system recognizes exactly five global user roles in `User.role`:
   - `student`: Standard undergraduate and postgraduate students.
   - `staff`: Non-teaching departmental administrators, lab coordinators, and placement officers.
   - `faculty`: Academic faculty members, assistant professors, and professors.
   - `alumni`: Verified graduates and alumni members.
   - `admin`: Central system and platform administrators.
2. **Institutional Governance & Scoped Roles**: Functional leadership (HOD, Dean, Principal, Club Secretary) is modeled dynamically through `OrganizationMembership` and `AcademicAffiliation` collections with scoped permissions rather than polluting global `User.role`.
3. **Zero Synthetic / Mock Data**: Controllers never synthesize default mock records into persistent storage. Queries return authentic data or honest empty arrays `[]`.
4. **Resilient Realtime Topology**: Dual-mode transport via Socket.IO with WebSocket priority, HTTP long-polling fallback, and room-scoped pub/sub multiplexing.

---

## 2. High-Level System Architecture

```mermaid
graph TD
    Client[React 18 + Vite SPA / Tailwind CSS / Lucide Icons]
    Gateway[Express 4.18 Gateway / Helmet / CORS / Compression]
    AuthEngine[JWT Auth + Rate Limiter + Role Invariant Middleware]
    
    subgraph Core Services
        PostSvc[Post & Feed Engine]
        ChatSvc[Realtime Socket.IO Mesh]
        OrgSvc[Institutional & Governance Engine]
        IntelSvc[Graph Personalization & Intelligence]
        SafetySvc[Trust & Automated Moderation]
        ObsSvc[Observability & Health Service]
    end
    
    subgraph Data & Storage Layer
        Mongo[(MongoDB 6.0+ Atlas / Community)]
        CloudStore[Cloudinary / Local File Storage]
        LocalVol[(Persistent Logs / Backups / Snapshots)]
    end

    Client -->|HTTPS REST API / JSON| Gateway
    Client <-->|WSS Realtime Socket.IO| ChatSvc
    Gateway --> AuthEngine
    AuthEngine --> PostSvc
    AuthEngine --> OrgSvc
    AuthEngine --> IntelSvc
    AuthEngine --> SafetySvc
    AuthEngine --> ObsSvc
    
    PostSvc --> Mongo
    ChatSvc --> Mongo
    OrgSvc --> Mongo
    IntelSvc --> Mongo
    SafetySvc --> Mongo
    ObsSvc --> Mongo
    PostSvc --> CloudStore
    ObsSvc --> LocalVol
```

---

## 3. Data Layer & Schema Architecture

MongoDB serves as the primary operational data store. High-frequency query paths are accelerated with targeted compound indexes:

### Critical Compound & Query Indexes
| Collection | Fields Indexed | Purpose |
| :--- | :--- | :--- |
| **posts** | `{ createdAt: -1 }` | Global and public feed pagination |
| **posts** | `{ author: 1, createdAt: -1 }` | User profile feed optimization |
| **posts** | `{ isDeleted: 1, createdAt: -1 }` | Soft-delete filtering in timelines |
| **posts** | `{ tags: 1 }` | Topic and hashtag discovery queries |
| **comments** | `{ post: 1, createdAt: 1 }` | Post discussion thread ordering |
| **comments** | `{ user: 1 }` | User activity and audit lookups |
| **notifications** | `{ recipient: 1, createdAt: -1 }` | User notification inbox ordering |
| **notifications** | `{ recipient: 1, isRead: 1 }` | Unread badge counts and filtering |
| **messages** | `{ conversationId: 1, createdAt: 1 }`| 1-on-1 Direct message timeline |
| **messages** | `{ groupId: 1, createdAt: 1 }` | Channel/Group chat history scrolling |
| **messages** | `{ server: 1, channel: 1, createdAt: 1 }` | Department server channel stream |
| **chatgroups** | `{ organization: 1 }` | Institutional department chat groups |
| **chatgroups** | `{ members: 1 }` | Member group membership lookups |

---

## 4. Realtime Communication Architecture

The realtime communications mesh runs on Socket.IO v4 with bidirectional event multiplexing:

```mermaid
sequenceDiagram
    participant UserA as Student (Client A)
    participant Server as Hive Express/Socket.IO
    participant UserB as Faculty (Client B)
    
    UserA->>Server: Connect (JWT in handshake auth)
    Server-->>UserA: Connection Acknowledged (Join personal room: user:id)
    UserA->>Server: join:channel { serverId, channelId }
    Server-->>UserA: Channel joined
    UserA->>Server: chat:message { channelId, text }
    Server->>Server: Validate & Persist to MongoDB
    Server-->>UserA: chat:message-ack
    Server-->>UserB: chat:new-message (Broadcast to channel room)
    UserB->>Server: chat:typing { channelId, isTyping: true }
    Server-->>UserA: chat:user-typing
```

### Supported Realtime Protocols
1. **Direct Messaging**: Room `dm:<userA>:<userB>` with real-time delivered/read receipts.
2. **Channel & Server Messaging**: Multi-tenant rooms `channel:<serverId>:<channelId>`.
3. **WebRTC Signaling**: Peer-to-peer audio/video call handshakes (`call:invite`, `call:accept`, `call:reject`, `webrtc:signal`, `call:end`).
4. **Presence & Activity Tracking**: Ephemeral heartbeat updates across active campus cohorts.
5. **Live Collaborative Study Sessions**: Synchronized YouTube playback and whiteboarding state.

---

## 5. Security & Trust Architecture

### Authentication & Token Flow
- **Stateless JWT**: Signed using SHA-256 HMAC (`JWT_SECRET`). 7-day expiration with payload containing `userId`, `role`, and `email`.
- **Institutional Domain Pinning**: Optional validation ensuring `@psgcas.ac.in` domain affinity.
- **Role Verification**: Middleware (`protect`, `authorize`) enforces least-privilege access at route level.

### Trust, Safety & Content Moderation Engine (Phase 19)
- **Automated Text Toxicity Heuristics**: Pre-screening posts and comments for harassment, hate speech, and spam.
- **Two-Tier Flagging System**:
  - Community Reporting: Users flag inappropriate content.
  - Automated Escalation: Content with $\ge 3$ flags or high toxicity is auto-quarantined pending moderator or admin review.
- **Audit Trails**: Immutable `ModerationAction` logs recording every approval, warning, ban, and quarantine action.

---

## 6. Observability, Resilience & Disaster Recovery (Phase 20)

### Observability Endpoints
- `GET /api/health`: Light liveness probe for Kubernetes / Docker container orchestrators.
- `GET /api/health/deep`: Comprehensive readiness probe inspecting MongoDB connection state, memory usage, heap allocation, and storage subsystems.
- `GET /api/observability/metrics`: Prometheus-compatible performance metrics, error rate trends, and response time percentiles.
- `GET /api/observability/db-health`: Granular MongoDB stats (opcounters, latency, collection sizing).

### Circuit Breakers & Graceful Degradation
- **Database Fallbacks**: When database latency exceeds 3000ms or connection enters reconnect states, circuit breakers fail fast with HTTP 503 rather than exhausting Node event loops.
- **Automated Snapshots & Backups**: Standalone scripts in `scripts/backup-db.js` and `scripts/restore-db.js` supporting JSON and BSON automated backups.

---

## 7. Data Intelligence & Recommendation Engine (Phase 18)

- **Collaborative Filtering & Content Similarity**: Recommends academic peers, study groups, and campus clubs based on department affinity, mutual connections, and shared project tags.
- **Alumni Mentorship Matching**: Algorithmic scoring linking students seeking industry domains (e.g. AI, Full-Stack, Cloud) with matching verified alumni mentors.
- **Institutional Intelligence**: Aggregated, deanonymized cohort engagement indices empowering department heads to track extracurricular vitality.

---

## 8. Frontend Engineering & Design System

- **Framework**: React 18 with Vite 5.x.
- **Styling**: Tailwind CSS with custom glassmorphism design tokens (Dark Obsidian Palette `#0B0F17`, Neon Indigo Accent `#6366F1`, Emerald Success `#10B981`).
- **State Architecture**: Context API (`AuthContext`, `NotificationContext`) combined with localized optimistic updates.
- **Accessibility (a11y)**: WCAG 2.1 AA compliant color contrast ratios, keyboard navigation traps, ARIA roles, and screen-reader status live regions.
- **Production Asset Bundling**: Manual vendor chunks (`vendor-react`, `vendor-ui`, `vendor-charts`) yielding compressed, sub-250KB initial loads.

