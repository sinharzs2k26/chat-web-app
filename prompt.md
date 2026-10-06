Build a modern, full-stack real-time Chatting Web Application. The tech stack should be:
- Frontend: Next.js (App Router), Tailwind CSS, Lucide Icons, Shadcn UI / Radix primitives.
- Backend: Node.js (with Express or Next.js Route Handlers + Custom WebSocket / Socket.io server).
- Database: MongoDB (with Mongoose).
- File Storage: Supabase Storage (using `@supabase/supabase-js`).

Here are the detailed features and architectural requirements:

### 1. Authentication & User Management
- Simple Username and Password registration and login system.
- Secure password hashing using bcrypt.
- JWT-based authentication (HttpOnly cookies or bearer tokens) with clean session expiry and logout.
- User profile: display name, username, avatar (supports image upload to Supabase Storage), bio, and status.

### 2. Core Messaging & Real-Time Features
- Real-time one-on-one (direct) messaging powered by WebSockets / Socket.io.
- Message Types: Text, Images, Audio (voice notes / mp3), Videos, and general Files (PDF, docx, zip).
- Inline media preview for images and built-in players for audio/video.
- Message Actions:
  - Edit message (saves updated timestamp and shows "(edited)").
  - Unsend / Delete message (either "delete for everyone" or soft delete).
- Real-time Indicators:
  - Real-time online/active status and formatted "Last seen at [time]".
  - Dynamic "User is typing..." indicator with debounce.
  - Read receipts / message delivery status (sent, delivered, seen).

### 3. Media Upload Architecture (Supabase Storage)
- Use Supabase Storage for storing chat attachments and user avatars.
- Implement file uploads using `@supabase/supabase-js`:
  1. Frontend uploads files directly to a public Supabase Storage bucket (`chat-media`) using client-side SDK or via a secure backend endpoint / signed URL helper.
  2. Generate and retrieve permanent public URLs via `supabase.storage.from('chat-media').getPublicUrl(filePath)`.
  3. Emit the socket message containing this public URL, file name, size, and media type.

### 4. Database Schema Requirements (MongoDB)
- `users`: username, password (hashed), avatarUrl, bio, lastSeen, isOnline, createdAt.
- `conversations`: participants array (User IDs), lastMessage sub-document, updatedAt, createdAt.
- `messages`: conversationId, senderId, content (text or file URL), mediaType ('text' | 'image' | 'audio' | 'video' | 'file'), fileName, fileSize, isEdited, isDeleted, readBy array, createdAt.
- Ensure proper compound indexing on `messages` (`conversationId`, `createdAt: -1`) for fast pagination (infinite scrolling).

### 5. UI/UX Design & Theme
- Ultra-clean, modern chat interface inspired by Telegram Web and WhatsApp Web.
- Full responsiveness: Responsive layout supporting mobile drawer/fullscreen chat transitions and desktop two-panel view (conversations list on the left, active chat on the right).
- Theme Support: Light mode, Dark mode, and System default (using `next-themes`).
- Smooth micro-interactions, sound effects for incoming messages (optional toggle), and clean loading skeletons.

### 6. Configuration & Environment Variables
Provide a clean `.env.example` file containing:
- `PORT`
- `MONGODB_URI`
- `JWT_SECRET`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_BUCKET_NAME` (e.g., chat-media)

Please scaffold the project with clean folder architecture, complete schema definitions, secure endpoints, Socket.io event handlers, and responsive frontend components.