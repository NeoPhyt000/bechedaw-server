import { Router } from "express";
import { assistantLimit } from "../../middleware/rateLimits.js";
import { validateBody } from "../../middleware/validateBody.js";
import * as assistant from "./assistant.controller.js";
import { chatSchema } from "./assistant.validation.js";

const router = Router();

// Public, so visitors can ask questions before they register.
router.post("/chat", assistantLimit, validateBody(chatSchema), assistant.chat);

export default router;
