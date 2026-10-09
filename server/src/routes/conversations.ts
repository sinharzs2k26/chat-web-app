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
      .populate('adminIds', 'username displayName avatarUrl')
      .populate('creatorId', 'username displayName avatarUrl')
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
      isGroup: false,
      participants: { $all: [currentObjId, targetObjId], $size: 2 },
    }).populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');

    if (!conversation) {
      conversation = await Conversation.create({
        participants: [currentObjId, targetObjId],
        isGroup: false,
      });
      await conversation.populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');
    }

    res.status(200).json({ conversation });
  } catch (error) {
    console.error('Create conversation error:', error);
    res.status(500).json({ error: 'Failed to initialize conversation' });
  }
});

// Create a new group chat
router.post('/group', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const { name, participantIds, groupAvatar } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Group name is required' });
      return;
    }

    if (!Array.isArray(participantIds) || participantIds.length === 0) {
      res.status(400).json({ error: 'At least one participant must be selected' });
      return;
    }

    const currentObjId = new mongoose.Types.ObjectId(currentUserId);
    // Unique participant IDs including current user
    const uniqueIds = Array.from(new Set([currentUserId, ...participantIds]))
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    if (uniqueIds.length < 2) {
      res.status(400).json({ error: 'Group must have at least 2 members' });
      return;
    }

    const group = await Conversation.create({
      name: name.trim(),
      isGroup: true,
      creatorId: currentObjId,
      adminIds: [currentObjId],
      adminId: currentObjId,
      participants: uniqueIds,
      groupAvatar: typeof groupAvatar === 'string' ? groupAvatar.trim() : '',
    });

    await group.populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');
    await group.populate('creatorId', 'username displayName avatarUrl');
    await group.populate('adminIds', 'username displayName avatarUrl');

    res.status(201).json({ conversation: group });
  } catch (error) {
    console.error('Create group error:', error);
    res.status(500).json({ error: 'Failed to create group' });
  }
});

// Update group info (name, groupAvatar) - Any member or admin
router.patch('/:id/group', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const convId = req.params.id as string;
    const { name, groupAvatar } = req.body;

    if (!mongoose.Types.ObjectId.isValid(convId)) {
      res.status(400).json({ error: 'Invalid conversation ID' });
      return;
    }

    const convObjId = new mongoose.Types.ObjectId(convId);
    const userObjId = new mongoose.Types.ObjectId(currentUserId);

    const conversation = await Conversation.findOne({
      _id: convObjId,
      isGroup: true,
      participants: userObjId,
    });

    if (!conversation) {
      res.status(404).json({ error: 'Group conversation not found or access denied' });
      return;
    }

    if (typeof name === 'string' && name.trim()) {
      conversation.name = name.trim();
    }
    if (typeof groupAvatar === 'string') {
      conversation.groupAvatar = groupAvatar.trim();
    }

    await conversation.save();

    await conversation.populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');
    await conversation.populate('creatorId', 'username displayName avatarUrl');
    await conversation.populate('adminIds', 'username displayName avatarUrl');

    res.json({ conversation });
  } catch (error) {
    console.error('Update group info error:', error);
    res.status(500).json({ error: 'Failed to update group settings' });
  }
});

// Add new members to group
router.post('/:id/members', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const convId = req.params.id as string;
    const { memberIds } = req.body;

    if (!mongoose.Types.ObjectId.isValid(convId)) {
      res.status(400).json({ error: 'Invalid conversation ID' });
      return;
    }

    if (!Array.isArray(memberIds) || memberIds.length === 0) {
      res.status(400).json({ error: 'No members specified' });
      return;
    }

    const convObjId = new mongoose.Types.ObjectId(convId);
    const userObjId = new mongoose.Types.ObjectId(currentUserId);

    const conversation = await Conversation.findOne({
      _id: convObjId,
      isGroup: true,
      participants: userObjId,
    });

    if (!conversation) {
      res.status(404).json({ error: 'Group not found or access denied' });
      return;
    }

    const existingSet = new Set(conversation.participants.map((p) => p.toString()));
    for (const mId of memberIds) {
      if (mongoose.Types.ObjectId.isValid(mId) && !existingSet.has(mId)) {
        conversation.participants.push(new mongoose.Types.ObjectId(mId));
        existingSet.add(mId);
      }
    }

    await conversation.save();

    await conversation.populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');
    await conversation.populate('creatorId', 'username displayName avatarUrl');
    await conversation.populate('adminIds', 'username displayName avatarUrl');

    res.json({ conversation });
  } catch (error) {
    console.error('Add members error:', error);
    res.status(500).json({ error: 'Failed to add members' });
  }
});

