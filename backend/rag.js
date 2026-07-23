import { Pinecone } from "@pinecone-database/pinecone";
import { PineconeStore } from "@langchain/pinecone";
import { ChatGroq } from "@langchain/groq";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import {
  RunnableSequence,
  RunnablePassthrough,
  RunnableLambda,
} from "@langchain/core/runnables";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { Document } from "@langchain/core/documents";
import { HuggingFaceInferenceEmbeddings } from "@langchain/community/embeddings/hf";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { BM25Retriever } from "@langchain/community/retrievers/bm25";
import crypto from "crypto";
import fs from "fs";
import dotenv from "dotenv";

dotenv.config();

// ──────────────────────────────────────────────────────────────
// Custom Ensemble Retriever (Reciprocal Rank Fusion)
// ──────────────────────────────────────────────────────────────
class EnsembleRetriever {
  constructor({ retrievers, weights }) {
    this.retrievers = retrievers;
    this.weights = weights;
    this.c = 60; // RRF constant
  }

  async invoke(query) {
    const allResults = await Promise.all(
      this.retrievers.map((r) => r.invoke(query))
    );

    const scoreMap = new Map();

    for (let i = 0; i < allResults.length; i++) {
      const docs = allResults[i];
      const weight = this.weights[i] ?? 1;

      for (let rank = 0; rank < docs.length; rank++) {
        const doc = docs[rank];
        const key = doc.pageContent;
        const rrfScore = weight / (this.c + rank + 1);

        if (scoreMap.has(key)) {
          scoreMap.get(key).score += rrfScore;
        } else {
          scoreMap.set(key, { score: rrfScore, doc });
        }
      }
    }

    return [...scoreMap.values()]
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.doc);
  }

  pipe(fn) {
    return new RunnableLambda({
      func: async (input) => {
        const docs = await this.invoke(input);
        return fn(docs);
      },
    });
  }
}

// ──────────────────────────────────────────────────────────────
// Initialize Pinecone
// ──────────────────────────────────────────────────────────────
const pinecone = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY,
});
const pineconeIndex = pinecone.index(process.env.PINECONE_INDEX_NAME);

// ──────────────────────────────────────────────────────────────
// HuggingFace Inference Embeddings
// ──────────────────────────────────────────────────────────────
const embeddings = new HuggingFaceInferenceEmbeddings({
  apiKey: process.env.HF_API_KEY,
  model: "BAAI/bge-small-en-v1.5",
});

// ──────────────────────────────────────────────────────────────
// Groq LLM
// ──────────────────────────────────────────────────────────────
const llm = new ChatGroq({
  apiKey: process.env.GROQ_API_KEY,
  model: "llama-3.3-70b-versatile",
  temperature: 0.3,
});

const PROMPT = ChatPromptTemplate.fromTemplate(`
You are a helpful and thorough AI assistant. Your job is to answer the user's question using ONLY the provided context documents.

Rules:
- Read the entire context carefully before answering.
- If the answer is directly stated, quote or paraphrase it.
- If the answer can be reasonably inferred from the context (e.g., company name from letterhead, dates, roles, etc.), provide that inference and explain your reasoning.
- Only say "I cannot answer this based on the provided context" if the context truly contains no relevant information at all.
- Be specific and concise.

Context:
{context}

Question: {question}

Answer:`);

const formatDocs = (documents) => {
  return documents
    .map((doc, index) => `[Document ${index + 1}]:\n${doc.pageContent}`)
    .join("\n\n---\n\n");
};

// ──────────────────────────────────────────────────────────────
// Redis-backed chunk storage (24-HOUR AUTO-DESTRUCT)
// ──────────────────────────────────────────────────────────────

const saveChunksToRedis = async (redisClient, chunks, fileHash) => {
  const key = `rag:chunks:${fileHash}`;
  const serialized = JSON.stringify(
    chunks.map((c) => ({
      pageContent: c.pageContent,
      metadata: c.metadata,
    }))
  );
  
  // setEx saves data and sets a TTL of 86400 seconds (24 hours)
  await redisClient.setEx(key, 86400, serialized);
  console.log(`⏳ Saved ${chunks.length} chunks to Redis (Auto-destructs in 24h)`);
};

const loadChunksFromRedis = async (redisClient) => {
  // Grab ALL active PDF keys. Expired PDFs won't show up here!
  const keys = await redisClient.keys("rag:chunks:*");
  if (keys.length === 0) return [];

  const rawData = await redisClient.mGet(keys);
  let allDocs = [];

  rawData.forEach((raw) => {
    if (raw) {
      const parsed = JSON.parse(raw);
      const docs = parsed.map(
        (c) => new Document({ pageContent: c.pageContent, metadata: c.metadata })
      );
      allDocs = [...allDocs, ...docs];
    }
  });

  console.log(`📦 Loaded ${allDocs.length} total active chunks from Redis for BM25`);
  return allDocs;
};

