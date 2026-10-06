import express from 'express';
import mongoose from 'mongoose';
import { Conversation } from '../models/Conversation.ts';
import { Message } from '../models/Message.ts';
import { User } from '../models/User.ts';
import { authenticate } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import type { Response } from 'express';

const router = express.Router();

// Get all conversations for current user
router.get('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = new mongoose.Types.ObjectId(req.user?.id);

    const conversations = await Conversation.find({
      participants: currentUserId,
    })
      .populate('participants', 'username displayName avatarUrl bio isOnline lastSeen')
      .populate('lastMessage.senderId', 'username displayName')
      .sort({ updatedAt: -1 });

    res.json({ conversations });
  } catch (error) {
    console.error('Fetch conversations error:', error);
    res.status(500).json({ error: 'Failed to fetch conversations' });
  }
});

// Get or create conversation with a participant
router.post('/', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const { participantId } = req.body;

    if (!participantId) {
      res.status(400).json({ error: 'participantId is required' });
      return;
    }

    if (currentUserId === participantId) {
      res.status(400).json({ error: 'Cannot create conversation with yourself' });
      return;
    }

    const targetUser = await User.findById(participantId);
    if (!targetUser) {
      res.status(404).json({ error: 'Participant not found' });
      return;
    }

    const currentObjId = new mongoose.Types.ObjectId(currentUserId);
    const targetObjId = new mongoose.Types.ObjectId(participantId);

    // Look for existing 1-on-1 conversation
    let conversation = await Conversation.findOne({
      participants: { $all: [currentObjId, targetObjId], $size: 2 },
    }).populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');

    if (!conversation) {
      conversation = await Conversation.create({
        participants: [currentObjId, targetObjId],
      });
      await conversation.populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');
    }

    res.status(200).json({ conversation });
  } catch (error) {
    console.error('Create conversation error:', error);
    res.status(500).json({ error: 'Failed to initialize conversation' });
  }
});

// Delete an entire conversation and its messages
router.delete('/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = new mongoose.Types.ObjectId(req.user?.id);
    const convId = req.params.id as string;

    if (!mongoose.Types.ObjectId.isValid(convId)) {
      res.status(400).json({ error: 'Invalid conversation ID' });
      return;
    }

    const convObjId = new mongoose.Types.ObjectId(convId);
    const conversation = await Conversation.findOne({
      _id: convObjId,
      participants: currentUserId,
    });

    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found or unauthorized' });
      return;
    }

    // Delete all messages belonging to this conversation
    await Message.deleteMany({ conversationId: convObjId });
    // Delete conversation document
    await Conversation.findByIdAndDelete(convObjId);

    res.json({ message: 'Conversation deleted successfully', conversationId: convId });
  } catch (error) {
    console.error('Delete conversation error:', error);
    res.status(500).json({ error: 'Failed to delete conversation' });
  }
});

export default router;