// Remove a member (Admin/Creator only; cannot remove creator)
router.delete('/:id/members/:memberId', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const convId = req.params.id as string;
    const memberId = req.params.memberId as string;

    if (!mongoose.Types.ObjectId.isValid(convId) || !mongoose.Types.ObjectId.isValid(memberId)) {
      res.status(400).json({ error: 'Invalid IDs' });
      return;
    }

    const convObjId = new mongoose.Types.ObjectId(convId);
    const userObjId = new mongoose.Types.ObjectId(currentUserId);

    const conversation = await Conversation.findOne({
      _id: convObjId,
      isGroup: true,
      participants: userObjId,
    });

    if (!conversation) {
      res.status(404).json({ error: 'Group not found' });
      return;
    }

    // Check if requester is an admin or creator
    const creatorStr = (conversation.creatorId || conversation.adminId)?.toString();
    const adminSet = new Set((conversation.adminIds || []).map((id) => id.toString()));
    if (creatorStr) adminSet.add(creatorStr);

    const isRequesterAdmin = !!currentUserId && adminSet.has(currentUserId);
    if (!isRequesterAdmin) {
      res.status(403).json({ error: 'Only admins can remove members' });
      return;
    }

    // Check if target member is creator
    if (creatorStr && memberId === creatorStr) {
      res.status(403).json({ error: 'Group creator can never be removed from the group' });
      return;
    }

    // Remove from participants and adminIds
    conversation.participants = conversation.participants.filter(
      (p) => p.toString() !== memberId
    );
    conversation.adminIds = (conversation.adminIds || []).filter(
      (a) => a.toString() !== memberId
    );

    await conversation.save();

    await conversation.populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');
    await conversation.populate('creatorId', 'username displayName avatarUrl');
    await conversation.populate('adminIds', 'username displayName avatarUrl');

    res.json({ conversation });
  } catch (error) {
    console.error('Remove member error:', error);
    res.status(500).json({ error: 'Failed to remove member' });
  }
});

// Toggle Admin status (Admin/Creator can promote/demote; creator can NEVER be demoted)
router.patch('/:id/admins/:memberId', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const convId = req.params.id as string;
    const memberId = req.params.memberId as string;
    const { makeAdmin } = req.body; // boolean

    if (!mongoose.Types.ObjectId.isValid(convId) || !mongoose.Types.ObjectId.isValid(memberId)) {
      res.status(400).json({ error: 'Invalid IDs' });
      return;
    }

    const convObjId = new mongoose.Types.ObjectId(convId);
    const userObjId = new mongoose.Types.ObjectId(currentUserId);

    const conversation = await Conversation.findOne({
      _id: convObjId,
      isGroup: true,
      participants: userObjId,
    });

    if (!conversation) {
      res.status(404).json({ error: 'Group not found' });
      return;
    }

    const creatorStr = (conversation.creatorId || conversation.adminId)?.toString();
    const adminSet = new Set((conversation.adminIds || []).map((id) => id.toString()));
    if (creatorStr) adminSet.add(creatorStr);

    const isRequesterAdmin = !!currentUserId && adminSet.has(currentUserId);
    if (!isRequesterAdmin) {
      res.status(403).json({ error: 'Only admins can manage roles' });
      return;
    }

    // Protect creator
    if (!makeAdmin && creatorStr && memberId === creatorStr) {
      res.status(403).json({ error: 'Group creator can never be removed from admin' });
      return;
    }

    if (!conversation.adminIds) {
      conversation.adminIds = [];
    }

    const targetObjId = new mongoose.Types.ObjectId(memberId);
    if (makeAdmin) {
      if (!conversation.adminIds.some((a) => a.toString() === memberId)) {
        conversation.adminIds.push(targetObjId);
      }
    } else {
      conversation.adminIds = conversation.adminIds.filter(
        (a) => a.toString() !== memberId
      );
    }

    await conversation.save();

    await conversation.populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');
    await conversation.populate('creatorId', 'username displayName avatarUrl');
    await conversation.populate('adminIds', 'username displayName avatarUrl');

    res.json({ conversation });
  } catch (error) {
    console.error('Toggle admin error:', error);
    res.status(500).json({ error: 'Failed to update admin role' });
  }
});

