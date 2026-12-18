import mongoose from 'mongoose';
import { Notification } from '../models/Notification.js';

export async function getNotifications(req, res, next) {
  try {
    const rawLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 50) : 20;
    const unreadOnly = req.query.unreadOnly === 'true';

    const filter = { recipientId: req.user._id };
    if (unreadOnly) {
      filter.read = false;
    }

    const [items, unreadCount] = await Promise.all([
      Notification.find(filter)
        .populate('actorId', 'name avatar')
        .sort('-createdAt')
        .limit(limit)
        .lean(),
      Notification.countDocuments({ recipientId: req.user._id, read: false }),
    ]);

    res.json({
      success: true,
      data: {
        items,
        unreadCount,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationRead(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid notification ID' });
    }

    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: req.user._id },
      { read: true },
      { returnDocument: 'after' }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    const unreadCount = await Notification.countDocuments({
      recipientId: req.user._id,
      read: false,
    });

    res.json({ success: true, data: notification, unreadCount });
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsRead(req, res, next) {
  try {
    await Notification.updateMany(
      { recipientId: req.user._id, read: false },
      { $set: { read: true } }
    );

    res.json({ success: true, data: { unreadCount: 0 } });
  } catch (err) {
    next(err);
  }
}

export async function deleteNotification(req, res, next) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid notification ID' });
    }

    const deleted = await Notification.findOneAndDelete({
      _id: req.params.id,
      recipientId: req.user._id,
    });

    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }

    const unreadCount = await Notification.countDocuments({
      recipientId: req.user._id,
      read: false,
    });

    res.json({ success: true, message: 'Notification deleted', unreadCount });
  } catch (err) {
    next(err);
  }
}
