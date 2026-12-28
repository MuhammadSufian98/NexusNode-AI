<p align="center">
  <img src="./nexusfrontend/public/favicon/logo.png" alt="NexusNode AI Logo" width="88" height="88" />
</p>

<h1 align="center">NexusNode AI</h1>

<p align="center">
  <strong>Privacy-First Hybrid RAG, Atomic Claim Auditing & Multi-Provider Document Intelligence Platform</strong>
</p>

<p align="center">
  <a href="https://nexusnodeai.msufian.com/">Live Production App</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16%20App%20Router-1C1917?style=flat-square&logo=next.js" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/Node.js-Express%205-339933?style=flat-square&logo=node.js" alt="Express 5" />
  <img src="https://img.shields.io/badge/MongoDB-Atlas%20%2B%20Mongoose-47A248?style=flat-square&logo=mongodb" alt="MongoDB Atlas" />
  <img src="https://img.shields.io/badge/ONNX-all--MiniLM--L6--v2%20(384--dim)-D95D39?style=flat-square" alt="ONNX Embeddings" />
  <img src="https://img.shields.io/badge/BYOK-AES--256--GCM-0F766E?style=flat-square" alt="AES-256-GCM BYOK" />
  <img src="https://img.shields.io/badge/Providers-Groq%20%7C%20OpenAI%20%7C%20Gemini%20%7C%20Claude-4F46E5?style=flat-square" alt="Multi-Provider LLMs" />
</p>

---

## Overview & Problem Solved

Most PDF-chat applications send raw document text to third-party embedding APIs, rely on naive vector-only lookup that misses exact terms or page structure, fabricate answers when evidence is absent, and lock users into a single LLM vendor.

**NexusNode AI** solves those four problems in one full-stack workspace:

- **Zero External Embedding Leakage:** PDFs are parsed page-by-page and embedded **in-process on the backend** using `Xenova/all-MiniLM-L6-v2` (384-dimensional ONNX runtime). Raw document chunks never leave the server for vectorization.
- **Confidence-Gated Hybrid Retrieval:** Combines dense semantic search with lexical BM25 scoring via Reciprocal Rank Fusion (`k = 60`) and refuses to answer when retrieved evidence falls below the grounding threshold.
- **Verifiable Page-Level Provenance:** Every synthesized answer is tied to clickable `[Document • Page X]` citations and can be audited sentence-by-sentence into atomic claims with NLI verdicts and a Trust Score.
- **No Single-Vendor Lock-In:** Users can run on the default platform model or plug in their own **Groq**, **OpenAI**, **Google Gemini**, or **Anthropic Claude** API keys encrypted with `AES-256-GCM`.

---

## Key Capabilities

- **Local In-Process 384-dim ONNX Embeddings:** Lazy-loaded `Xenova/all-MiniLM-L6-v2` pipeline (`backend/src/utils/localEmbedding.js`) generates normalized 384-dimensional vectors in mini-batches with a writable cache directory for ephemeral cloud hosts.
- **5-Stage Hybrid RRF + BM25 Retrieval with Strict Grounded Abstention:**
  1. In-process query embedding and tenant-scoped candidate filtering.
  2. Exact 384-dim cosine similarity ranking alongside stopword-filtered BM25/lexical and heading scoring.
  3. Reciprocal Rank Fusion (`RRF, k = 60`) to merge dense and lexical ranks.
  4. Deterministic Page-1 metadata boost for title/author/abstract queries.
  5. Strict confidence gate that triggers abstention instead of hallucination when evidence is insufficient.
