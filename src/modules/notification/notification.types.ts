import type { ObjectId } from "mongodb";

// One document in the "notifications" collection.
export type Notification = {
  _id: ObjectId;
  userId: ObjectId; // the person who gets it
  title: string;
  message: string;
  link: string; // the page of our website that opens on click
  isRead: boolean;
  createdAt: Date;
};
