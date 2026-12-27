import {
  ApiError,
  FunctionCallingConfigMode,
  type FunctionCall,
  type FunctionDeclaration,
  type GenerateContentConfig,
} from "@google/genai";
import { ObjectId, type Document } from "mongodb";
import { AppError } from "../../lib/AppError.js";
import { gemini, geminiModels } from "../../lib/gemini.js";
import { findActiveCategories } from "../category/category.service.js";
import type { Category } from "../category/category.types.js";
import { searchSchema } from "../listing/listing.search.js";
import { findPublicListings, searchListings } from "../listing/listing.service.js";
import { buildPrompt } from "./assistant.prompt.js";
import { answerSchema, type ChatInput } from "./assistant.validation.js";

const MAX_SEARCHES = 3;
const MAX_CARDS = 4;
const TIME_LIMIT = 12_000; // 12 seconds for each model

// Gemini cannot open our database. It can only ask us to run this search.
function searchTool(categories: Category[]): FunctionDeclaration {
  return {
    name: "search_listings",
    description: "Searches the listings that are for sale on Bechedaw right now. Leave out every option the user did not ask for.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        search: { type: "string", description: "Product words in English, like 'iphone 12'. Every word must match, so use few words." },
        category: { type: "string", enum: categories.map((category) => category.name) },
        condition: { type: "string", enum: ["new", "like-new", "used", "refurbished"], description: "Only for one exact condition" },
        location: { type: "string", description: "City or area in English, like 'Dhaka'" },
        minPrice: { type: "number", description: "In BDT" },
        maxPrice: { type: "number", description: "In BDT" },
        sort: { type: "string", enum: ["newest", "price-low", "price-high", "popular"] },
      },
    },
  };
}

// Gemini gives its answer by calling this function, so we always get the reply and the ids separately.
const answerTool: FunctionDeclaration = {
  name: "give_answer",
  description: "Sends the final answer to the user. For a product question, call search_listings first and wait for its result.",
  parametersJsonSchema: {
    type: "object",
    properties: {
      reply: { type: "string", description: "The complete answer. Never say that you are still searching." },
      listingIds: { type: "array", items: { type: "string" }, description: "Ids of the recommended listings, or empty" },
    },
    required: ["reply", "listingIds"],
  },
};

// Only these fields are sent to Gemini. Nothing about the seller or the buyer is included.
function toSafeListing(listing: Document) {
  return {
    id: String(listing._id),
    title: listing.title,
    description: listing.description.slice(0, 500),
    price: listing.price,
    condition: listing.condition,
    location: listing.location,
    category: listing.category?.name,
    status: listing.status === "sold" ? "sold" : "available",
  };
}

// Runs the search that Gemini asked for, with the same rules as the browse page.
async function runSearch(call: FunctionCall, categories: Category[]): Promise<Document[]> {
  const category = categories.find((item) => item.name === call.args?.category);
  const query = searchSchema.safeParse({ ...call.args, category: category?._id.toString(), page: 1, limit: 8 });
  if (!query.success) return [];

  const result = await searchListings(query.data, "approved");
  return result.items;
}

// Sends the chat to Gemini and runs the searches it asks for, until it gives its answer.
async function askGemini(input: ChatInput, model: string) {
  const shownIds = input.messages.flatMap((message) => message.listingIds);
  const pageIds = input.pageListingId ? [input.pageListingId] : [];
  const [categories, knownListings] = await Promise.all([
    findActiveCategories(),
    findPublicListings([...shownIds, ...pageIds].map((id) => new ObjectId(id))),
  ]);

  // Every listing that Gemini has seen. Only these can be recommended.
  const seen = new Map(knownListings.map((listing) => [String(listing._id), listing]));
  const pageListing = seen.get(input.pageListingId ?? "");

  const history = input.messages.map((message) => ({
    role: message.role === "user" ? "user" : "model",
    parts: [{ text: message.text }],
  }));
  const question = history.pop()!;

  const config: GenerateContentConfig = {
    systemInstruction: buildPrompt({
      categories: categories.map(({ name, description }) => ({ name, description })),
      shownListings: knownListings.filter((listing) => shownIds.includes(String(listing._id))).map(toSafeListing),
      pageListing: pageListing ? toSafeListing(pageListing) : null,
    }),
    tools: [{ functionDeclarations: [searchTool(categories), answerTool] }],
    // ANY means Gemini must always call one of our functions.
    toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY } },
    maxOutputTokens: 2000,
    abortSignal: AbortSignal.timeout(TIME_LIMIT),
  };
  // After the last search, giving the answer is the only thing left to do.
  const answerNow: GenerateContentConfig = {
    ...config,
    toolConfig: {
      functionCallingConfig: { mode: FunctionCallingConfigMode.ANY, allowedFunctionNames: ["give_answer"] },
    },
  };

  const chat = gemini.chats.create({ model, history, config });
  let calls = (await chat.sendMessage({ message: question.parts })).functionCalls ?? [];

  for (let round = 1; round <= MAX_SEARCHES; round++) {
    const searches = calls.filter((call) => call.name === "search_listings");
    if (searches.length === 0) break;

    // Every call needs a result, also when Gemini called give_answer too early.
    const results = await Promise.all(
      calls.map(async (call) => {
        if (!searches.includes(call)) {
          return { functionResponse: { id: call.id, name: call.name, response: { error: "Read the search result first." } } };
        }
        const listings = await runSearch(call, categories);
        listings.forEach((listing) => seen.set(String(listing._id), listing));
        return { functionResponse: { id: call.id, name: call.name, response: { listings: listings.map(toSafeListing) } } };
      })
    );
    const response = await chat.sendMessage({ message: results, config: round === MAX_SEARCHES ? answerNow : config });
    calls = response.functionCalls ?? [];
  }

  const answer = answerSchema.parse(calls.find((call) => call.name === "give_answer")?.args);

  // An id that Gemini made up is not in "seen", so it is dropped here.
  // The cards use the data from our database, never the text from Gemini.
  const listings = [...new Set(answer.listingIds)].flatMap((id) => seen.get(id) ?? []).slice(0, MAX_CARDS);
  return { reply: answer.reply, listings };
}

export async function answerQuestion(input: ChatInput) {
  let isLimitReached = false;

  for (const model of geminiModels) {
    try {
      return await askGemini(input, model);
    } catch (error) {
      isLimitReached = error instanceof ApiError && error.status === 429;
      console.error(`${model} failed:`, error instanceof Error ? error.message.slice(0, 200) : error);
    }
  }

  throw new AppError(
    503,
    isLimitReached
      ? "The assistant is getting too many questions. Please try again in a minute."
      : "The assistant is not available right now. Please try again."
  );
}