// Leave group
router.post('/:id/leave', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const convId = req.params.id as string;

    if (!mongoose.Types.ObjectId.isValid(convId)) {
      res.status(400).json({ error: 'Invalid conversation ID' });
      return;
    }

    const convObjId = new mongoose.Types.ObjectId(convId);
    const userObjId = new mongoose.Types.ObjectId(currentUserId);

    const conversation = await Conversation.findOne({
      _id: convObjId,
      isGroup: true,
      participants: userObjId,
    });

    if (!conversation) {
      res.status(404).json({ error: 'Group not found' });
      return;
    }

    const creatorStr = (conversation.creatorId || conversation.adminId)?.toString();

    // If only 1 member left or creator leaves, handle appropriately
    conversation.participants = conversation.participants.filter(
      (p) => p.toString() !== currentUserId
    );
    conversation.adminIds = (conversation.adminIds || []).filter(
      (a) => a.toString() !== currentUserId
    );

    // If creator leaves, transfer creator role to another admin or participant if any remain
    if (creatorStr === currentUserId && conversation.participants.length > 0) {
      const nextCreator = conversation.adminIds[0] || conversation.participants[0];
      conversation.creatorId = nextCreator;
      if (!conversation.adminIds.some((a) => a.toString() === nextCreator.toString())) {
        conversation.adminIds.push(nextCreator);
      }
    }

    if (conversation.participants.length === 0) {
      await Message.deleteMany({ conversationId: convObjId });
      await Conversation.findByIdAndDelete(convObjId);
      res.json({ message: 'Group deleted as all members left', left: true, conversationId: convId });
      return;
    }

    await conversation.save();

    await conversation.populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');
    await conversation.populate('creatorId', 'username displayName avatarUrl');
    await conversation.populate('adminIds', 'username displayName avatarUrl');

    res.json({ message: 'Left group successfully', left: true, conversationId: convId });
  } catch (error) {
    console.error('Leave group error:', error);
    res.status(500).json({ error: 'Failed to leave group' });
  }
});

// Toggle mute conversation for current user (single or group)
router.patch('/:id/mute', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const convId = req.params.id as string;

    if (!mongoose.Types.ObjectId.isValid(convId)) {
      res.status(400).json({ error: 'Invalid conversation ID' });
      return;
    }

    const convObjId = new mongoose.Types.ObjectId(convId);
    const userObjId = new mongoose.Types.ObjectId(currentUserId);

    const conversation = await Conversation.findOne({
      _id: convObjId,
      participants: userObjId,
    });

    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }

    if (!conversation.mutedBy) {
      conversation.mutedBy = [];
    }

    const isMuted = conversation.mutedBy.some((id) => id.toString() === currentUserId);

    if (isMuted) {
      conversation.mutedBy = conversation.mutedBy.filter((id) => id.toString() !== currentUserId);
    } else {
      conversation.mutedBy.push(userObjId);
    }

    await conversation.save();

    await conversation.populate('participants', 'username displayName avatarUrl bio isOnline lastSeen');
    await conversation.populate('creatorId', 'username displayName avatarUrl');
    await conversation.populate('adminIds', 'username displayName avatarUrl');
    await conversation.populate('lastMessage.senderId', 'username displayName');

    res.json({
      conversation,
      isMuted: !isMuted,
    });
  } catch (error) {
    console.error('Toggle mute error:', error);
    res.status(500).json({ error: 'Failed to toggle mute state' });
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
