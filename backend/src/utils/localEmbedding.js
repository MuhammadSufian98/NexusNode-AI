import { pipeline } from "@xenova/transformers";

class LocalEmbeddingPipeline {
  static instance = null;

  static async getInstance() {
    if (!this.instance) {
      this.instance = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
    }
    return this.instance;
  }
}

/**
 * Generates a 384-dimensional vector embedding for the given text.
 * Mean pooling and L2 normalization are performed automatically by the pipeline options.
 * @param {string} text The input text to embed.
 * @returns {Promise<number[]>} A promise that resolves to the 384-dimensional embedding array.
 */
export async function getLocalEmbedding(text) {
  if (!text || typeof text !== "string") {
    throw new Error("Input text must be a non-empty string.");
  }
  
  try {
    const extractor = await LocalEmbeddingPipeline.getInstance();
    const result = await extractor(text.trim() || " ", {
      pooling: "mean",
      normalize: true,
    });
    
    // Convert Float32Array tensor data to standard JS Array of numbers
    return Array.from(result.data);
  } catch (error) {
    console.error("Local embedding generation failed:", error);
    throw new Error(`Failed to generate local embedding: ${error.message}`);
  }
}

/**
 * Generates 384-dimensional vector embeddings for a batch of texts.
 * Slices input into mini-batches, runs batched ONNX tensor extraction,
 * and yields back to the Node.js event loop between batches to prevent main-thread freezing.
 * 
 * @param {string[]} texts - Array of input texts to embed
 * @param {number} batchSize - Number of chunks per mini-batch (default 16)
 * @param {Function|null} [onBatchComplete] - Optional async callback (embeddedCount, totalCount)
 * @returns {Promise<number[][]>} Array of 384-dimensional float arrays
 */
export async function getLocalEmbeddingsBatch(texts = [], batchSize = 16, onBatchComplete = null) {
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  const safeBatchSize = Math.max(1, Number(batchSize) || 16);
  const extractor = await LocalEmbeddingPipeline.getInstance();
  const allEmbeddings = [];

  for (let i = 0; i < texts.length; i += safeBatchSize) {
    const batch = texts.slice(i, i + safeBatchSize);
    const sanitizedBatch = batch.map((t) => (typeof t === "string" && t.trim() ? t.trim() : " "));

    const tensor = await extractor(sanitizedBatch, {
      pooling: "mean",
      normalize: true,
    });

    let batchList = [];
    if (typeof tensor.tolist === "function") {
      const list = tensor.tolist();
      // Handle 2D tensor vs 1D tensor edge cases
      if (Array.isArray(list) && Array.isArray(list[0])) {
        batchList = list;
      } else if (Array.isArray(list)) {
        batchList = [list];
      }
    } else {
      // Fallback slice from Float32Array data
      const hiddenSize = 384;
      for (let b = 0; b < sanitizedBatch.length; b++) {
        const start = b * hiddenSize;
        const end = start + hiddenSize;
        batchList.push(Array.from(tensor.data.slice(start, end)));
      }
    }

    allEmbeddings.push(...batchList);

    if (typeof onBatchComplete === "function") {
      await onBatchComplete(allEmbeddings.length, texts.length);
    }

    // Yield back to the Node.js event loop between mini-batches
    if (i + safeBatchSize < texts.length) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  }

  return allEmbeddings;
}
