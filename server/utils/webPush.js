const webpush = require('web-push');
const PushSubscription = require('../models/PushSubscription');
const User = require('../models/User');

let vapidKeys = {
  publicKey: process.env.VAPID_PUBLIC_KEY,
  privateKey: process.env.VAPID_PRIVATE_KEY
};

// Generate fallback VAPID keys if not present in environment
if (!vapidKeys.publicKey || !vapidKeys.privateKey) {
  const generated = webpush.generateVAPIDKeys();
  vapidKeys = {
    publicKey: generated.publicKey,
    privateKey: generated.privateKey
  };
  console.log('🔑 Auto-generated runtime VAPID keys for Web Push API.');
}

try {
  webpush.setVapidDetails(
    'mailto:support@psgcas.ac.in',
    vapidKeys.publicKey,
    vapidKeys.privateKey
  );
} catch (err) {
  console.warn('Web Push VAPID initialization notice:', err.message);
}

const getVapidPublicKey = () => vapidKeys.publicKey;

const sendWebPushNotification = async (recipientId, notificationData) => {
  try {
    if (!recipientId || !notificationData) return;

    const rId = typeof recipientId === 'object' ? recipientId.toString() : recipientId;

    // Check user push notification settings
    const user = await User.findById(rId).select('notificationSettings');
    if (!user) return;

    const notifSettings = user.notificationSettings || {};
    
    // Category settings guard check
    const type = (notificationData.type || '').toUpperCase();
    if (type === 'POST_LIKE' || type === 'LIKE') {
      if (notifSettings.likes === false) return;
    } else if (type === 'POST_COMMENT' || type === 'COMMENT') {
      if (notifSettings.comments === false) return;
    } else if (type === 'COMMENT_REPLY') {
      if (notifSettings.replies === false) return;
    } else if (type === 'MENTION') {
      if (notifSettings.mentions === false) return;
    } else if (type === 'FOLLOW' || type === 'CONNECTION') {
      if (notifSettings.followers === false) return;
    } else if (type === 'MESSAGE') {
      if (notifSettings.messages === false) return;
    } else if (type.startsWith('COMMUNITY')) {
      if (notifSettings.community === false) return;
    } else if (type.startsWith('MENTORSHIP')) {
      if (notifSettings.mentorship === false) return;
    } else if (type === 'OPPORTUNITY' || type === 'PLACEMENT') {
      if (notifSettings.opportunities === false) return;
    }

    const subscriptions = await PushSubscription.find({ user: rId });
    if (!subscriptions || subscriptions.length === 0) return;

    const payload = JSON.stringify({
      title: notificationData.title || 'Hive Notification',
      content: notificationData.content || notificationData.message || 'You have a new update.',
      icon: '/favicon.ico',
      badge: '/favicon.ico',
      link: notificationData.link || '/',
      notificationId: notificationData._id ? notificationData._id.toString() : '',
      type: notificationData.type || 'system'
    });

    for (const sub of subscriptions) {
      const pushSub = {
        endpoint: sub.endpoint,
        keys: {
          p256dh: sub.keys.p256dh,
          auth: sub.keys.auth
        }
      };

      webpush.sendNotification(pushSub, payload).catch(async (err) => {
        console.warn(`Web Push dispatch to ${sub.endpoint.substring(0, 30)}... status:`, err.statusCode || err.message);
        // Clean up expired or invalid subscriptions (410 Gone or 404 Not Found)
        if (err.statusCode === 410 || err.statusCode === 404) {
          await PushSubscription.deleteOne({ _id: sub._id }).catch(() => null);
          console.log(`🧹 Deleted expired Web Push subscription ${sub._id}`);
        }
      });
    }
  } catch (error) {
    console.error('Error sending Web Push notification:', error.message);
  }
};

module.exports = {
  getVapidPublicKey,
  sendWebPushNotification
};

