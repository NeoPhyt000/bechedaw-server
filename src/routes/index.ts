import { Router } from "express";

const router = Router();

// Test route: open http://localhost:5000/api/v1/health
router.get("/health", (req, res) => {
  res.json({ success: true, message: "Bechedaw server is running" });
});

export default router;
