import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { User } from '../models/User.ts';
import { Conversation } from '../models/Conversation.ts';
import { Message } from '../models/Message.ts';
import type { MediaType } from '../models/Message.ts';
import { sendPushNotificationToUsers } from '../services/pushService.ts';

interface AuthenticatedSocket extends Socket {
  userId?: string;
  username?: string;
  displayName?: string;
}

// Map userId -> Set of socket IDs for multiple active sessions/tabs
const userSockets = new Map<string, Set<string>>();

export const setupSocketServer = (httpServer: HttpServer, clientUrl: string) => {
  const allowedOrigins = [
    'http://localhost:3000',
    ...(clientUrl ? clientUrl.split(',').map((u) => u.trim().replace(/\/$/, '')) : []),
  ];

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const isAllowed =
          allowedOrigins.includes(origin) ||
          /\.vercel\.app$/.test(origin);
        callback(null, isAllowed);
      },
      methods: ['GET', 'POST', 'PATCH', 'DELETE'],
      credentials: true,
    },
  });

  // Socket Auth Middleware
  io.use((socket: AuthenticatedSocket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace('Bearer ', '');
      if (!token) {
        return next(new Error('Authentication token missing'));
      }

      const secret = process.env.JWT_SECRET || 'default_jwt_secret_dev';
      const decoded = jwt.verify(token, secret) as { id: string; username: string; displayName?: string };
      socket.userId = decoded.id;
      socket.username = decoded.username;
      socket.displayName = decoded.displayName;
      next();
    } catch (err) {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', async (socket: AuthenticatedSocket) => {
    const userId = socket.userId;
    if (!userId) return;

    // Track user active sockets
    if (!userSockets.has(userId)) {
      userSockets.set(userId, new Set());
    }
    userSockets.get(userId)!.add(socket.id);

    // Broadcast online status if this is their first connection
    if (userSockets.get(userId)!.size === 1) {
      await User.findByIdAndUpdate(userId, { isOnline: true });
      io.emit('user:status', {
        userId,
        isOnline: true,
        lastSeen: new Date(),
      });
    }

    // Send active users list to connecting client
    const currentActiveUsers = Array.from(userSockets.keys());
    socket.emit('users:online_list', { userIds: currentActiveUsers });

    // Join conversation room
    socket.on('conversation:join', (conversationId: string) => {
      socket.join(`conversation:${conversationId}`);
    });

    // Leave conversation room
    socket.on('conversation:leave', (conversationId: string) => {
      socket.leave(`conversation:${conversationId}`);
    });

    // Handle typing start
    socket.on('typing:start', async ({ conversationId }: { conversationId: string }) => {
      let displayName = socket.displayName;
      if (!displayName) {
        const uDoc = await User.findById(userId).select('displayName username');
        displayName = uDoc?.displayName || socket.username || 'Someone';
        socket.displayName = displayName;
      }

      socket.to(`conversation:${conversationId}`).emit('typing:status', {
        conversationId,
        userId,
        username: socket.username,
        displayName,
        isTyping: true,
      });
    });

    // Handle typing stop
    socket.on('typing:stop', ({ conversationId }: { conversationId: string }) => {
      socket.to(`conversation:${conversationId}`).emit('typing:status', {
        conversationId,
        userId,
        username: socket.username,
        displayName: socket.displayName || socket.username,
        isTyping: false,
      });
    });

    // Send new message
    socket.on(
      'message:send',
      async (payload: {
        conversationId: string;
        content: string;
        mediaType?: MediaType;
        fileName?: string;
        fileSize?: number;
        tempId?: string;
        replyToId?: string;
      }) => {
        try {
          const { conversationId, content, mediaType = 'text', fileName, fileSize, tempId, replyToId } = payload;

          if (!conversationId || !content) return;

          const convObjId = new mongoose.Types.ObjectId(conversationId);
          const userObjId = new mongoose.Types.ObjectId(userId);

          // Verify conversation membership
          const conversation = await Conversation.findOne({
            _id: convObjId,
            participants: userObjId,
          });

          if (!conversation) return;

          // Check blocking only for 1-on-1 direct conversations
          if (!conversation.isGroup) {
            const otherParticipantId = conversation.participants.find(
              (p) => p.toString() !== userId
            );

            if (otherParticipantId) {
              const [currentUserDoc, otherUserDoc] = await Promise.all([
                User.findById(userObjId),
                User.findById(otherParticipantId),
              ]);

              const hasBlocked = currentUserDoc?.blockedUsers?.some(
                (id) => id.toString() === otherParticipantId.toString()
              );
              const isBlockedByOther = otherUserDoc?.blockedUsers?.some(
                (id) => id.toString() === userId
              );

              if (hasBlocked || isBlockedByOther) {
                socket.emit('message:error', {
                  conversationId,
                  tempId,
                  error: hasBlocked
                    ? 'You have blocked this user. Unblock to send messages.'
                    : 'You cannot send messages to this user.',
                });
                return;
              }
            }
          }

          // Persist message
          const cleanReplyToId =
            typeof replyToId === 'string' && replyToId.trim() ? replyToId.trim() : null;
          const validReplyToObjId =
            cleanReplyToId && mongoose.Types.ObjectId.isValid(cleanReplyToId)
              ? new mongoose.Types.ObjectId(cleanReplyToId)
              : null;

          const message = await Message.create({
            conversationId: convObjId,
            senderId: userObjId,
            content,
            mediaType,
            fileName: fileName || null,
            fileSize: fileSize || null,
            replyTo: validReplyToObjId,
            readBy: [userObjId],
            reactions: [],
          });

          const populatedMessage = await Message.findById(message._id)
            .populate('senderId', 'username displayName avatarUrl')
            .populate({
              path: 'replyTo',
              select: 'content mediaType fileName isDeleted senderId',
              populate: { path: 'senderId', select: 'username displayName avatarUrl' },
            })
            .lean();

          // Update conversation lastMessage
          conversation.lastMessage = {
            senderId: userObjId,
            content: mediaType === 'text' ? content : `[${mediaType.toUpperCase()}] ${fileName || content}`,
            mediaType,
            createdAt: new Date(),
          };

          // Increment unread counts for other participants
          for (const p of conversation.participants) {
            const pStr = p.toString();
            if (pStr !== userId) {
              const current = conversation.unreadCounts.get(pStr) || 0;
              conversation.unreadCounts.set(pStr, current + 1);
            }
          }

          await conversation.save();

          // Emit to room
          io.to(`conversation:${conversationId}`).emit('message:new', {
            message: populatedMessage || message,
            tempId,
          });

          // Emit updated conversation to all participants
          for (const p of conversation.participants) {
            const pStr = p.toString();
            const targetSockets = userSockets.get(pStr);
            if (targetSockets) {
              for (const sId of targetSockets) {
                io.to(sId).emit('conversation:updated', {
                  conversationId,
                  lastMessage: conversation.lastMessage,
                  unreadCount: conversation.unreadCounts.get(pStr) || 0,
                  updatedAt: conversation.updatedAt,
                });
              }
            }
          }

          // Trigger Web Push Notifications for offline/background users
          // Filter out sender and users who muted this conversation
          const mutedSet = new Set((conversation.mutedBy || []).map((m) => m.toString()));
          const recipientIds = conversation.participants
            .map((p) => p.toString())
            .filter((pId) => pId !== userId && !mutedSet.has(pId));

          if (recipientIds.length > 0) {
            const senderName = socket.displayName || socket.username || 'Someone';
            const notifTitle = conversation.isGroup
              ? `${conversation.name || 'Group Chat'}`
              : senderName;
            const notifBody = conversation.isGroup
              ? `${senderName}: ${conversation.lastMessage?.content || 'New message'}`
              : conversation.lastMessage?.content || 'New message';

            sendPushNotificationToUsers(recipientIds, {
              title: notifTitle,
              body: notifBody,
              conversationId,
              url: `/?conversationId=${conversationId}`,
            }).catch((err) => console.error('Push error:', err));
          }
        } catch (err) {
          console.error('Error handling message:send:', err);
        }
      }
    );

    // Mark messages as read / seen
    socket.on('message:seen', async ({ conversationId }: { conversationId: string }) => {
      try {
        const convObjId = new mongoose.Types.ObjectId(conversationId);
        const userObjId = new mongoose.Types.ObjectId(userId);

        await Message.updateMany(
          {
            conversationId: convObjId,
            senderId: { $ne: userObjId },
            readBy: { $ne: userObjId },
          },
          {
            $addToSet: { readBy: userObjId },
          }
        );

        const conversation = await Conversation.findById(convObjId);
        if (conversation) {
          conversation.unreadCounts.set(userId, 0);
          await conversation.save();

          // Emit updated conversation unreadCount = 0 to this user's sockets
          const userSocketsList = userSockets.get(userId);
          if (userSocketsList) {
            for (const sId of userSocketsList) {
              io.to(sId).emit('conversation:updated', {
                conversationId,
                lastMessage: conversation.lastMessage,
                unreadCount: 0,
                updatedAt: conversation.updatedAt,
              });
            }
          }
        }

        // Notify other participants in room
        socket.to(`conversation:${conversationId}`).emit('message:read_receipt', {
          conversationId,
          readByUserId: userId,
        });
      } catch (err) {
        console.error('Error marking seen:', err);
      }
    });

    // React to message (toggle emoji reaction)
    socket.on('message:react', async ({ messageId, emoji }: { messageId: string; emoji: string }) => {
      try {
        if (!messageId || !emoji) return;

        const message = await Message.findById(messageId);
        if (!message || message.isDeleted) return;

        const userObjId = new mongoose.Types.ObjectId(userId);
        const existingIdx = message.reactions.findIndex(
          (r) => r.userId.toString() === userId && r.emoji === emoji
        );

        if (existingIdx !== -1) {
          // Remove existing identical reaction (toggle off)
          message.reactions.splice(existingIdx, 1);
        } else {
          // Replace or add reaction
          const userReactionIdx = message.reactions.findIndex(
            (r) => r.userId.toString() === userId
          );
          if (userReactionIdx !== -1) {
            message.reactions[userReactionIdx].emoji = emoji;
          } else {
            message.reactions.push({ emoji, userId: userObjId });
          }
        }

        await message.save();

        io.to(`conversation:${message.conversationId.toString()}`).emit('message:reacted', {
          messageId: message._id,
          conversationId: message.conversationId,
          reactions: message.reactions,
        });
      } catch (err) {
        console.error('Error reacting to message:', err);
      }
    });

    // Edit message
    socket.on('message:edit', async ({ messageId, newContent }: { messageId: string; newContent: string }) => {
      try {
        if (!messageId || !newContent || !newContent.trim()) return;

        const message = await Message.findOne({
          _id: new mongoose.Types.ObjectId(messageId),
          senderId: new mongoose.Types.ObjectId(userId),
        });

        if (!message || message.isDeleted) return;

        message.content = newContent.trim();
        message.isEdited = true;
        await message.save();

        io.to(`conversation:${message.conversationId.toString()}`).emit('message:edited', {
          messageId: message._id,
          conversationId: message.conversationId,
          content: message.content,
          isEdited: true,
          updatedAt: message.updatedAt,
        });
      } catch (err) {
        console.error('Error editing message:', err);
      }
    });

    // Delete / Unsend message
    socket.on('message:delete', async ({ messageId }: { messageId: string }) => {
      try {
        if (!messageId) return;

        const message = await Message.findOne({
          _id: new mongoose.Types.ObjectId(messageId),
          senderId: new mongoose.Types.ObjectId(userId),
        });

        if (!message) return;

        message.isDeleted = true;
        message.content = 'This message was deleted';
        await message.save();

        // Update conversation lastMessage if this was the last message
        const conversation = await Conversation.findById(message.conversationId);
        if (conversation && conversation.lastMessage) {
          const latestMsg = await Message.findOne({
            conversationId: message.conversationId,
          }).sort({ createdAt: -1 });

          if (latestMsg) {
            conversation.lastMessage = {
              senderId: latestMsg.senderId,
              content: latestMsg.isDeleted
                ? 'This message was deleted'
                : latestMsg.mediaType === 'text'
                ? latestMsg.content
                : `[${latestMsg.mediaType.toUpperCase()}] ${latestMsg.fileName || latestMsg.content}`,
              mediaType: latestMsg.mediaType,
              createdAt: latestMsg.createdAt,
            };
            await conversation.save();

            // Broadcast conversation update to participants
            for (const p of conversation.participants) {
              const pStr = p.toString();
              const targetSockets = userSockets.get(pStr);
              if (targetSockets) {
                for (const sId of targetSockets) {
                  io.to(sId).emit('conversation:updated', {
                    conversationId: conversation._id.toString(),
                    lastMessage: conversation.lastMessage,
                    unreadCount: conversation.unreadCounts.get(pStr) || 0,
                    updatedAt: conversation.updatedAt,
                  });
                }
              }
            }
          }
        }

        io.to(`conversation:${message.conversationId.toString()}`).emit('message:deleted', {
          messageId: message._id,
          conversationId: message.conversationId,
        });
      } catch (err) {
        console.error('Error deleting message:', err);
      }
    });

    // Disconnect handling
    socket.on('disconnect', async () => {
      const userSocketsSet = userSockets.get(userId);
      if (userSocketsSet) {
        userSocketsSet.delete(socket.id);
        if (userSocketsSet.size === 0) {
          userSockets.delete(userId);
          const now = new Date();
          await User.findByIdAndUpdate(userId, {
            isOnline: false,
            lastSeen: now,
          });

          io.emit('user:status', {
            userId,
            isOnline: false,
            lastSeen: now,
          });
        }
      }
    });
  });

  return io;
};
