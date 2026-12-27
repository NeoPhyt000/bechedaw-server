import { ObjectId, type ClientSession } from "mongodb";
import { db } from "../../config/db.js";
import type { Notification } from "./notification.types.js";

const notifications = db.collection<Notification>("notifications");

export async function createNotificationIndexes() {
  await notifications.createIndex({ userId: 1, createdAt: -1 });
}

type NewNotification = Pick<Notification, "userId" | "title" | "message" | "link">;

// Other modules call this when something happens that a person should know.
// With a session, it is saved only if the whole transaction succeeds.
export async function notify(notification: NewNotification, session?: ClientSession) {
  await notifications.insertOne(
    { _id: new ObjectId(), ...notification, isRead: false, createdAt: new Date() },
    { session }
  );
}

export async function findMyNotifications(userId: ObjectId) {
  const [items, unreadCount] = await Promise.all([
    notifications.find({ userId }).sort({ createdAt: -1 }).limit(20).toArray(),
    notifications.countDocuments({ userId, isRead: false }),
  ]);
  return { items, unreadCount };
}

export async function markAllAsRead(userId: ObjectId) {
  await notifications.updateMany({ userId, isRead: false }, { $set: { isRead: true } });
}
