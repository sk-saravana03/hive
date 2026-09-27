# 🐝 Hive — College Professional & Social Networking Platform

[![Node.js](https://img.shields.io/badge/Node.js-v18%2B-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-v18.2-blue.svg)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-v5.4-purple.svg)](https://vitejs.dev/)
[![Express](https://img.shields.io/badge/Express-v4.19-lightgrey.svg)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%20v8.3-green.svg)](https://www.mongodb.com/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-v4.8-black.svg)](https://socket.io/)
[![Test Suites](https://img.shields.io/badge/Automated%20Tests-28%2F28%20PASS-brightgreen.svg)](#testing)
[![Production Build](https://img.shields.io/badge/Vite%20Build-Passing-brightgreen.svg)](#production-build)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

---

## Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [User & Role Architecture](#user--role-architecture)
- [Community Architecture](#community-architecture)
- [Social/Feed System](#socialfeed-system)
- [Media & Document Pipeline](#media--document-pipeline)
- [Messaging & Realtime](#messaging--realtime)
- [Events & Notifications](#events--notifications)
- [Search & Discovery](#search--discovery)
- [Connections & Following](#connections--following)
- [Privacy & Security](#privacy--security)
- [Technology Stack](#technology-stack)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [Installation](#installation)
- [Environment Variables](#environment-variables)
- [Running the Application](#running-the-application)
- [Testing](#testing)
- [Production Build](#production-build)
- [Deployment](#deployment)
- [Future Scope](#future-scope)

---

## Overview

**Hive** is a full-stack, autonomous institutional networking and professional communication ecosystem engineered specifically for higher education institutions. Rather than adopting generic public social network patterns, Hive accurately mirrors authentic collegiate hierarchies, academic department structures, student governance, campus event lifecycles, and alumni mentorship pipelines.

Hive directly connects three primary campus constituencies:
* **Students**: Course peer groups, academic clubs, project collaborations, campus events, discussions, and alumni networking.
* **Alumni**: Verified graduate directory, career postings, 1-on-1 student mentorship, and departmental alumni associations.
* **Staff / Faculty**: Departmental broadcast channels, circular distribution, academic governance, student supervision, and event management.

The platform is designed and benchmarked around **PSG College of Arts & Science** (PSGCAS, Coimbatore, India — `psgcas.ac.in`) as its primary operational reference model.

---

## Key Features

* **Institutional Domain Identity**: Automatic email-based role discovery and validation ensuring exclusively verified campus members participate.
* **Filter-First Search Engine**: Category filters (`All`, `Posts`, `People`, `Communities`) and sub-filters are immediately visible before entering search terms, sending combined queries directly to the backend database.
* **Discord-Inspired Fixed Viewport Chat**: Zero page-level overflow (`100vh` fixed layout) with independent cross-browser invisible scrollbars, academic batch groups, voice lounges, and mobile toggle drawer.
* **Authentic Profile Messaging**: Profile-to-message routing (`openConversation(profileUserId)`) dynamically resolves deterministic direct message channels between authentic users with zero hardcoding.
* **Icon-Based Connection Handshake**: Three-stage connection state machine: `🤛` (Send Request) ➔ `🤜🤛` (Accept & Mutual Follow) ➔ `🫷` (Reject).
* **Independent Following**: Users can follow (`👀 Follow` / `Unfollow`) creators and peers independently of connection status.
* **Automated Event Lifecycle**: Event posts stay active through event execution and remain accessible for a **7-day post-event retention window**, after which the backend cron automatically archives them from active feeds.
* **Multi-Interval Event Reminders**: Background scheduler automatically dispatches notifications to interested attendees at 4 precise milestones: **1 day before**, **event-day morning (08:00)**, **2 hours before**, and **30 minutes before**.
* **Custom HTML5 Video Player**: Custom scrubber bar, play/pause, seek, volume/mute, playback speed selector (0.5x, 1x, 1.25x, 1.5x, 2x), theater mode, and full-screen support.
* **Multi-Page PDF Viewer**: Native canvas-based multi-page presentation powered by `pdfjs-dist` with page navigation controls.
* **Scoped Departmental Governance**: Leadership roles (HOD, Club President, Placement Director) are scoped to their respective organizations, preventing global privilege escalation.
* **WebRTC Peer Calling**: Low-latency direct peer-to-peer audio and video calls over WebRTC mesh with live camera and mute signaling.

---

## User & Role Architecture

Hive strictly enforces a structured identity foundation where a user's global role is automatically determined upon registration from their verified institutional email:

```text
                               Email Address
                                     │
         ┌───────────────────────────┼───────────────────────────┐
         ▼                           ▼                           ▼
ROLLNUMBER@psgcas.ac.in       name@psgcas.ac.in          Other Email Domains
   (e.g., 24MCA001@...)        (e.g., faculty@...)        (e.g., user@alumni.com)
         │                           │                           │
         ▼                           ▼                           ▼
     [Student]                [Staff / Faculty]               [Alumni]
```

### Role Determination Rules
* **Student**: Roll number formatted emails under institutional domain (`^[0-9]{2}[A-Za-z]{2,5}[0-9]{3,4}@psgcas\.ac\.in$`).
* **Staff / Faculty**: Alphabetical staff/faculty names under institutional domain (`^[a-zA-Z._-]+@psgcas\.ac\.in$`).
* **Alumni**: Graduated students registering via personal or corporate emails outside the active student domain.
* **Admin**: Privileged system-level role reserved for infrastructure operations, platform moderation, and compliance management.

> **Note**: Users **never** manually choose their role from a dropdown during registration. The backend parser deterministically classifies and assigns the role from their email address.

### Scoped Leadership (HOD & Leads)
To prevent privilege contamination:
* **HOD (Head of Department)** is **not** a global user role. It is a scoped departmental responsibility managed via `OrganizationMembership`.
* A faculty member has `role: 'faculty'` globally, and holds `role: 'head_of_department'` within their specific Department organization (e.g. *Department of Computer Applications*).

---

## Community Architecture

Hive structures collegiate communication into a clean four-tier hierarchy:

```text
Community
  └── Channels
        └── Groups
              └── Conversations
                    └── Messages
```

### Community Types
1. **Department**: Official academic hubs (e.g., *Computer Applications (MCA)*, *Mathematics*, *Commerce*). Governed by scoped HODs and faculty advisors.
2. **Club**: Recognized student co-curricular and extracurricular bodies (e.g., *Robotics and AI Club*, *Fine Arts Club*, *Literary Society*).
3. **Management**: Administrative and campus-wide bodies (e.g., *Placement Cell*, *Dean's Office*, *Controller of Examinations*).

### Membership vs Role
* **Global Role**: Dictates baseline permissions (e.g. Students cannot create official department announcements).
* **Community Membership**: Represents active enrollment in an organization (`member`, `moderator`, `lead`).
* **Community Permissions**: Controls intra-community capabilities (e.g. only department leads can create official batch channels or remove members).

---

## Social/Feed System

The campus social feed supports diverse post types tailored for academic and campus life:

| Post Type | Capabilities |
| :--- | :--- |
| **Text** | Formatted campus thoughts, academic queries, and general updates. |
| **Image** | High-resolution photography, event posters, and campus artwork. |
| **Video** | Campus documentaries, project demos, and technical walkthroughs rendered in the custom Hive video player. |
| **Document** | Academic papers, notes, and circulars presented with multi-page PDF navigation. |
| **Poll** | Single-choice and multiple-choice voting with real-time tally percentages. |
| **Event** | Official campus events with date, time, venue, interested attendee counter, and automated reminders. |

### Social Interactions
* **Reactions & Likes**: Real-time reaction toggling with optimistic UI updates.
* **Comments & Nested Replies**: Threaded discussions with parent-child relationship tracking.
* **@Mentions**: Autocomplete tagging of campus members (`@username`) generating real-time notification records.
* **#Hashtags**: Automated hashtag extraction and index-backed keyword aggregation.
* **Bookmarks / Saves**: Personal reference archive saved per authenticated user.
* **Audience Visibility Scopes**: Visibility options include `institution` (entire campus), `department` (department peers only), and `personal` (connections & followers only).

---

## Media & Document Pipeline

### Custom HTML5 Video Player
Video posts in Hive are powered by an in-house custom video player component:
* **Playback Controls**: Custom play/pause overlay, seek scrubber bar, and elapsed/remaining duration counters.
* **Volume Management**: Fluid volume slider with one-click audio mute/unmute.
* **Speed Selection**: Dynamic playback speed switcher (`0.5x`, `1x`, `1.25x`, `1.5x`, `2x`).
* **Display Modes**: In-feed inline view, theater mode, and native full-screen integration.

### Document & PDF Presentation
* Multi-page PDF documents are processed and rendered via `pdfjs-dist`.
* Allows sequential page turning, zoom levels, and page jump navigation directly within the post card without forcing external downloads.

---

## Messaging & Realtime

Hive features a Discord-inspired fixed-viewport messaging workspace:

```text
┌────────────────────────────────────────────────────────────────────────┐
│                              TOP BAR                                   │
├────────────┬────────────────────────┬──────────────────────────────────┤
│ Space Bar  │ Channel / Group List   │ Active Conversation Area         │
│            │                        │                                  │
│  [DM]      │ # mca-2026-batch       │  User A: Hey team!               │
│  [Dept]    │ # project-reviews      │  User B: Guidelines attached.    │
│  [Clubs]   │ 🔊 Voice Lounge        │                                  │
│     ↕      │           ↕            │                ↕                 │
│  (scroll)  │        (scroll)        │             (scroll)             │
│            │                        ├──────────────────────────────────┤
│            │                        │ Composer: [ Type message... ] 📎 │
└────────────┴────────────────────────┴──────────────────────────────────┘
```

* **Fixed Viewport Architecture**: Root container locked to `100vh; overflow: hidden`, preventing page-level scrollbar expansion.
* **Invisible Scrollbars**: Space bar, channel list, message stream, and member panel scroll smoothly via wheel, trackpad, touch, and keyboard with completely hidden scrollbars across all browsers (`scrollbar-width: none; -ms-overflow-style: none; ::-webkit-scrollbar: none;`).
* **Profile-to-Message Integration**: Clicking **Message** on any user's profile executes `openConversation(profileUserId)`, opening or creating the deterministic direct conversation between the logged-in user and the profile owner.
* **Realtime Socket.IO Events**: Immediate message delivery, typing indicators, active presence heartbeats, read receipts, and voice signaling.
* **WebRTC Voice Lounges**: Persistent departmental voice channels with participant state synchronization and mute/camera controls.

---

## Events & Notifications

### Event Lifecycle State Machine
Campus events follow an automated backend lifecycle based on actual start and end timestamps:

```text
  [Upcoming]
      │
      │ Event start time reached
      ▼
   [Started]
      │
      │ Event end time reached
      ▼
    [Ended]
      │
      │ 7 Days Post-Event Retention Window
      ▼
  [Archived] ──> Soft-deleted from public feeds & search results
```

1. **Active Window**: While `Upcoming`, `Started`, or `Ended` (< 7 days), the event appears in feeds, search results, and calendar views.
2. **7-Day Retention**: Following `event.endDate`, the post remains visible for 7 days so students and faculty can review photos, outcomes, and comments.
3. **Automatic Archive**: After exactly 7 days from `event.endDate`, the backend scheduled engine soft-archives the event post (`isArchived: true`), cleanly removing it from public feeds while preserving audit and analytics references.

### Interested Reminders (Cron Engine)
When a user clicks **Interested**, Hive records their attendance interest and registers them for automated multi-interval reminders:
* **1 Day Before**: Dispatched 24 hours prior to event start.
* **Event-Day Morning**: Dispatched at 08:00 AM on the day of the event.
* **2 Hours Before**: Dispatched 120 minutes prior to event start.
* **30 Minutes Before**: Final reminder dispatched 30 minutes prior to event start.

---

## Search & Discovery

Hive implements a **Filter-First** search architecture. Category selection and filters are immediately interactive before typing a search term:

```text
Search Query: [                        ]

Category:
[ All ]  [ Posts ]  [ People ]  [ Communities ]

Filters (dynamically update per category):
• Posts:       [ All Types ] [ Text ] [ Image ] [ Video ] [ Document ] [ Poll ] [ Event ]
• People:      [ All Roles ] [ Student ] [ Alumni ] [ Staff / Faculty ]
• Communities: [ All Types ] [ Department ] [ Club ] [ Management ]

Sort:
[ Relevance ▼ ]  [ Newest ]  [ Oldest ]  [ Name (A-Z) ]  [ Name (Z-A) ]
```

* **Server-Side Enforcement**: Selected filters are passed as query parameters (`?q=...&category=...&postType=...&role=...&communityType=...&sort=...`) directly to MongoDB, eliminating client-side memory filtering.
* **Zero-Query Filtering**: Selecting a category/filter without typing a keyword returns accurate filtered results (e.g. `category=communities&communityType=department` returns all departments).
* **Relationship-Based Discovery**: Searching for a department name under `People` returns users enrolled in that department via `OrganizationMembership`.
* **Private Entity Isolation**: Private groups and hidden profiles (`searchVisibility: false`) are strictly omitted from search results for unauthorized users.
* **Forum Separation**: Academic Discussion Q&A operates as an independent dedicated module, separated from generic social search.

---

## Connections & Following

Hive separates professional networking from casual content following:

### 1. Connection Handshake (Icon-Based)
Formal connections require reciprocal consent and follow a three-state handshake:

```text
User A clicks 🤛 (Send Request)
         │
         ▼
    [Pending]
         │
    ┌────┴──────────────────────────┐
    ▼                               ▼
User B clicks 🤜🤛 (Accept)    User B clicks 🫷 (Reject)
    │                               │
    ▼                               ▼
[Connected]                   [No Connection]
(Mutual follow activated)
```

* **Send Request (`🤛`)**: Dispatches a connection request notification to the recipient.
* **Accept Request (`🤜🤛`)**: Confirms connection, establishes bilateral connected status, and automatically enables mutual following.
* **Reject Request (`🫷`)**: Declines the pending connection request.

### 2. Following System (`👀 Follow`)
* Unilateral subscription to a user's public and departmental posts.
* Users can follow faculty, student leaders, or alumni without needing a formal connection handshake.

---

## Privacy & Security

* **Direct Message Privacy**: Users can restrict who can send them DMs via Settings:
  * `Everyone`: Any authenticated student, faculty, or alumni.
  * `Connected Only`: Only users with confirmed `Connected` status.
  * `Nobody`: Completely disables inbound direct messages with an explicit restriction banner.
* **Search Visibility**: Users can toggle public discoverability in their privacy settings.
* **Stateless JWT Authentication**: Tokens signed with HS256, verified per request via Express middleware.
* **Password Hashing**: `bcryptjs` salted password storage with pre-save validation hooks.
* **Blocked Users Filter**: Blocked accounts are mutually excluded from social feeds, mentions, search results, and direct messaging.
* **Content Safety**: Text toxicity screening flags offensive submissions and routes them to moderation queues.
* **Security Headers & CORS**: Origin-restricted Cross-Origin Resource Sharing.

---

## Technology Stack

### Frontend
* **Core Framework**: React 18.2 (Functional Components & Hooks)
* **Build Tool**: Vite 5.2 / 5.4
* **Routing**: React Router DOM 6.22
* **HTTP Client**: Axios 1.6
* **Icons**: Lucide React
* **Document Engine**: PDF.js (`pdfjs-dist` 6.3)
* **Realtime Client**: Socket.IO Client 4.8

### Backend
* **Runtime**: Node.js (v18+)
* **Framework**: Express 4.19
* **Database**: MongoDB 7+ (via Mongoose 8.3 ODM)
* **Realtime Engine**: Socket.IO 4.8 (WebSockets + Polling fallback)
* **Authentication**: JSON Web Tokens (`jsonwebtoken` 9.0) & `bcryptjs` 2.4
* **Scheduled Engine**: Node-cron background worker for event lifecycle and reminders
* **Push Notifications**: Web-Push 3.6 (VAPID protocol)

---

## System Architecture

```mermaid
flowchart TD
    subgraph Client["Client (React 18 + Vite)"]
        UI["Web Interface"]
        VPlayer["Custom Video Player"]
        PDFView["PDF.js Multi-Page Viewer"]
        SockClient["Socket.IO Client"]
    end

    subgraph Server["Server (Node.js + Express)"]
        API["REST API Router"]
        AuthMid["JWT Auth Middleware"]
        SearchCtrl["Filter-First Search Controller"]
        EventCtrl["Event Lifecycle Engine"]
        CronSched["Background Cron Scheduler"]
        SockServer["Socket.IO Server"]
    end

    subgraph Data["Data Storage & Streaming"]
        Mongo[("MongoDB Database")]
        WebRTC["WebRTC Mesh (P2P Audio/Video)"]
    end

    UI --> API
    SockClient <--> SockServer
    API --> AuthMid --> SearchCtrl & EventCtrl
    CronSched --> EventCtrl
    SearchCtrl & EventCtrl --> Mongo
    SockServer --> Mongo
    UI <--> WebRTC
```

---

## Project Structure

```text
hive/
├── client/                             # React 18 + Vite Frontend
│   ├── public/                         # Static assets and favicon
│   ├── src/
│   │   ├── components/                 # Reusable UI components
│   │   │   ├── AppLayout.jsx           # Fixed-viewport workspace container
│   │   │   ├── AppSidebar.jsx          # Collapsible navigation sidebar
│   │   │   ├── TopBar.jsx              # Global header and notifications
│   │   │   └── ...
│   │   ├── context/                    # React Context providers (Auth, Socket)
│   │   ├── pages/                      # Application route views
│   │   │   ├── HomePage.jsx            # Social feed and post creation
│   │   │   ├── MessagesPage.jsx        # Fixed-viewport Discord-style chat
│   │   │   ├── SearchPage.jsx          # Filter-first search engine
│   │   │   ├── ProfilePage.jsx         # Profile, handshake connections, follow
│   │   │   ├── EventsPage.jsx          # Event calendar and ticketing
│   │   │   └── ...
│   │   ├── index.css                   # Global styles and design system
│   │   └── main.jsx                    # Vite application entrypoint
│   ├── .env.example                    # Frontend environment configuration template
│   ├── package.json                    # Frontend package dependencies
│   └── vite.config.js                  # Vite build and development configuration
│
├── server/                             # Node.js + Express Backend
│   ├── config/                         # Database and environment configurations
│   ├── controllers/                    # REST API route controllers
│   │   ├── authController.js           # Email parsing and role assignment
│   │   ├── postController.js           # Post types, likes, comments, events
│   │   ├── searchController.js         # Filter-first search and aggregations
│   │   ├── messageController.js        # Direct messages, channels, batch groups
│   │   └── ...
│   ├── middleware/                     # Authentication and security middleware
│   ├── models/                         # Mongoose data schemas
│   │   ├── User.js                     # User account, role, privacy settings
│   │   ├── Post.js                     # Multi-type posts and embedded events
│   │   ├── Organization.js             # Departments, clubs, management
│   │   ├── OrganizationMembership.js   # Scoped governance memberships
│   │   ├── Conversation.js             # 1-on-1 direct message conversations
│   │   ├── Message.js                  # Chat messages and attachments
│   │   ├── ChatGroup.js                # Department channels and batch groups
│   │   └── Notification.js             # System and reminder notifications
│   ├── routes/                         # Express API route declarations
│   ├── uploads/                        # Local file uploads directory (.gitkeep)
│   ├── .env.example                    # Backend environment configuration template
│   ├── package.json                    # Backend package dependencies
│   └── server.js                       # Express server and Socket.IO entrypoint
│
├── scratch/                            # Empirical Automated Test Suites (1-28)
│   ├── run-all-suites.js               # Master regression test harness
│   ├── test-architecture-system.js     # Suite 1: Master Architecture
│   ├── ...                             # Suites 2-27
│   └── test-profile-networking-system.js # Suite 28: Profiles, Handshake, Privacy
│
├── docs/                               # Architecture and system documentation
├── .gitignore                          # Git repository ignore rules
├── LICENSE                             # MIT Open Source License
└── README.md                           # Comprehensive documentation
```

---

## Installation

### Prerequisites
* **Node.js**: v18.0.0 or higher
* **npm**: v9.0.0 or higher
* **MongoDB**: v6.0 or higher (Local instance or MongoDB Atlas cluster)

### Step 1: Clone the Repository
```bash
git clone https://github.com/sk-saravana03/hive.git
cd hive
```

### Step 2: Install Backend Dependencies
```bash
cd server
npm install
```

### Step 3: Install Frontend Dependencies
```bash
cd ../client
npm install
```

---

## Environment Variables

### Backend Configuration (`server/.env` or root `.env`)
Create a `.env` file in the `server/` directory (or use `.env.example` as a template):

```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/hive_college_db
JWT_SECRET=your_secure_random_jwt_secret_key_minimum_32_characters
COLLEGE_DOMAIN=psgcas.ac.in
CLIENT_URL=http://localhost:5173

# Optional: Cloudinary Storage for media uploads
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

# Optional: Google OAuth
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
```

### Frontend Configuration (`client/.env`)
Create a `.env` file in the `client/` directory:

```env
VITE_API_BASE_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
VITE_COLLEGE_DOMAIN=psgcas.ac.in
```

---

## Running the Application

### Development Mode

1. **Start the Backend Server**:
   ```bash
   cd server
   npm run dev
   ```
   *The backend starts at `http://localhost:5000` with hot-reloading via Nodemon.*

2. **Start the Frontend Client**:
   ```bash
   cd client
   npm run dev
   ```
   *The frontend starts at `http://localhost:5173` via Vite.*

---

## Testing

Hive includes **28 comprehensive automated empirical test suites** verifying every backend endpoint, socket event, database transaction, and security constraint.

To execute the complete regression test suite:

```bash
node scratch/run-all-suites.js
```

### Verified Test Suite Results

```text
========================================================================
         HIVE REGRESSION HARNESS: RUNNING ALL 28 TEST SUITES            
========================================================================
Running Suite  1: Master Architecture Contract                 ... ✅ PASS
Running Suite  2: Chat Connectivity & Socket Isolation         ... ✅ PASS
Running Suite  3: Post & Repost Ecosystem                      ... ✅ PASS
Running Suite  4: Identity & Authentication                    ... ✅ PASS
Running Suite  5: Organization Governance & Roles              ... ✅ PASS
Running Suite  6: Social Feed & Ranking                        ... ✅ PASS
Running Suite  7: Communities & Discussion Forums              ... ✅ PASS
Running Suite  8: Direct & Group Messaging                     ... ✅ PASS
Running Suite  9: Messaging Completion & Threading             ... ✅ PASS
Running Suite 10: Audio/Video WebRTC Calls                     ... ✅ PASS
Running Suite 11: Notifications & Dispatch System              ... ✅ PASS
Running Suite 12: Search, Tagging & Discovery                  ... ✅ PASS
Running Suite 13: Alumni Directory & Mentorship                ... ✅ PASS
Running Suite 14: Campus Events & Ticketing                    ... ✅ PASS
Running Suite 15: Connections & Profiles Networking            ... ✅ PASS
Running Suite 16: Settings, Security & Privacy Controls        ... ✅ PASS
Running Suite 17: Dashboard Analytics & Intelligence           ... ✅ PASS
Running Suite 18: Reports Generation & Data Export             ... ✅ PASS
Running Suite 19: Production Hardening & Reliability           ... ✅ PASS
Running Suite 20: Complete Frontend UX & E2E User Flows        ... ✅ PASS
Running Suite 21: Advanced Admin & Institutional Governance    ... ✅ PASS
Running Suite 22: Advanced Data Intelligence & Personalization ... ✅ PASS
Running Suite 23: Trust, Safety & Moderation Platform          ... ✅ PASS
Running Suite 24: Observability, Reliability & Disaster Recovery... ✅ PASS
Running Suite 25: Final Product Validation & Production Freeze ... ✅ PASS
Running Suite 26: Automatic Role Assignment by Email           ... ✅ PASS
Running Suite 27: Event Lifecycle, Reminders & Video Player    ... ✅ PASS
Running Suite 28: Profile Messaging, Connection, Follow & Privacy... ✅ PASS
========================================================================
HARNESS RESULTS: 28/28 SUITES PASSED | 0 FAILED
========================================================================
```

---

## Production Build

To compile the frontend application for production:

```bash
cd client
npm run build
```

The compiled assets will be generated in `client/dist/`:
```text
✓ 1629 modules transformed
dist/index.html                          1.11 kB │ gzip:   0.62 kB
dist/assets/pdf.worker-TGcf_-kp.mjs  2,228.49 kB
dist/assets/index-FKKGNFqf.css           6.09 kB │ gzip:   1.64 kB
dist/assets/index-CgcBpFjL.js        1,371.40 kB │ gzip: 347.79 kB
✓ built in 6.80s
```

---

## Deployment

### Full-Stack Node.js Deployment
In production, Express can serve the compiled Vite frontend as static files:

1. Build the client:
   ```bash
   cd client && npm run build
   ```
2. Configure `server/server.js` to serve `client/dist` statically when `NODE_ENV=production`.
3. Set environment variables on the production server.
4. Launch with process manager:
   ```bash
   pm2 start server/server.js --name "hive-backend"
   ```

### Reverse Proxy (Nginx)
Recommended Nginx configuration for WebSockets and HTTP:

```nginx
server {
    listen 80;
    server_name hive.psgcas.ac.in;

    location / {
        root /var/www/hive/client/dist;
        try_files $uri $uri/ /index.html;
    }

    location /api {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }

    location /socket.io {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "Upgrade";
        proxy_set_header Host $host;
    }
}
```

---

## Future Scope

* **Mobile App Compilation**: Progressive Web App (PWA) with offline caching and Capacitor/React Native bridge.
* **Campus Single Sign-On (SSO)**: SAML 2.0 / Shibboleth integration with PSGCAS institutional active directory.
* **Canvas LMS & ERP Integration**: Automated student roster synchronization and exam schedule imports.
* **Decentralized Credential Verification**: Blockchain-anchored verifiable credentials for alumni degree and merit certificates.

---

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
