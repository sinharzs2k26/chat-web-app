import express from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User } from '../models/User.ts';
import { Conversation } from '../models/Conversation.ts';
import { Message } from '../models/Message.ts';
import { authenticate } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import type { Response } from 'express';

const router = express.Router();

// Search users by username or displayName (excluding caller)
router.get('/search', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const query = ((req.query.q as string) || '').trim();
    if (!query) {
      res.json({ users: [] });
      return;
    }

    const currentUserId = req.user?.id;
    const users = await User.find({
      _id: { $ne: currentUserId },
      $or: [
        { username: { $regex: query, $options: 'i' } },
        { displayName: { $regex: query, $options: 'i' } },
      ],
    })
      .select('username displayName avatarUrl bio isOnline lastSeen')
      .limit(20);

    res.json({ users });
  } catch (error) {
    console.error('Search users error:', error);
    res.status(500).json({ error: 'Failed to search users' });
  }
});

// Update current user profile (displayName, bio, avatarUrl)
router.patch('/profile', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const { displayName, bio, avatarUrl } = req.body;

    const updates: Record<string, any> = {};
    if (typeof displayName === 'string' && displayName.trim().length > 0) {
      updates.displayName = displayName.trim();
    }
    if (typeof bio === 'string') {
      updates.bio = bio.trim();
    }
    if (typeof avatarUrl === 'string') {
      updates.avatarUrl = avatarUrl.trim();
    }

    const updatedUser = await User.findByIdAndUpdate(
      currentUserId,
      { $set: updates },
      { new: true }
    ).select('-password');

    res.json({ user: updatedUser });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

// Change username
router.patch('/username', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const { newUsername } = req.body;

    if (!newUsername || typeof newUsername !== 'string') {
      res.status(400).json({ error: 'New username is required' });
      return;
    }

    const sanitized = newUsername.toLowerCase().trim();
    if (sanitized.length < 3 || sanitized.length > 30) {
      res.status(400).json({ error: 'Username must be between 3 and 30 characters' });
      return;
    }

    const existing = await User.findOne({ username: sanitized, _id: { $ne: currentUserId } });
    if (existing) {
      res.status(409).json({ error: 'Username is already taken' });
      return;
    }

    const user = await User.findByIdAndUpdate(
      currentUserId,
      { $set: { username: sanitized } },
      { new: true }
    ).select('-password');

    res.json({ user, message: 'Username updated successfully' });
  } catch (error) {
    console.error('Change username error:', error);
    res.status(500).json({ error: 'Failed to change username' });
  }
});

// Change password
router.patch('/password', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current password and new password are required' });
      return;
    }

    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long' });
      return;
    }

    const user = await User.findById(currentUserId);
    if (!user || !user.password) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.json({ message: 'Password changed successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

// Delete account
router.delete('/account', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const { password } = req.body;

    if (!password) {
      res.status(400).json({ error: 'Password confirmation required to delete account' });
      return;
    }

    const user = await User.findById(currentUserId);
    if (!user || !user.password) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      res.status(401).json({ error: 'Incorrect password' });
      return;
    }

    const userObjId = new mongoose.Types.ObjectId(currentUserId);

    // Delete conversations and messages user is part of
    const userConvs = await Conversation.find({ participants: userObjId });
    const convIds = userConvs.map((c) => c._id);
    await Message.deleteMany({ conversationId: { $in: convIds } });
    await Conversation.deleteMany({ _id: { $in: convIds } });

    // Delete user record
    await User.findByIdAndDelete(currentUserId);

    res.json({ message: 'Account successfully deleted' });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

// Block or Unblock a user
router.post('/block/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const currentUserId = req.user?.id;
    const targetUserId = req.params.id as string;

    if (currentUserId === targetUserId) {
      res.status(400).json({ error: 'Cannot block yourself' });
      return;
    }

    const targetObjId = new mongoose.Types.ObjectId(targetUserId);
    const user = await User.findById(currentUserId);
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const isBlocked = user.blockedUsers?.some((id) => id.toString() === targetUserId);

    if (isBlocked) {
      // Unblock
      user.blockedUsers = user.blockedUsers.filter((id) => id.toString() !== targetUserId);
      await user.save();
      res.json({ message: 'User unblocked', isBlocked: false, blockedUsers: user.blockedUsers });
    } else {
      // Block
      if (!user.blockedUsers) user.blockedUsers = [];
      user.blockedUsers.push(targetObjId);
      await user.save();
      res.json({ message: 'User blocked', isBlocked: true, blockedUsers: user.blockedUsers });
    }
  } catch (error) {
    console.error('Toggle block error:', error);
    res.status(500).json({ error: 'Failed to toggle block status' });
  }
});

// Get user profile by ID
router.get('/:id', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const targetId = req.params.id as string;
    const user = await User.findById(targetId).select('-password');
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get user details' });
  }
});

export default router;
