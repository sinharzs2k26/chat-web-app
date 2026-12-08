# 💬 Real-Time Chatting Web Application

🚀 Full-stack real-time chat application inspired by Telegram and WhatsApp Web.

## 🛠️ Tech Stack
- **🎨 Frontend:** Next.js (App Router), React, Tailwind CSS, Lucide Icons, next-themes
- **⚙️ Backend:** Node.js, Express, Socket.io, Mongoose
- **🗄️ Database:** MongoDB
- **☁️ File Storage:** Supabase Storage (`@supabase/supabase-js`)

---

## 🏗️ Architecture Overview

```
chat-web-app/
├── server/
│   ├── src/
│   │   ├── models/
│   │   │   ├── User.ts
│   │   │   ├── Conversation.ts
│   │   │   └── Message.ts
│   │   ├── routes/
│   │   │   ├── auth.ts
│   │   │   ├── users.ts
│   │   │   ├── conversations.ts
│   │   │   └── messages.ts
│   │   ├── middleware/
│   │   │   └── auth.ts
│   │   ├── socket/
│   │   │   └── index.ts
│   │   └── index.ts
│   └── tsconfig.json
├── client/
│   ├── src/
│   │   ├── app/
│   │   │   ├── globals.css
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── components/
│   │   │   ├── auth/
│   │   │   │   └── AuthModal.tsx
│   │   │   ├── chat/
│   │   │   │   ├── Sidebar.tsx
│   │   │   │   ├── ChatArea.tsx
│   │   │   │   └── MessageBubble.tsx
│   │   │   ├── profile/
│   │   │   │   └── ProfileModal.tsx
│   │   │   └── layout/
│   │   │       └── MainLayout.tsx
│   │   ├── context/
│   │   │   ├── AuthContext.tsx
│   │   │   └── SocketContext.tsx
│   │   ├── lib/
│   │   │   ├── supabase.ts
│   │   │   └── utils.ts
│   │   └── types/
│   │       └── index.ts
│   └── tsconfig.json
├── .env.example
└── package.json
```

---

## ✨ Features
1. **🔐 Authentication:**
   - 📝 Registration, login, JWT bearer token verification.
   - 🔒 Password hashing with bcrypt.
   - 👤 User profile settings (avatar upload to Supabase, display name, bio).

2. **⚡ Core Real-Time Messaging (Socket.io):**
   - 💬 1-on-1 direct messaging.
   - 🚀 Live message dispatching and optimistic UI updates.
   - ✏️ Message editing with `(edited)` indicator.
   - 🗑️ Unsend / message deletion.
   - ✅ Read receipts & delivery checks (`seen`).
   - ⌨️ Typing indicator with debounce.
   - 🟢 Online/offline presence badge with "Last seen at [time]".

3. **📎 Media & File Attachments:**
   - ☁️ Direct client-side upload to Supabase Storage bucket (`chat-media`).
   - 🖼️ Image preview cards, audio player, video player, and file download attachment cards.

4. **🎨 Modern UI/UX:**
   - 📱 Responsive two-column desktop & full mobile view.
   - 🌗 Dark mode, light mode, and system default support via `next-themes`.

---

## 🚀 Setup & Running

### 1. ⚙️ Environment Configuration
Copy `.env.example` to `server/.env` and `client/.env.local`:
```bash
# Server (.env in /server)
PORT=5000
MONGODB_URI=mongodb://localhost:27017/chat-web-app
JWT_SECRET=your_jwt_secret_key
CLIENT_URL=http://localhost:3000

# Client (.env.local in /client)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
NEXT_PUBLIC_SUPABASE_BUCKET_NAME=chat-media
```

### 2. ▶️ Run Both Frontend and Backend Concurrently
From project root:
```bash
npm run dev
```

Or individually:
```bash
# Backend Server (Port 5000)
npm run dev:server

# Frontend Client (Port 3000)
npm run dev:client
```
