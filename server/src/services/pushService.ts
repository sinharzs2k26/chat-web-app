import webpush from 'web-push';
import { PushSubscription } from '../models/PushSubscription.ts';

const VAPID_PUBLIC_KEY =
  process.env.VAPID_PUBLIC_KEY ||
  'BKLusu7FAVGFHk6-S2QWweGbp59BZVKQrtaXKLJwvd18e11tILvy8RaFABTJi_UlV7qLOlnM4SzWZPV0O9BsfYE';

const VAPID_PRIVATE_KEY =
  process.env.VAPID_PRIVATE_KEY || 'NEqy7Mt5J0O2IXoIjrUuM26__kVfZsrZ9GykoX6Fuj4';

const VAPID_SUBJECT = process.env.VAPID_SUBJECT || 'mailto:admin@chat-app.local';

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

export { VAPID_PUBLIC_KEY };

export interface PushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  url?: string;
  conversationId: string;
}

export const sendPushNotificationToUsers = async (
  userIds: (string | any)[],
  payload: PushPayload
): Promise<void> => {
  try {
    if (!userIds || userIds.length === 0) return;

    const subscriptions = await PushSubscription.find({
      userId: { $in: userIds },
    });

    if (subscriptions.length === 0) return;

    const notificationPayload = JSON.stringify(payload);

    const promises = subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(sub.subscription as any, notificationPayload);
      } catch (err: any) {
        // If expired or gone (410 or 404), remove stale record
        if (err?.statusCode === 410 || err?.statusCode === 404) {
          await PushSubscription.deleteOne({ _id: sub._id });
        }
      }
    });

    await Promise.allSettled(promises);
  } catch (error) {
    console.error('sendPushNotificationToUsers error:', error);
  }
};
