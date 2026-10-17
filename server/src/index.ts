import http from 'http';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';

import authRoutes from './routes/auth.ts';
import userRoutes from './routes/users.ts';
import conversationRoutes from './routes/conversations.ts';
import messageRoutes from './routes/messages.ts';
import uploadRoutes from './routes/upload.ts';
import pushRoutes from './routes/push.ts';
import { setupSocketServer } from './socket/index.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const app = express();
const httpServer = http.createServer(app);

const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/chat-web-app';

// Middleware
const allowedOrigins = [
  'http://localhost:3000',
  ...(CLIENT_URL ? CLIENT_URL.split(',').map((url) => url.trim().replace(/\/$/, '')) : []),
];

app.use(
  cors({
    origin: (origin, callback) => {
      // allow requests with no origin (like mobile apps, curl, server-to-server)
      if (!origin) return callback(null, true);
      const isAllowed =
        allowedOrigins.includes(origin) ||
        /\.vercel\.app$/.test(origin);
      if (isAllowed) {
        callback(null, true);
      } else {
        callback(null, true); // fallback allow or restrict
      }
    },
    credentials: true,
  })
);
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/push', pushRoutes);

// Health check and root route
app.get('/', (_req, res) => {
  res.type('text/plain').send('Server is running');
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Setup Socket.io
setupSocketServer(httpServer, CLIENT_URL);

// Database connection & startup helper with memory fallback
async function startServer() {
  try {
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 2000 });
    console.log('Connected to MongoDB at', MONGODB_URI);
  } catch (err: any) {
    console.warn('Local MongoDB unavailable, falling back to MongoMemoryServer...');
    try {
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const mongod = await MongoMemoryServer.create();
      const uri = mongod.getUri();
      await mongoose.connect(uri);
      console.log('Connected to in-memory MongoDB at', uri);
    } catch (memErr) {
      console.error('Failed to initialize MongoDB connection:', memErr);
      process.exit(1);
    }
  }

  httpServer.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}

startServer();

