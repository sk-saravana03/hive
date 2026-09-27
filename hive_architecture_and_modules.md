# HIVE — System Architecture, Pages & Modules Catalog

---

## 📌 Executive Overview

**Hive** is a realistic, high-performance college social and collaboration platform built specifically for academic institutions (e.g., PSG College of Arts and Science). It integrates social networking, department-level coordination, real-time messaging, WebRTC audio/video calls, StackOverflow-style Q&A discussions, alumni mentorship, and management governance.

- **Frontend Stack**: React 18, Vite, React Router v6, Lucide React, Socket.IO Client, WebRTC APIs
- **Backend Stack**: Node.js, Express.js, MongoDB (Mongoose), Socket.IO, Web Push (VAPID JWT), WebRTC Signaling
- **Authentication**: JWT-based Auth with institutional domain verification (`@psgcas.ac.in`) & Role-Based Access Control (RBAC)

---

## 📱 1. Frontend Pages (16 Pages)

| # | Page Component | Route Path | Access Level | Description & Included Modules |
|---|---|---|---|---|
| 1 | **`AuthPage.jsx`** | `/login` / `/register` | Public | **Authentication Portal**: Interactive login, registration, and Quick Management Test Login button. Supports password visibility toggle, institutional email validation, and role assignment. |
| 2 | **`HomeFeedPage.jsx`** | `/` | Authenticated | **Central Feed**: Main campus social feed featuring feed tabs (*For You*, *Following*, *Department*, *Announcements*, *Saved*), post creation, polls, media previews, document attachments, and right sidebar discovery. |
| 3 | **`CreatePostPage.jsx`** | `/create-post` | Authenticated | **Rich Post Composer**: Standalone page for composing announcements, academic posts, image uploads, document attachments, tags, and visibility settings (*Public*, *Department*, *Connections*). |
| 4 | **`CommunitiesPage.jsx`** | `/communities` | Authenticated | **Communities Hub**: Catalog of departments, clubs, societies, and interest groups. **Management-Only Creation**: Includes `[ + Create Community ]` modal strictly for `management` / `admin` roles. |
| 5 | **`CommunityDetailPage.jsx`** | `/communities/:idOrSlug` | Authenticated | **Community Workspace**: Detailed view of a specific community featuring header info, lead details, member lists, community-specific post stream, and join/leave request handling. |
| 6 | **`MessagesPage.jsx`** | `/messages` | Authenticated | **Discord-Style Chat & Calling**: 4-panel multi-sidebar layout (Space Bar, Channel/Group List, Main Chat Stream with Drag & Drop attachments/emoji/replies, and Categorized Member Panel with HOD/Faculty/Students). Supports WebRTC audio/video calls and synchronized Music Lounge. |
| 7 | **`DiscussionPage.jsx`** | `/discussions` | Authenticated | **StackOverflow-Style Q&A Forum**: Academic & technical Q&A board with voting, verified answers, filter tags (*General*, *Academic*, *Placement*, *Technical*), and Ask Question modal. |
| 8 | **`DiscussionDetailPage.jsx`** | `/discussions/:id` | Authenticated | **Q&A Thread View**: Individual question view with full Markdown/code support, answer posting, accepted answer marking, voting controls, and author badges. |
| 9 | **`AlumniConnectPage.jsx`** | `/alumni` | Authenticated | **Alumni & Career Mentorship Hub**: Dedicated directory of verified alumni, job/internship referral listings, mentorship request modal, and direct alumni messaging shortcuts. |
| 10 | **`SearchPage.jsx`** | `/search` | Authenticated | **Unified Global Search Engine**: Multi-category search spanning People (Students, Faculty, HOD, Alumni), Communities, Posts, and StackOverflow Discussions with filter chips and suggestions. |
| 11 | **`NotificationsPage.jsx`** | `/notifications` | Authenticated | **Notification Center**: Real-time notification feed tracking likes, comments, mentions, mentorship requests, community join requests, and system alerts with read state management. |
| 12 | **`ProfilePage.jsx`** | `/profile/:id?` | Authenticated | **User Profile**: Personal or peer profile detailing bio, department, roll number, title/designation, skills tags, social links, activity stats, post feed, and follower/following lists. |
| 13 | **`SettingsPage.jsx`** | `/settings` | Authenticated | **Account & Security Settings**: Customization panel for profile updates, security/privacy preferences (search visibility, direct message permissions), push notification triggers, and theme toggling. |
| 14 | **`Dashboard.jsx`** | `/dashboard` | Staff / HOD | **HOD & Department Management Hub**: Department analytics dashboard displaying batch group shortcuts, student rosters, faculty lists, and quick department announcement tools. |
| 15 | **`ManagementDashboardPage.jsx`**| `/management` | Management | **Institution Management Portal**: Institution-wide governance dashboard for creating new departments, clubs, viewing system analytics, managing HOD assignments, and global notices. |
| 16 | **`AdminPage.jsx`** | `/admin` | Admin | **Super Admin Panel**: Platform moderation dashboard for reviewing reported content, user management, security audit logs, system parameters, and database metrics. |

---