const getFileHash = (filePath) => {
  const fileBuffer = fs.readFileSync(filePath);
  return crypto.createHash("sha256").update(fileBuffer).digest("hex");
};

// ──────────────────────────────────────────────────────────────
// Process and store PDF
// ──────────────────────────────────────────────────────────────
export const processAndStoreDocument = async (filePath, redisClient) => {
  try {
    const fileHash = getFileHash(filePath);
    
    // We calculate 24 hours ago in milliseconds
    const twentyFourHoursAgo = Date.now() - (24 * 60 * 60 * 1000);

    // Dedup: check if this file is in Pinecone AND is less than 24 hours old!
    const queryResponse = await pineconeIndex.query({
      topK: 1,
      vector: Array(384).fill(0.000001),
      filter: { 
        fileHash: { $eq: fileHash },
        timestamp: { $gte: twentyFourHoursAgo } // Ignore vectors older than 24h
      },
    });

    if (queryResponse.matches.length > 0) {
      console.log(`⚡ Duplicate detected! Active file hash ${fileHash} already in Pinecone.`);
      console.log("🛑 Skipping embedding phase to save API calls!");

      if (redisClient?.isOpen) {
        const existing = await loadChunksFromRedis(redisClient);
        if (existing.length > 0) return existing;
      }
      console.log("⚠️ Chunks missing from Redis — re-processing document...");
    }

    console.log("📄 Loading PDF...");
    const loader = new PDFLoader(filePath, { splitPages: true });
    const docs = await loader.load();

    console.log(`📄 Loaded ${docs.length} page(s) from PDF`);
    console.log("✂️ Chunking document...");
    
    const splitter = new RecursiveCharacterTextSplitter({
      chunkSize: 1000,
      chunkOverlap: 200,
      separators: ["\n\n", "\n", " ", ""],
    });
    const chunks = await splitter.splitDocuments(docs);

    // Add metadata, including a NUMERIC timestamp for Pinecone filtering
    const enhancedChunks = chunks.map((chunk, index) => {
      return new Document({
        pageContent: chunk.pageContent,
        metadata: {
          ...chunk.metadata,
          fileHash: fileHash,
          chunkIndex: index,
          timestamp: Date.now(), // 👈 Stored as a number!
        },
      });
    });

    console.log(`💾 Upserting ${enhancedChunks.length} vectors to Pinecone...`);
    await PineconeStore.fromDocuments(enhancedChunks, embeddings, {
      pineconeIndex,
      maxConcurrency: 5,
    });
    console.log(`✅ Successfully stored ${enhancedChunks.length} chunks in Pinecone`);

    // Persist chunks in Redis using the PDF-specific key
    if (redisClient?.isOpen) {
      await saveChunksToRedis(redisClient, enhancedChunks, fileHash);
    } else {
      console.warn("⚠️ Redis unavailable — BM25 chunks NOT persisted");
    }

    return enhancedChunks;
  } catch (error) {
    console.error("❌ Error processing document:", error.message || error);
    throw error;
  }
};

// ──────────────────────────────────────────────────────────────
// Ask question with hybrid search
// ──────────────────────────────────────────────────────────────
export const askQuestion = async (question, redisClient) => {
  try {
    console.log("🔍 Performing hybrid search...");

    // 🛑 24-HOUR FILTER: Tell Pinecone to ignore old vectors
    const twentyFourHoursAgo = Date.now() - (24 * 60 * 60 * 1000);

    const vectorStore = await PineconeStore.fromExistingIndex(embeddings, {
      pineconeIndex,
    });
    
    const semanticRetriever = vectorStore.asRetriever({
      k: 5,
      searchType: "similarity",
      filter: { timestamp: { $gte: twentyFourHoursAgo } } // 👈 Ignores expired data!
    });

    let activeRetriever;
    let chunks = [];
    
    if (redisClient?.isOpen) {
      chunks = await loadChunksFromRedis(redisClient);
    }

    if (chunks.length > 0) {
      const bm25Retriever = BM25Retriever.fromDocuments(chunks, { k: 5 });

      activeRetriever = new EnsembleRetriever({
        retrievers: [semanticRetriever, bm25Retriever],
        weights: [0.7, 0.3],
      });

      console.log("🔀 Using hybrid search (Semantic + BM25 Ensemble)");
    } else {
      console.warn("⚠️ No active document chunks in Redis. Using semantic-only search.");
      activeRetriever = semanticRetriever;
    }

    const ragChain = RunnableSequence.from([
      {
        context: activeRetriever.pipe(formatDocs),
        question: new RunnablePassthrough(),
      },
      PROMPT,
      llm,
      new StringOutputParser(),
    ]);

    console.log("🤖 Generating answer via Groq LLM...");
    return await ragChain.invoke(question);
  } catch (error) {
    console.error("❌ Error generating answer:", error.message || error);
    throw error;
  }
};