- **Split-Pane HTTP 206 Byte-Range PDF Viewer:** Streams stored PDFs through an authenticated backend endpoint supporting `Accept-Ranges: bytes` (`200` / `206 Partial Content`), rendered client-side via `pdfjs-dist` (`react-pdf`) with inline page citation jumps.
- **Atomic Claim & Citation Auditor:** Splits generated responses or pasted text into atomic claims, runs parallel hybrid retrieval and NLI entailment checks, and returns per-claim verdicts alongside a deterministic Trust Score (`POST /api/documents/audit-claims`).
- **Zero-LLM Deterministic Semantic Topic Knowledge Tree:** Builds hierarchical document and global master topic trees without spending LLM tokens, cached in MongoDB (`DocumentTree`) with page-scoped navigation and **Ask AI** links.
- **Pre-LLM PII Redaction Shield:** Pseudonymizes sensitive entities locally (`backend/src/utils/piiMasker.js`) before sending prompts to external LLM providers and restores original tokens only inside the authorized user response stream.
- **AES-256-GCM 4-Provider BYOK Vault:** Encrypts user-supplied API keys for **Groq**, **OpenAI**, **Google Gemini**, and **Anthropic Claude** (`backend/src/utils/keyVault.js`) with `select: false` schema protection, server-side provider routing (`backend/src/utils/byokRouter.js`), and sliding-window token telemetry (`5h / 24h / 7d`).

---

## System Architecture

```mermaid
flowchart LR
    U[User Browser] --> FE["Next.js 16 Frontend<br/>(Zustand + Tailwind + pdfjs-dist)"]
    FE -->|"HTTPS / Cookies + Bearer JWT"| BE["Express 5 API<br/>(Helmet, CORS, Rate Limiters)"]
    BE -->|"Auth / OTP"| MAIL["HTTPS Email API<br/>(Resend / Brevo) or SMTP"]
    BE -->|"PDF Upload / Assets"| CLD["Cloudinary"]
    BE -->|"384-dim ONNX Vectors"| EMB["Xenova/all-MiniLM-L6-v2<br/>(In-Process)"]
    BE -->|"Users, Chunks, Trees, Chats"| DB["MongoDB Atlas<br/>(Mongoose 9)"]
    BE -->|"Hybrid RRF (k=60) + BM25"| RAG["Retrieval & Claim Auditor"]
    RAG -->|"PII Redaction"| PII["piiMasker.js"]
    PII -->|"AES-256-GCM BYOK Router"| LLM["Groq / OpenAI / Gemini / Claude"]
    LLM -->|"SSE Stream + Local Re-hydration"| FE
```

### Repository Layout

```text
NexusNode AI/
├── backend/
│   ├── server.js                          # Express 5 entry point, trust proxy, CORS, Helmet, health check
│   ├── .env.example                       # Documented backend environment variables template
│   ├── package.json                       # Backend dependencies and scripts
│   └── src/
│       ├── auth/                          # JWT auth, OTP signup/reset, User & TempCode models
│       ├── chat/                          # SSE streaming & REST chat endpoints, conversation CRUD
│       ├── config/                        # Plan limits & SystemConfig seeding
│       ├── controllers/                   # Overview, Settings (BYOK), and Knowledge Tree controllers
│       ├── documents/                     # Document Tree & Atomic Claim Auditor handlers
│       ├── middleware/                    # NoSQL input sanitizer, rate limiter, error handler
│       ├── models/                        # Conversation, Message, DocumentTree, SystemConfig
│       ├── profile/                       # Profile, personalization, avatar upload, password change
│       ├── rag/                           # Hybrid search, PDF ingestion, Claim Auditor, Tree builder, web search
│       ├── routes/                        # Overview, Settings, and Tree route definitions
│       └── utils/                         # ONNX embeddings, mailer, keyVault, byokRouter, piiMasker, logger
└── nexusfrontend/
    ├── next.config.mjs                    # Next.js configuration (Cloudinary remote image pattern)
    ├── package.json                       # Frontend dependencies and scripts
    ├── public/
    │   ├── favicon/logo.png               # NexusNode AI brand logo
    │   └── document/tree.svg              # Knowledge Tree illustration asset
    └── src/
        ├── app/                           # App Router pages (/, /auth, /auth/login, /dashboard)
        ├── components/                    # Auth, Dashboard, Chat, Tree, Claim Auditor, PDF viewer
        ├── hooks/                         # Speech reader & typewriter stream hooks
        ├── lib/                           # API base URL, Axios client, PDF blob cache, BYOK helpers
        ├── middleware.js                  # Cookie-based route guard for /dashboard and /auth
        ├── services/                      # Domain API clients (auth, chat, documents, overview, profile, settings, tree)
        ├── store/                         # Zustand stores (auth, chat, documents, overview, profile, settings, theme, ui)
        └── utils/                         # Formatters, chart helpers, text sanitizers
```

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | Next.js 16 (App Router), React 19, Zustand 5, Tailwind CSS 4, Framer Motion, GSAP, `@xyflow/react` + `@dagrejs/dagre`, `react-pdf` / `pdfjs-dist`, `react-markdown` + KaTeX, Axios |
| **Backend** | Node.js (ESM), Express 5, Server-Sent Events (SSE), Multer (memory storage), Nodemailer (SMTP fallback) + native `fetch` HTTPS email APIs |
| **ML / RAG** | `@xenova/transformers` (`Xenova/all-MiniLM-L6-v2` 384-dim ONNX), `@langchain/textsplitters`, `pdf-parse`, hybrid cosine + BM25 + RRF (`k = 60`), NLI claim auditing |
| **Data & Storage** | MongoDB Atlas, Mongoose 9, Cloudinary (PDF and avatar storage) |
| **LLM Providers** | Groq SDK, OpenAI SDK, Google Generative AI, Anthropic Claude (via unified BYOK router) |
| **Security** | Helmet, strict origin-checked CORS (`credentials: true`), `httpOnly` + `SameSite` cookies / Bearer JWT (`HS256`), bcrypt password hashing, AES-256-GCM BYOK encryption, NoSQL operator sanitization, in-memory rate limiting |

