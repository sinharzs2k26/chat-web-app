import express from 'express';
import type { Response } from 'express';
import { authenticate } from '../middleware/auth.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { PushSubscription } from '../models/PushSubscription.ts';
import { VAPID_PUBLIC_KEY } from '../services/pushService.ts';

const router = express.Router();

// Get VAPID public key
router.get('/vapid-public-key', (req, res) => {
  res.json({ publicKey: VAPID_PUBLIC_KEY });
});

// Save or update subscription
router.post('/subscribe', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    const { subscription } = req.body;

    if (!subscription || !subscription.endpoint || !subscription.keys) {
      res.status(400).json({ error: 'Valid subscription object is required' });
      return;
    }

    await PushSubscription.findOneAndUpdate(
      { 'subscription.endpoint': subscription.endpoint },
      {
        userId,
        subscription,
      },
      { upsert: true, new: true }
    );

    res.status(200).json({ success: true, message: 'Subscription saved' });
  } catch (error) {
    console.error('Push subscribe error:', error);
    res.status(500).json({ error: 'Failed to save push subscription' });
  }
});

// Unsubscribe
router.post('/unsubscribe', authenticate, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { endpoint } = req.body;

    if (!endpoint) {
      res.status(400).json({ error: 'Endpoint required' });
      return;
    }

    await PushSubscription.deleteOne({ 'subscription.endpoint': endpoint });
    res.status(200).json({ success: true, message: 'Subscription removed' });
  } catch (error) {
    console.error('Push unsubscribe error:', error);
    res.status(500).json({ error: 'Failed to remove push subscription' });
  }
});

export default router;
