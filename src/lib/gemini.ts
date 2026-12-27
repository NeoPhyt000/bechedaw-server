import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";

// The second model below is a preview model, and those need the "v1beta" address.
export const gemini = new GoogleGenAI({ apiKey: env.geminiApiKey, httpOptions: { apiVersion: "v1beta" } });

// The free plan allows only a few requests per minute for each model.
// When the first model is busy or its limit is used up, the second one answers.
export const geminiModels = ["gemini-3.5-flash-lite", "gemini-3-flash-preview"];
