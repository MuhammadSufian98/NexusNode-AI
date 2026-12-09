# NexusNode AI

**Privacy-First Hybrid RAG, Atomic Claim Auditing & Multi-Provider Document Intelligence Platform**

> **Live Production Deployment:** [https://nexusnodeai.msufian.com/](https://nexusnodeai.msufian.com/)

![Next.js App Router](https://img.shields.io/badge/Next.js-16%20App%20Router-1C1917?style=flat-square&logo=next.js)
![Node.js / Express](https://img.shields.io/badge/Node.js-Express%205-339933?style=flat-square&logo=node.js)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB-Atlas-47A248?style=flat-square&logo=mongodb)
![ONNX MiniLM-L6-v2](https://img.shields.io/badge/ONNX-MiniLM--L6--v2%20(384--dim)-D95D39?style=flat-square)
![AES-256-GCM BYOK](https://img.shields.io/badge/BYOK-AES--256--GCM%20Encrypted-0F766E?style=flat-square)
![Providers](https://img.shields.io/badge/LLMs-Groq%20%7C%20OpenAI%20%7C%20Gemini%20%7C%20Claude-4F46E5?style=flat-square)

---

## 1. Executive Overview & Core Differentiators

NexusNode AI is a production-grade, citation-grounded document intelligence platform engineered to go far beyond basic PDF-chat wrappers. Every stage of ingestion, retrieval, synthesis, and verification is built for **privacy, empirical accuracy, and verifiable provenance**:

- **Local Zero-Leak Embeddings & PII Shield:** PDFs are parsed page-by-page and embedded **locally on-server** using `Xenova/all-MiniLM-L6-v2` (384-dimensional ONNX Runtime)—zero raw document chunks are sent to external embedding APIs. Before inference, `piiMasker.js` pseudonymizes sensitive entities locally and restores them only in the authorized user stream.
- **Hybrid Dense + Lexical RRF Retrieval:** Exact 384-dim cosine similarity (`top-25`, `minSimilarity = 0.45`) is fused with stopword-filtered BM25/lexical & section-heading scoring (`top-25`) via **Reciprocal Rank Fusion (`RRF k = 60`)**, augmented by a deterministic **Page-1 metadata boost (`+0.05` RRF)** and a strict **`0.45` confidence gate**.
- **Strict Grounded Synthesis & Clickable Page Citations:** Retrieved evidence is injected into XML-delimited `<source>` blocks. Inline `[Document • Page X]` badges are verified post-generation and jump directly to the exact PDF page in the split-pane or modal viewer with automatic passage highlighting.
- **1-Click Atomic Claim Auditor:** Decomposes any generated answer or pasted prose into up to 12 atomic claims (with decimal-safe splitting and Markdown table filtering), runs parallel hybrid retrieval + strict NLI entailment, and computes a deterministic Groundedness Trust Score (`VERIFIED`, `PARTIAL`, `CONTRADICTED`, `UNVERIFIED`).
- **Per-Document Semantic Knowledge Tree:** Builds a deterministic, zero-LLM hierarchical topic tree (`GET /api/documents/:id/tree`) cached in MongoDB, featuring **Jump to Page** with automatic snippet highlighting and page-range-scoped **Ask AI** queries.
- **Enterprise Bring-Your-Own-Key (BYOK) Vault:** Supports **Groq**, **OpenAI**, **Google Gemini**, and **Anthropic Claude** with **AES-256-GCM** envelope encryption (`keyVault.js`), live provider validation on save, automatic platform free-quota preservation, and real-time `5h / 24h / 7d` token telemetry.

---

## 2. Verified Empirical RAG Evaluation (`2026-12-10` Audit)

Evaluated across **5 indexed PDFs (179 pages, 678 chunks)** and **24 benchmark queries** spanning single-document factual extraction, multi-page synthesis, cross-document comparison, and adversarial out-of-scope traps (`openai/gpt-oss-20b`, `Xenova/all-MiniLM-L6-v2`). Full per-query logs are available in [docs/RAG_ACCURACY_AUDIT_REPORT.md](docs/RAG_ACCURACY_AUDIT_REPORT.md).

| Metric | Verified Result | Notes / Evaluation Scope |
| --- | :---: | --- |
| **Composite RAG Accuracy** | **86.4%** (`20/24` passed) | Weighted (35% Correctness, 30% Faithfulness, 15% Citation, 20% Abstention) |
| **Answer Faithfulness / Groundedness** | **93.8%** | Atomic claim grounding against retrieved PDF chunks |
| **Out-of-Scope Abstention Rate** | **100.0%** (`6/6`) | Zero-hallucination refusal on all 6 adversarial traps (`0%` hallucination) |
| **Context Recall** | **85.0%** | Target document & page coverage in top-`K` retrieved chunks |
| **Context Precision** | **63.6%** | Mean Average Precision of target doc/page in top-8 |
| **Citation Page Accuracy** | **83.3%** | `[Document • Page X]` match to retrieved source pages |
| **`p50` Retrieval Latency** | **1,166.2 ms** (`1.17s`) | Local ONNX embedding + hybrid cosine / BM25 / RRF (`k=60`) |
| **`p95` Retrieval Latency** | **2,237.8 ms** | 95th percentile retrieval latency |

---

## 3. System Architecture & Repository Structure

### End-to-End Request & Data Pipeline
1. **Frontend (`nexusfrontend/` — Next.js 16 App Router, Zustand, Tailwind CSS):**
   - Renders the warm-stone workspace (`OverviewView`, `ChatView`, `DocumentsView`, `ClaimAuditorWorkspace`, `DocumentKnowledgeTree`, `SettingsView`).
   - Streams chat responses via SSE (`POST /api/chat/stream`), applies real-time BYOK `5h / 24h / 7d` token updates, and renders PDFs via `CorePdfCanvas` (`pdfjs-dist`) with in-memory `ArrayBuffer` reuse.
2. **Backend (`backend/` — Node.js, Express 5, MongoDB Atlas, ONNX Runtime):**
   - **Ingestion & Streaming (`rag.controller.js`):** Page-aware PDF chunking, local `Xenova/all-MiniLM-L6-v2` vectorization, Cloudinary asset storage, and an in-memory **LRU PDF stream cache** (15 files, max 25 MB/file, 30-min TTL) supporting `200` / `206 Partial Content` (`Accept-Ranges: bytes`).
   - **Hybrid Retrieval (`hybridSearch.js`):** Cosine similarity + BM25/heading boost + `RRF k=60` + Page-1 `+0.05` metadata boost + `0.45` confidence gate.
   - **BYOK Security (`keyVault.js`, `byokRouter.js`):** `AES-256-GCM` encryption (random 12-byte IV, 16-byte auth tag, `scryptSync` 32-byte key derivation), `select: false` schema protection, and multi-provider routing.

### Repository Layout
```text
NexusNode AI/
├── backend/
│   ├── server.js                    # Express 5 entry point, CORS, Helmet, rate limiters
│   ├── eval/                        # RAG evaluation benchmark suites & demo_fresh_results.json
│   ├── scripts/                     # RAG evaluation & retrieval diagnostic scripts
│   └── src/
│       ├── auth/                    # JWT auth, OTP verification, User schema & quota logic
│       ├── chat/                    # SSE streaming & non-streaming RAG chat controllers
│       ├── controllers/             # Overview, Settings (BYOK), and Tree controllers
│       ├── documents/               # Knowledge Tree & Claim Auditor HTTP handlers
│       ├── middleware/              # Input sanitization, rate limiting, error handling
│       ├── models/                  # Conversation, Message, DocumentTree, SystemConfig
│       ├── profile/                 # User profile, personalization & avatar upload
│       └── rag/                     # hybridSearch.js, claimAuditorService.js, documentTreeBuilder.js
├── nexusfrontend/
│   └── src/
│       ├── app/                     # Next.js App Router pages (/, /auth, /dashboard)
│       ├── components/              # Home landing, Dashboard, Tree, Claim Auditor, CorePdfCanvas
│       ├── lib/                     # httpClient, pdfCache, byokProviders, apiBaseUrl
│       ├── services/                # Typed API clients (chat, documents, overview, settings, tree)
│       └── store/                   # Zustand stores (auth, chat, documents, overview, settings, ui)
└── docs/
    ├── RAG_ACCURACY_AUDIT_REPORT.md # Verified 2026-12-10 benchmark report
    └── fyp_reference/               # Official 5-part architecture, eval, security & demo docs
```

---

## 4. Local Setup & Environment Configuration

### Prerequisites
- **Node.js** `>= 20.x` and **npm**
- **MongoDB Atlas** cluster (or local MongoDB instance)
- **Cloudinary** account (for PDF asset storage)
- **Groq API Key** (default platform LLM) and optional OpenAI / Gemini / Claude keys

### Backend Setup (`backend/`)
```bash
cd backend
npm install
cp .env.example .env   # Populate values below
npm run dev            # Starts Express 5 API on http://localhost:5000
```

| Variable | Required | Description |
| --- | :---: | --- |
| `PORT` | Yes | Backend HTTP port (default `5000`) |
| `MONGO_URI` | Yes | MongoDB Atlas connection string |
| `MONGO_DB_NAME` | Yes | Database name (`NexusNode`) |
| `JWT_SECRET` | Yes | Secret key for signing Bearer / cookie JWTs |
| `BYOK_ENCRYPTION_KEY` | Recommended | 64-char hex or 32-byte base64 key for `AES-256-GCM` BYOK vault (falls back to `scryptSync(JWT_SECRET)`) |
| `GROQ_API_KEY` | Yes | Primary platform Groq API key |
| `GROQ_MODEL` / `GROQ_SYNTHESIS_MODEL` | Optional | Default `openai/gpt-oss-20b` / `openai/gpt-oss-120b` |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Yes | Cloudinary credentials for PDF storage |
| `GMAIL_USER` / `GMAIL_PASS` | Optional | SMTP credentials for signup/reset OTP emails |
| `TAVILY_API_KEY` | Optional | Web Research mode search key |
| `FRONTEND_URL` / `FRONTEND_URLS` | Yes | Allowed CORS origin(s), e.g., `https://nexusnodeai.msufian.com,http://localhost:3000` |

### Frontend Setup (`nexusfrontend/`)
```bash
cd nexusfrontend
npm install
# Create .env.local with: NEXT_PUBLIC_API_URL=http://localhost:5000
npm run dev            # Starts Next.js on http://localhost:3000
```

| Variable | Required | Description |
| --- | :---: | --- |
| `NEXT_PUBLIC_API_URL` | Yes | Backend API base URL (e.g., `http://localhost:5000`) |

---

## 5. Documentation Index & Author

### Reference Documentation
- [RAG Accuracy & Retrieval Audit Report (`2026-12-10`)](docs/RAG_ACCURACY_AUDIT_REPORT.md)
- [01 — System Architecture & Hybrid RAG Pipeline](docs/fyp_reference/01_SYSTEM_ARCHITECTURE_AND_RAG_PIPELINE.md)
- [02 — Quantitative Evaluation & RAGAS Benchmarks](docs/fyp_reference/02_EVALUATION_AND_RAGAS_BENCHMARKS.md)
- [03 — Semantic Knowledge Tree, Claim Auditor & Onboarding](docs/fyp_reference/03_KNOWLEDGE_TREE_AND_CLAIM_AUDITOR.md)
- [04 — Security, BYOK Envelope Encryption, RBAC & API Specification](docs/fyp_reference/04_SECURITY_RBAC_AND_API_SPECIFICATION.md)
- [05 — 5-Minute Live FYP Defense Demo Runbook](docs/fyp_reference/05_FYP_DEFENSE_DEMO_RUNBOOK.md)

### Author
**Muhammad Sufian**  
- **Live App:** [https://nexusnodeai.msufian.com/](https://nexusnodeai.msufian.com/)
- **GitHub:** [https://github.com/MuhammadSufian98](https://github.com/MuhammadSufian98)
- **LinkedIn:** [https://www.linkedin.com/in/muhammad-sufian-66a6bb32b/](https://www.linkedin.com/in/muhammad-sufian-66a6bb32b/)
- **X (Twitter):** [https://x.com/M_Sufian98](https://x.com/M_Sufian98)
- **Instagram:** [https://www.instagram.com/muhammad_sufian98/](https://www.instagram.com/muhammad_sufian98/)
