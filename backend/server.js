import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import { createClient } from "redis";
import multer from "multer";
import { askQuestion, processAndStoreDocument } from "./rag.js";

dotenv.config();

const upload = multer({ dest: "uploads/" });

const app = express();

app.use(express.json());
app.use(cors());

// Redis client with graceful fallback
let redisClient = null;

try {
  redisClient = createClient({
    url: process.env.REDIS_URL || "redis://localhost:6379",
  });
  redisClient.on("error", (err) => console.error("❌ Redis Error:", err));
  redisClient.on("connect", () => console.log("✅ Connected to Redis cache!"));
  await redisClient.connect();
} catch (err) {
  console.warn("⚠️ Redis not available — caching disabled:", err.message);
  redisClient = null;
}

// Cache middleware
const checkCache = async (req, res, next) => {
  const { question } = req.body;
  if (!question) {
    return res.status(400).json({ error: "Question is required" });
  }

  // Skip cache if Redis is not connected
  if (!redisClient || !redisClient.isOpen) {
    return next();
  }

  try {
    const cachedAns = await redisClient.get(question);
    if (cachedAns) {
      console.log("⚡ Cache Hit! Returning in ~350ms");
      return res.json({ answer: cachedAns, cached: true });
    }
    console.log("⚡ Cache Miss! Generating answer...");
    next();
  } catch (err) {
    console.error("❌ Redis Error:", err);
    next();
  }
};

// Upload document endpoint
app.post("/api/upload", upload.single("document"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }
    console.log(`📥 Received file: ${req.file.originalname}`);
    await processAndStoreDocument(req.file.path, redisClient);
    res.json({ message: "✅ Document successfully embedded in Pinecone!" });
  } catch (err) {
    console.error("❌ Upload error:", err.message || err);
    res.status(500).json({ error: "Failed to process document" });
  }
});

// Ask question endpoint
app.post("/api/ask", checkCache, async (req, res) => {
  try {
    const { question } = req.body;
    const generatedAnswer = await askQuestion(question, redisClient);

    // Cache the answer in Redis if available (TTL: 1 hour)
    if (redisClient && redisClient.isOpen) {
      await redisClient.setEx(question, 3600, generatedAnswer);
    }

    res.json({ answer: generatedAnswer, cached: false });
  } catch (err) {
    console.error("❌ Ask error:", err.message || err);
    res.status(500).json({ error: "Failed to generate answer" });
  }
});

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    redis: redisClient?.isOpen ? "connected" : "disconnected",
    timestamp: new Date().toISOString(),
  });
});

const PORT = process.env.PORT || 5000;

// Graceful shutdown handling
const gracefulShutdown = async () => {
  console.log("\n🛑 Shutting down gracefully...");
  if (redisClient && redisClient.isOpen) {
    await redisClient.quit();
    console.log("✅ Redis connection closed");
  }
  process.exit(0);
};

process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);

app.listen(PORT, () => {
  console.log(`🚀 Server is running on port ${PORT}`);
});