---

## Local Setup & Environment Variables

### Prerequisites

- **Node.js** `20+` and **npm**
- **MongoDB Atlas** cluster (or local MongoDB instance)
- **Cloudinary** account for PDF and avatar storage
- **Groq API Key** (default platform inference)
- **Resend** or **Brevo** API key recommended for production OTP delivery (HTTPS port `443`), or Gmail/SMTP credentials for local development

### 1. Backend Setup (`backend/`)

```bash
cd backend
npm install
cp .env.example .env
# Fill in the required values in backend/.env
npm run dev
```

| Variable | Required | Purpose |
| --- | :---: | --- |
| `PORT` | Yes | Server listen port (defaults to `10000` in code, `5000` in `.env.example`) |
| `APP_ENV` | Recommended | `development` or `production` (falls back to `NODE_ENV`) |
| `MONGO_URI` | Yes | MongoDB Atlas connection string |
| `MONGO_DB_NAME` | Yes | Database name (default `NexusNode`) |
| `JWT_SECRET` | Yes | Signing secret for HS256 JWT tokens |
| `RESEND_API_KEY` | Recommended (Prod) | Primary HTTPS transactional email provider (port `443`) for OTP codes |
| `BREVO_API_KEY` | Optional (Prod) | Secondary HTTPS transactional email fallback (port `443`) |
| `EMAIL_FROM` | Recommended (Prod) | Verified sender header, e.g. `"NexusNode AI <no-reply@yourdomain.com>"` |
| `GMAIL_USER` / `GMAIL_PASS` | Optional (Dev) | SMTP fallback credentials when HTTPS email APIs are not configured |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | Optional | Custom SMTP server overrides |
| `FRONTEND_URLS` | Yes | Comma-separated CORS allowlist (e.g. `https://your-app.vercel.app,http://localhost:3000`) |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Yes | Cloudinary credentials for document and avatar storage |
| `GROQ_API_KEY` | Yes | Default platform LLM key |
| `GROQ_MODEL` / `GROQ_FAST_MODEL` / `GROQ_SYNTHESIS_MODEL` / `GROQ_MODELS` | Optional | Model selection and fallback chain |
| `GROQ_MAX_TOKENS` | Optional | Max completion tokens for low-latency responses |
| `GEMINI_API_KEY` | Optional | Optional Gemini integration key |
| `TAVILY_API_KEY` | Optional | Optional web search fallback key |
| `BYOK_ENCRYPTION_KEY` | Recommended | Dedicated key for AES-256-GCM BYOK vault encryption |

### 2. Frontend Setup (`nexusfrontend/`)

```bash
cd nexusfrontend
npm install
# Create nexusfrontend/.env.local with:
# NEXT_PUBLIC_API_BASE_URL=http://localhost:5000
npm run dev
```

