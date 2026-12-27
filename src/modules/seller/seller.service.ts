import { Binary, MongoServerError, ObjectId, type Filter } from "mongodb";
import { db } from "../../config/db.js";
import { AppError } from "../../lib/AppError.js";
import { contains } from "../../lib/contains.js";
import type { Listing } from "../listing/listing.types.js";
import { notify } from "../notification/notification.service.js";
import type { SellerStatus, User } from "../user/user.types.js";
import type { SellerApplication } from "./seller.types.js";
import type { ApplicationInput, SellerQuery } from "./seller.validation.js";

const applications = db.collection<SellerApplication>("sellerApplications");
const users = db.collection<User>("users");

export async function createSellerIndexes() {
  // One person can have only one pending application at a time.
  await applications.createIndex({ userId: 1 }, { unique: true, partialFilterExpression: { status: "pending" } });
}

// ---------- Applying ----------

type NewApplication = ApplicationInput & { document?: { type: string; buffer: Buffer } };

export async function createApplication(userId: ObjectId, input: NewApplication) {
  const application: SellerApplication = {
    _id: new ObjectId(),
    userId,
    businessName: input.businessName,
    businessDescription: input.businessDescription,
    nidOrDocument: input.document ? { type: input.document.type, file: new Binary(input.document.buffer) } : null,
    status: "pending",
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date(),
  };

  try {
    await applications.insertOne(application);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) {
      throw new AppError(409, "You already have an application waiting for review.");
    }
    throw error;
  }
}

// The document itself is never sent here, only the text fields.
export function findMyApplication(userId: ObjectId) {
  return applications.findOne({ userId }, { sort: { createdAt: -1 }, projection: { nidOrDocument: 0 } });
}

// ---------- Admin ----------

export function findApplications(status?: SellerStatus) {
  return applications
    .aggregate([
      { $match: status ? { status } : {} },
      { $sort: { createdAt: -1 } },
      { $limit: 100 },
      // Tell the admin if there is a document, without sending the file itself.
      { $set: { hasDocument: { $ne: ["$nidOrDocument", null] } } },
      { $unset: "nidOrDocument" },
      {
        $lookup: {
          from: "users",
          localField: "userId",
          foreignField: "_id",
          pipeline: [{ $project: { name: 1, email: 1, profileImage: 1, role: 1 } }],
          as: "user",
        },
      },
      { $set: { user: { $first: "$user" } } },
    ])
    .toArray();
}

export async function findDocument(applicationId: ObjectId) {
  const application = await applications.findOne({ _id: applicationId });
  if (!application?.nidOrDocument) throw new AppError(404, "This application has no document.");
  return application.nidOrDocument;
}

export function findSellers({ status, search }: SellerQuery) {
  const filter: Filter<User> = { role: "seller" };
  if (status) filter.sellerStatus = status;
  if (search) {
    filter.$or = [{ name: contains(search) }, { email: contains(search) }, { businessName: contains(search) }];
  }

  return users
    .aggregate([
      { $match: filter },
      { $sort: { createdAt: -1 } },
      { $limit: 100 },
      {
        $lookup: {
          from: "listings",
          localField: "_id",
          foreignField: "sellerId",
          pipeline: [{ $match: { deletedAt: null } }, { $project: { _id: 1 } }],
          as: "listings",
        },
      },
      { $set: { totalListings: { $size: "$listings" } } },
      { $unset: ["listings", "wishlist"] },
    ])
    .toArray();
}

// Approves or rejects a person. Rejecting an approved seller suspends them.
export async function reviewSeller(userId: ObjectId, status: "approved" | "rejected", adminId: ObjectId) {
  const [user, application] = await Promise.all([
    users.findOne({ _id: userId }),
    applications.findOne({ userId, status: "pending" }),
  ]);

  const canReview = user?.role === "seller" || (user?.role === "user" && application);
  if (!user || !canReview) throw new AppError(404, "No seller or application found for this user.");

  const changes: Partial<User> = { updatedAt: new Date() };
  if (status === "approved") {
    changes.role = "seller";
    changes.sellerStatus = "approved";
    if (application?.businessName) {
      changes.businessName = application.businessName;
      changes.businessDescription = application.businessDescription;
    }
  } else if (user.role === "seller") {
    changes.sellerStatus = "rejected";
  }
  // A rejected buyer needs no change: they simply stay a buyer.

  await users.updateOne({ _id: userId }, { $set: changes });
  await applications.updateOne(
    { userId, status: "pending" },
    { $set: { status, reviewedBy: adminId, reviewedAt: new Date() } }
  );

  if (status === "rejected") await hideListings(userId);

  // Pressing the same button twice must not send a second notification.
  if (application || user.sellerStatus !== status) await notifyDecision(user, status);
}

// Tells the person what the admin decided. "user" is the account as it was before the decision.
async function notifyDecision(user: User, status: "approved" | "rejected") {
  if (status === "approved") {
    await notify({
      userId: user._id,
      title: "You are now a seller",
      message: "Your seller application was approved. You can add your first listing.",
      link: "/dashboard/seller",
    });
  } else if (user.sellerStatus === "approved") {
    await notify({
      userId: user._id,
      title: "Seller account suspended",
      message: "You cannot sell right now, and your listings are hidden. Contact us if you have a question.",
      link: "/dashboard/seller",
    });
  } else {
    await notify({
      userId: user._id,
      title: "Seller application rejected",
      message: "Your seller application was not approved. You can still buy on Bechedaw.",
      link: user.role === "seller" ? "/dashboard/seller" : "/dashboard/user/become-seller",
    });
  }
}

// Makes a buyer an approved seller, even when they never applied.
export async function promoteToSeller(userId: ObjectId, adminId: ObjectId) {
  const user = await users.findOneAndUpdate(
    { _id: userId, role: "user", isBanned: false },
    { $set: { role: "seller", sellerStatus: "pending", updatedAt: new Date() } }
  );
  if (!user) throw new AppError(409, "Only an active buyer account can be promoted.");

  // This approves the new seller and tells them. If they did apply, it also approves that application.
  await reviewSeller(userId, "approved", adminId);
}

// Takes a seller's active listings off the marketplace. The admin must approve them again.
export async function hideListings(sellerId: ObjectId) {
  await db
    .collection<Listing>("listings")
    .updateMany({ sellerId, status: "approved" }, { $set: { status: "pending", isFeatured: false } });
}
