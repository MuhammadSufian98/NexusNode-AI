export const TUTORIAL_STORAGE_KEY = "nexus_onboarding_completed";
export const TUTORIAL_DOC_ID = "__tutorial_research_paper__";
export const TUTORIAL_CONVERSATION_ID = "__tutorial_conversation__";

export const DUMMY_RESEARCH_PAPER = {
  id: TUTORIAL_DOC_ID,
  _id: TUTORIAL_DOC_ID,
  name: "Research Paper.pdf",
  fileName: "Research Paper.pdf",
  size: "1.4 MB",
  pages: 12,
  totalPages: 12,
  totalPageCount: 12,
  totalChunks: 34,
  chunkCount: 34,
  status: "ready",
  vectorTier: "100%",
  isTutorialDummy: true,
  createdAt: "2026-12-05T12:00:00.000Z",
};

// Backward-compatible alias
export const DUMMY_TUTORIAL_DOCUMENT = DUMMY_RESEARCH_PAPER;

const GROUND_TRUTH_SNIPPET =
  "Across 12 benchmark evaluations, hybrid dense-sparse retrieval with local 384-dim MiniLM-L6-v2 embeddings achieved 94.2% exact-match accuracy with 0.0% unsupported claims when strict page-grounding thresholds were enforced.";

export const DUMMY_TUTORIAL_MESSAGES = [
  {
    id: "__tutorial_msg_user__",
    role: "user",
    content: "Summarize the core architecture and accuracy in Research Paper.pdf.",
    status: "done",
    createdAt: "2026-12-05T12:00:05.000Z",
  },
  {
    id: "__tutorial_msg_assistant__",
    role: "assistant",
    content:
      "Hybrid Dense + BM25 retrieval with local `MiniLM-L6-v2` embeddings achieved **94.2% exact-match accuracy** and **0.0% unsupported claims** across 12 benchmarks [1].",
    status: "done",
    citations: [
      {
        citationNumber: 1,
        index: 1,
        documentId: TUTORIAL_DOC_ID,
        documentName: "Research Paper.pdf",
        fileName: "Research Paper.pdf",
        pageNumber: 4,
        similarityScore: 0.96,
        text: GROUND_TRUTH_SNIPPET,
        textSnippet: GROUND_TRUTH_SNIPPET,
        snippet: GROUND_TRUTH_SNIPPET,
      },
    ],
    createdAt: "2026-12-05T12:00:06.000Z",
  },
];

export const DUMMY_CONVERSATION = {
  id: TUTORIAL_CONVERSATION_ID,
  _id: TUTORIAL_CONVERSATION_ID,
  title: "Research Paper.pdf — Core Architecture",
  documentId: TUTORIAL_DOC_ID,
  documentIds: [TUTORIAL_DOC_ID],
  messages: DUMMY_TUTORIAL_MESSAGES,
  isTutorialDummy: true,
  updatedAt: "2026-12-05T12:00:06.000Z",
  createdAt: "2026-12-05T12:00:05.000Z",
};

export const DUMMY_TUTORIAL_TREE = [
  {
    id: "topic-1",
    title: "1. Hybrid Retrieval Architecture",
    pages: "Pages 1–3",
    subtopics: ["Local MiniLM-L6-v2 Embeddings", "Dense + BM25 Fusion"],
  },
  {
    id: "topic-2",
    title: "2. Empirical Accuracy Benchmarks",
    pages: "Pages 4–8",
    subtopics: ["94.2% Exact-Match Evaluation", "Latency & Memory Footprint"],
  },
  {
    id: "topic-3",
    title: "3. Strict Grounding & Abstention",
    pages: "Pages 9–12",
    subtopics: ["Zero-Hallucination Thresholds", "Page-Level Provenance"],
  },
];