| Variable | Required | Purpose |
| --- | :---: | --- |
| `NEXT_PUBLIC_API_BASE_URL` | Yes | Backend API base URL (used by `apiBaseUrl.js` and `httpClient.js`) |
| `NEXT_PUBLIC_API_URL` | Optional | Alias read by `httpClient.js` if set |

### 3. Production Build & Start Commands

```bash
# Backend (Render)
cd backend && npm start

# Frontend (Vercel)
cd nexusfrontend && npm run build && npm start
```

---

## API & Security Highlights

All private routes enforce JWT authentication (`requireAuth`), accept either `Authorization: Bearer <token>` or `httpOnly` cookie tokens, and scope every MongoDB query by `req.user._id` for strict tenant isolation.

| Group | Base Path | Key Endpoints | Access |
| --- | --- | --- | --- |
| **Health** | `/health` | `GET /health` | Public |
| **Auth & OTP** | `/api/auth` | `GET /check-username`, `POST /verify-email`, `POST /verify-signup-otp`, `POST /register`, `POST /login`, `POST /logout`, `POST /forgot-password`, `POST /verify-reset-otp`, `POST /reset-password` | Public (rate-limited) |
| **Session** | `/api/auth` | `GET /me`, `PATCH /tutorial` | Private |
| **Profile** | `/api/profile` | `GET /me`, `PATCH /`, `PUT /`, `PUT /personalization`, `POST /avatar`, `DELETE /avatar`, `POST /change-password` | Private |
| **Vault & RAG** | `/api/rag` | `POST /upload`, `POST /search`, `GET /documents`, `GET /documents/:id/suggestions`, `GET /documents/:id/tree`, `GET /documents/:id/page-preview`, `GET /documents/:id/preview-stream`, `GET /documents/:id/view-pdf`, `DELETE /documents/:id`, `POST /documents/:id/expand-vector-tier`, `/groups` CRUD | Private |
| **Knowledge Trees** | `/api/rag/tree` | `GET /ids`, `POST /global`, `POST /:documentId` | Private |
| **Claim Auditor** | `/api/documents` | `GET /:id/tree`, `POST /audit-claims` | Private |
| **Streaming Chat** | `/api/chat` | `POST /stream` (SSE), `POST /message`, `GET /conversations`, `POST /conversations`, `GET /conversations/:conversationId/messages`, `PUT /message/:id`, `DELETE /conversations/:id` | Private |
| **Overview** | `/api/overview` | `GET /` | Private |
| **BYOK & Settings** | `/api/settings` | `GET /config`, `PUT /neural-keys`, `GET / POST / PATCH / DELETE /byok`, `POST /vault/reindex`, `DELETE /vault/chat-history`, `DELETE /vault/purge-all` | Private |

**Security Controls:**
- **Reverse-Proxy Safe Rate Limiting:** `app.set("trust proxy", 1)` ensures accurate client IP rate limiting behind Render.
- **Transport & Origin Controls:** Helmet security headers, explicit `FRONTEND_URLS` CORS allowlist with `credentials: true`, and `SameSite=None; Secure` cookies in production.
- **Data Protection:** NoSQL operator/prototype-pollution stripping (`sanitizeInputs`), `bcrypt` password hashing, `AES-256-GCM` BYOK key encryption with `select: false`, and strict file MIME/size validation (PDFs max 10 MB, avatars max 2 MB).
- **Resilient Email Delivery:** Uses HTTPS transactional email APIs (Resend/Brevo over port `443`) on restricted cloud hosts and returns structured `503 EMAIL_DELIVERY_FAILED` errors instead of unhandled `500` responses when mail transport is unavailable.

---

## Author

**Muhammad Sufian**  
- **Live App:** [nexusnodeai.msufian.com](https://nexusnodeai.msufian.com/)
- **GitHub:** [github.com/MuhammadSufian98](https://github.com/MuhammadSufian98)
- **LinkedIn:** [linkedin.com/in/muhammad-sufian-66a6bb32b](https://www.linkedin.com/in/muhammad-sufian-66a6bb32b/)
