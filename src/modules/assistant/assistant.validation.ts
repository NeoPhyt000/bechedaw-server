import { z } from "zod";

const listingId = z.string().regex(/^[0-9a-f]{24}$/i, "Unknown listing");

const messageSchema = z.object({
  role: z.enum(["user", "assistant"], "Unknown message role"),
  text: z.string("Write a message").trim().min(1, "Write a message").max(2000, "Message is too long"),
  // The listings shown under an assistant message, so "is the first one good?" works.
  listingIds: z.array(listingId).max(5).default([]),
});

export const chatSchema = z.object({
  // The browser sends the last few messages each time, because the server does not save the chat.
  messages: z
    .array(messageSchema, "Write a message")
    .min(1, "Write a message")
    .max(11, "This chat is too long")
    .refine((messages) => messages[0]?.role === "user" && messages.at(-1)?.role === "user", "Write a message"),
  // Set when the person is looking at a listing page.
  pageListingId: listingId.optional(),
});

// What Gemini must send back. The website shows the listings as cards.
export const answerSchema = z.object({
  reply: z.string().min(1),
  listingIds: z.array(z.string()),
});

export type ChatInput = z.infer<typeof chatSchema>;
