import express from 'express';
import mongoose from 'mongoose';
import { User } from '../models/User.ts';
import { Message } from '../models/Message.ts';
import { Conversation } from '../models/Conversation.ts';
import { authenticate } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import type { Response } from 'express';

const router = express.Router();

// Get paginated messages for a conversation
router.get('/:conversationId', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const conversationId = req.params.conversationId as string;
    const currentUserId = new mongoose.Types.ObjectId(req.user?.id);
    const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 30, 1), 100);
    const before = req.query.before as string; // message createdAt or _id cursor

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      res.status(400).json({ error: 'Invalid conversationId' });
      return;
    }

    const convObjId = new mongoose.Types.ObjectId(conversationId);

    // Verify user is a member of the conversation
    const conversation = await Conversation.findOne({
      _id: convObjId,
      participants: currentUserId,
    });

    if (!conversation) {
      res.status(403).json({ error: 'Conversation not found or access denied' });
      return;
    }

    const filter: Record<string, any> = { conversationId: convObjId };

    if (before) {
      filter.createdAt = { $lt: new Date(before) };
    }

    // Query messages in reverse chronological order for pagination, then reverse to chronological order for client display
    const messages = await Message.find(filter)
      .populate('senderId', 'username displayName avatarUrl')
      .populate({
        path: 'replyTo',
        select: 'content mediaType fileName isDeleted senderId',
        populate: { path: 'senderId', select: 'username displayName' },
      })
      .sort({ createdAt: -1 })
      .limit(limit);

    const hasMore = messages.length === limit;

    res.json({
      messages: messages.reverse(),
      hasMore,
    });
  } catch (error) {
    console.error('Fetch messages error:', error);
    res.status(500).json({ error: 'Failed to fetch messages' });
  }
});

export default router;