## 🧩 2. Frontend Core Components (18 Components)

1. **`AppLayout.jsx`**: Global application layout wrapper with responsive sidebars and top bar.
2. **`AppSidebar.jsx`**: Main navigation sidebar for desktop devices with active route highlighting.
3. **`SidebarNav.jsx`**: Compact collapsible navigation sidebar.
4. **`Navbar.jsx` / `TopBar.jsx`**: Top header bar with global search, notification bell, theme toggle, and user avatar dropdown.
5. **`CallModal.jsx`**: Interactive WebRTC Audio & Video Call Modal with mute, camera toggle, screen sharing, and peer grid.
6. **`MusicPlayerRoom.jsx`**: Real-time synchronized Music & Media Lounge player attached to group channels.
7. **`PostComposer.jsx`**: Inline rich feed post composer with image uploads, tags, and polls.
8. **`PostCard.jsx`**: Standard feed post item supporting likes, comments drawer, document viewer, and share options.
9. **`FeedTabs.jsx`**: Filter tabs for switching main feed streams.
10. **`RightSidebar.jsx`**: Right-hand widget area showing trending topics, suggested connections, and quick events.
11. **`PollCard.jsx`**: Interactive voting poll widget inside posts.
12. **`DocumentCarousel.jsx`**: Attachment carousel viewer for multi-file and PDF previews.
13. **`NotificationToast.jsx`**: Floating pop-up alert for incoming Socket.IO events and push messages.
14. **`ThemeToggle.jsx`**: Dark/Light mode theme switch component.
15. **`AdminRoute.jsx`**: Higher-Order Component (HOC) guarding Admin-only routes.
16. **`ProtectedRoute.jsx`**: HOC guarding authenticated routes with automatic redirect to `/login`.
17. **`ErrorBoundary.jsx`**: React error boundary catching rendering exceptions.

---

## 🛠️ 3. Backend API Modules & Controllers (16 Controllers)

| # | Controller Module | Express Route | Primary Responsibilities |
|---|---|---|---|
| 1 | **`authController.js`** | `/api/auth` | User registration, login authentication, JWT token issuance, institutional domain validation (`@psgcas.ac.in`), and password hashing. |
| 2 | **`userController.js`** | `/api/users` | Profile retrieval, user profile updates, follower/following toggles, skills update, and privacy settings enforcement. |
| 3 | **`postController.js`** | `/api/posts` | Post creation, feed retrieval, department post filtering, post likes, comments creation, and post deletion. |
| 4 | **`communityController.js`** | `/api/communities` | Community listing, slug lookup, **Management-Only Community Creation** (`POST /api/communities`), and join/leave request handling. |
| 5 | **`groupController.js`** | `/api/groups` | Department batch group creation, user group listing, music state sync, and **Staff Member Management** (`POST /:id/members`, `DELETE /:id/members/:userId`). |
| 6 | **`messageController.js`** | `/api/messages` | Direct 1-on-1 messaging, group channel messaging, conversation history, unread counters, and protected attachments. |
| 7 | **`callController.js`** | `/api/calls` | WebRTC call room initiation, room join verification, short-lived 5-minute `callAccessToken` issuance, and active room termination. |
| 8 | **`discussionController.js`** | `/api/discussions` | Discussion question creation, Q&A list search, answer submission, upvoting/downvoting, and accepted answer selection. |
| 9 | **`alumniController.js`** | `/api/alumni` | Alumni listing, career opportunity postings, job referrals, and mentorship request submissions. |
| 10 | **`organizationController.js`** | `/api/organizations` | Institutional hierarchy management (Departments, Clubs, Placement Cell) and membership role binding. |
| 11 | **`managementController.js`** | `/api/management` | Management governance tools: create new departments/clubs, assign HODs, view institutional statistics, and issue global announcements. |
| 12 | **`adminController.js`** | `/api/admin` | Platform moderation, user suspension, reported content review, system security log inspection, and data cleanup. |
| 13 | **`searchController.js`** | `/api/search` | Unified global search across People, Communities, Posts, and Discussions with permission filtering. |
| 14 | **`notificationController.js`** | `/api/notifications` | User notification fetch, mark read, unread counts, and Web Push VAPID subscription registration. |
| 15 | **`mediaController.js`** | `/api/media` | File upload handling (`/api/upload`), media asset metadata tracking, MIME type validation, and protected attachment downloads. |
| 16 | **`exploreController.js`** | `/api/explore` | Campus explore media feed, trending tags, and popular academic discussions. |

---

## 🗄️ 4. Database Models (19 Mongoose Schemas)

