import { Router } from "express";
import { checkImage, readImage } from "../../middleware/imageFile.js";
import { visitorUploadLimit } from "../../middleware/rateLimits.js";
import { verifyToken } from "../../middleware/verifyToken.js";
import { uploadImage } from "./upload.controller.js";

const router = Router();

// Both routes take one file in a form field named "image".

// For the register form, where the visitor has no account yet.
router.post("/profile-image", visitorUploadLimit, readImage, checkImage, uploadImage);

// For logged-in users. For many images, call this once per image.
router.post("/image", verifyToken, readImage, checkImage, uploadImage);

export default router;
