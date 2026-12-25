import { env } from "../config/env.js";
import { AppError } from "./AppError.js";

// Sends an image to imgbb and returns its public link.
export async function uploadToImgbb(file: Buffer) {
  const form = new FormData();
  form.append("image", file.toString("base64"));

  try {
    const response = await fetch(`https://api.imgbb.com/1/upload?key=${env.imgbbApiKey}`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(20_000), // give up after 20 seconds
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Unknown imgbb error");

    return result.data.url as string;
  } catch (error) {
    console.error("imgbb upload failed:", error instanceof Error ? error.message : error);
    throw new AppError(502, "Could not upload the image. Please try again.");
  }
}
