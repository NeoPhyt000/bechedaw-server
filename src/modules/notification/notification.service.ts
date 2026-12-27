import { ObjectId, type ClientSession } from "mongodb";
import { db } from "../../config/db.js";
import type { Listing } from "../listing/listing.types.js";
import type { User } from "../user/user.types.js";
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

// Tells everyone who saved this listing that it is cheaper now.
export async function notifyPriceDrop(listing: Listing, oldPrice: number) {
  const savedBy = await db
    .collection<User>("users")
    .find({ wishlist: listing._id.toString() }, { projection: { _id: 1 } })
    .toArray();
  if (savedBy.length === 0) return;

  const formatPrice = (price: number) => `৳${price.toLocaleString("en-IN")}`;
  await notifications.insertMany(
    savedBy.map((user) => ({
      _id: new ObjectId(),
      userId: user._id,
      title: "Price drop",
      message: `"${listing.title}" in your wishlist is now ${formatPrice(listing.price)}. It was ${formatPrice(oldPrice)}.`,
      link: `/listings/${listing._id}`,
      isRead: false,
      createdAt: new Date(),
    }))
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