1. **`User.js`**: Core user identity schema (`role`, `department`, `email`, `rollNo`, `privacySettings`, `skills`, `professional`).
2. **`Community.js`**: Campus community schema (`name`, `slug`, `category`, `privacy`, `lead`, `createdBy`, `isOfficial`, `members`).
3. **`ChatGroup.js`**: Group channel schema (`name`, `slug`, `type`, `department`, `privacy`, `createdBy`, `members`, `admins`, `musicState`).
4. **`Post.js`**: Social feed post schema (`content`, `author`, `authorName`, `tag`, `visibility`, `likes`, `comments`, `mediaUrls`, `poll`).
5. **`Comment.js`**: Post comments schema (`post`, `author`, `text`, `likes`, `replies`).
6. **`Message.js`**: Messaging schema (`type`, `sender`, `recipient`, `server`, `channel`, `conversationId`, `text`, `mediaUrl`, `status`).
7. **`CallRoom.js`**: WebRTC call room schema (`roomType`, `initiator`, `groupId`, `conversationId`, `callAccessToken`, `participants`, `status`).
8. **`DiscussionQuestion.js`**: Q&A discussion schema (`title`, `description`, `tags`, `author`, `upvotes`, `downvotes`, `answers`, `acceptedAnswer`).
9. **`AlumniOpportunity.js`**: Job & internship referral schema (`title`, `company`, `location`, `postedBy`, `type`, `description`, `applyUrl`).
10. **`MentorshipRequest.js`**: Mentorship request schema (`student`, `alumni`, `topic`, `message`, `status`).
11. **`Organization.js`**: Institutional entity schema (`name`, `type`, `code`, `hodUser`, `facultyCount`, `studentCount`).
12. **`OrganizationMembership.js`**: User-Organization relationship schema (`user`, `organization`, `role`, `permissions`, `status`).
13. **`Department.js`**: Academic department metadata schema (`name`, `code`, `hodName`, `courses`).
14. **`Notification.js`**: Notification event schema (`recipient`, `sender`, `type`, `title`, `message`, `link`, `isRead`).
15. **`PushSubscription.js`**: Browser Web Push subscription schema (`user`, `endpoint`, `keys`).
16. **`MediaAsset.js`**: Uploaded media asset schema (`originalName`, `fileName`, `fileUrl`, `mimeType`, `size`, `uploadedBy`, `isProtected`).
17. **`ExploreMedia.js`**: Explore campus media gallery schema (`title`, `mediaUrl`, `type`, `author`).
18. **`Report.js`**: Content moderation report schema (`reporter`, `targetType`, `targetId`, `reason`, `status`).
19. **`SecurityLog.js`**: Audit logging schema for security events (`action`, `user`, `ipAddress`, `details`, `severity`).

---

## 🔒 5. Middleware & Security Modules (6 Modules)

1. **`authMiddleware.js`**: Validates JWT authorization bearer tokens on incoming HTTP requests (`protect`).
2. **`roleMiddleware.js`**: Verifies user roles (`requireRole`) and group membership (`requireGroupMembership`).
3. **`permissionMiddleware.js`**: Granular Permission-Based Access Control (`requirePermission`).
4. **`rateLimiter.js`**: Rate limiters for authentication (`authLimiter`), general API (`apiLimiter`), messaging (`messagingLimiter`), and WebRTC calls (`callLimiter`).
5. **`mediaValidator.js`**: Validates uploaded file MIME types, file size boundaries, and blocks executable scripts (`.exe`, `.bat`, `.sh`, `.php`).
6. **`securitySanitizer.js`**: Sanitizes user inputs to prevent XSS injection and Mongo Query Injection.

---

## ⚡ 6. Real-Time & Push Notification Infrastructure

- **`server/socket.js`**: Real-time WebSockets engine enforcing JWT authentication, channel room join authorization (`403 Forbidden` on non-member entry), typing indicators, message delivery, WebRTC signaling relay, voice channel presence (`voice:participants-updated`), and live group member sync (`group:member-added` / `group:member-removed`).
- **`server/utils/webPush.js`**: Web Push service using VAPID keys to send native OS/Browser push notifications even when the user is offline or browsing another website.

---

## 👑 7. Institutional Role & Permission Matrix

```text
┌─────────────────┬────────────────────────────────────────────────────────────────────────────┐
│ Role            │ Capabilities & Scope                                                       │
├─────────────────┼────────────────────────────────────────────────────────────────────────────┤
│ Management      │ Institution-level governance, + Create Community access, create            │
│                 │ Departments/Clubs, assign HODs, view global analytics.                     │
├─────────────────┼────────────────────────────────────────────────────────────────────────────┤
│ Admin           │ Platform-wide super admin, moderation, user management, audit security logs.│
├─────────────────┼────────────────────────────────────────────────────────────────────────────┤
│ HOD             │ Department-level authority, manage department batch groups, add/remove     │
│                 │ students in department groups, issue department notices.                   │
├─────────────────┼────────────────────────────────────────────────────────────────────────────┤
│ Faculty         │ Department course discussion, post announcements, create student study     │
│                 │ groups, review student projects.                                           │
├─────────────────┼────────────────────────────────────────────────────────────────────────────┤
│ Student         │ Campus feed interaction, group chat, WebRTC calls, Q&A participation,      │
│                 │ alumni mentorship requests.                                                │
├─────────────────┼────────────────────────────────────────────────────────────────────────────┤
│ Alumni          │ Post career opportunities, review student mentorship requests, alumni      │
│                 │ network collaboration.                                                     │
└─────────────────┴────────────────────────────────────────────────────────────────────────────┘
```

