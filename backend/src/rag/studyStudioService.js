import mongoose from "mongoose";
import Document from "./documents.model.js";
import DocumentChunk from "./documentChunks.model.js";
import StudyArtifact from "../models/StudyArtifact.js";
import User from "../auth/auth.model.js";
import { getEmbedding } from "./rag.controller.js";
import { hybridSearch } from "./hybridSearch.js";
import groq from "../utils/groq.js";
import { createResilientGroqCompletion } from "../utils/resilientGroq.js";
import { cleanExtractedText } from "../utils/textCleaner.js";

const VALID_ROLES = new Set(["student", "teacher", "researcher"]);
const VALID_DIFFICULTIES = new Set(["easy", "medium", "hard", "mixed"]);

const ROLE_ALLOWED_MODES = {
  student: new Set(["flashcards", "practice_quiz", "concept_guide"]),
  teacher: new Set(["exam_paper", "rubric_bank"]),
  researcher: new Set(["literature_synthesis", "limitations_matrix"]),
};

const ROLE_DEFAULT_MODE = {
  student: "flashcards",
  teacher: "exam_paper",
  researcher: "literature_synthesis",
};

const MODE_ALIASES = {
  exam_generator: "exam_paper",
  exam_bank: "exam_paper",
  exam_paper: "exam_paper",
  rubric_bank: "rubric_bank",
  flashcards: "flashcards",
  practice_quiz: "practice_quiz",
  quiz: "practice_quiz",
  concept_guide: "concept_guide",
  research_brief: "literature_synthesis",
  literature_synthesis: "literature_synthesis",
  literature_critique: "limitations_matrix",
  limitations_matrix: "limitations_matrix",
};

export function isDemoStudioUser(user) {
  return String(user?.email || "").trim().toLowerCase() === "demo@gmail.com";
}

export function resolveEffectiveStudioRole(user, requestedRole) {
  const isDemoAccount = isDemoStudioUser(user);
  if (isDemoAccount) {
    const normalized = String(requestedRole || "").trim().toLowerCase();
    return VALID_ROLES.has(normalized) ? normalized : "student";
  }

  const domainRole = String(user?.ragPreferences?.domainRole || "")
    .trim()
    .toLowerCase();
  if (
    domainRole.includes("teacher") ||
    domainRole.includes("educator") ||
    domainRole.includes("professor")
  ) {
    return "teacher";
  }
  if (domainRole.includes("research")) {
    return "researcher";
  }
  return "student";
}

function makeExcerpt(text = "", maxLen = 380) {
  const cleaned = cleanExtractedText(String(text || ""))
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function sampleChunksAcrossDocs(docChunksMap, maxTotal = 16) {
  const docIds = Array.from(docChunksMap.keys());
  if (docIds.length === 0) return [];

  const perDocQuota = Math.max(1, Math.floor(maxTotal / docIds.length));
  const selected = [];

  for (const docId of docIds) {
    const chunks = docChunksMap.get(docId) || [];
    if (chunks.length <= perDocQuota) {
      selected.push(...chunks);
      continue;
    }
    for (let i = 0; i < perDocQuota; i++) {
      const idx = Math.min(
        chunks.length - 1,
        Math.floor((i * (chunks.length - 1)) / Math.max(1, perDocQuota - 1)),
      );
      if (!selected.includes(chunks[idx])) {
        selected.push(chunks[idx]);
      }
    }
  }

  if (selected.length < maxTotal) {
    for (const docId of docIds) {
      for (const c of docChunksMap.get(docId) || []) {
        if (selected.length >= maxTotal) break;
        if (!selected.includes(c)) selected.push(c);
      }
    }
  }

  return selected.slice(0, maxTotal);
}

async function accountTokens(userId, completion) {
  const tokensUsed = Number(completion?.usage?.total_tokens || 0);
  if (userId && tokensUsed > 0) {
    await User.updateOne(
      { _id: userId },
      { $inc: { tokensUsedToday: tokensUsed } },
    );
  }
}

function resolveRoleAndMode(user, rawRole, rawMode) {
  const effectiveRole = resolveEffectiveStudioRole(user, rawRole);
  const canonicalMode = MODE_ALIASES[String(rawMode || "").trim().toLowerCase()] || null;
  const allowed = ROLE_ALLOWED_MODES[effectiveRole];

  const effectiveMode =
    canonicalMode && allowed.has(canonicalMode)
      ? canonicalMode
      : ROLE_DEFAULT_MODE[effectiveRole];

  return {
    role: effectiveRole,
    mode: effectiveMode,
  };
}

function buildRolePrompt({
  role,
  mode,
  difficulty,
  questionTypes,
  count,
  topic,
  contextBlock,
  docNames,
}) {
  const topicDirective = topic
    ? `Focus specifically on the topic: "${topic}".`
    : `Cover concepts proportionally across all provided source documents: ${docNames.join(", ")}.`;

  const groundingRules = `STRICT GROUNDING RULES:
- Every single item MUST be strictly grounded in the provided Source Excerpts.
- Every item MUST include exact "documentName", integer "page", and a short verbatim "quoteSnippet" where specified.`;

  if (role === "student") {
    if (mode === "practice_quiz") {
      return `You are an interactive study coach building a self-grading practice quiz for a student.
${topicDirective}
Generate ${count} multiple-choice questions at "${difficulty}" difficulty.
${groundingRules}

Return ONLY valid JSON:
{
  "title": "Practice Quiz Title",
  "role": "student",
  "mode": "practice_quiz",
  "difficulty": "${difficulty}",
  "items": [
    {
      "id": "pq-1",
      "difficulty": "medium",
      "question": "Clear MCQ question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Grounded explanation referencing the source",
      "page": 1,
      "documentName": "Document.pdf"
    }
  ]
}

Source Excerpts:
${contextBlock}`;
    }

    if (mode === "concept_guide") {
      return `You are an academic tutor creating a structured Concept Guide for a student.
${topicDirective}
Generate a clear summary and ${count} key concepts.
${groundingRules}

Return ONLY valid JSON:
{
  "title": "Concept Guide Title",
  "role": "student",
  "mode": "concept_guide",
  "summary": "3 to 4 sentence clear overview for a student.",
  "keyConcepts": [
    {
      "term": "Concept Name",
      "explanation": "Clear student-friendly explanation",
      "example": "Grounded example or application from the text",
      "page": 1,
      "documentName": "Document.pdf"
    }
  ]
}

Source Excerpts:
${contextBlock}`;
    }

    // flashcards
    return `You are an expert study coach building an active-recall flashcard deck for a student.
${topicDirective}
Generate ${count} high-yield flashcards.
${groundingRules}

Return ONLY valid JSON:
{
  "title": "Active-Recall Flashcard Deck",
  "role": "student",
  "mode": "flashcards",
  "items": [
    {
      "id": "fc-1",
      "front": "Concise concept or recall question",
      "back": "Clear, accurate grounded answer",
      "hint": "Brief memory cue",
      "page": 1,
      "documentName": "Document.pdf",
      "quoteSnippet": "Verbatim supporting quote from excerpt"
    }
  ]
}

Source Excerpts:
${contextBlock}`;
  }

  if (role === "teacher") {
    const diffGuide =
      difficulty === "mixed"
        ? "Distribute difficulty across ~30% Easy, ~40% Medium, and ~30% Hard."
        : `Set all questions to "${difficulty}" difficulty.`;
    const typesList =
      Array.isArray(questionTypes) && questionTypes.length > 0
        ? questionTypes.join(", ")
        : "mcq, short_answer";

    return `You are an experienced university professor creating a formal ${mode === "rubric_bank" ? "rubric-backed assessment bank" : "exam paper"}.
${topicDirective}
Generate ${count} questions using types [${typesList}]. ${diffGuide}
${groundingRules}

Return ONLY valid JSON:
{
  "title": "Exam Paper Title",
  "role": "teacher",
  "mode": "${mode}",
  "difficulty": "${difficulty}",
  "totalMarks": 100,
  "durationMinutes": 60,
  "instructions": "Clear exam instructions for students.",
  "items": [
    {
      "id": "q-1",
      "number": 1,
      "type": "mcq",
      "difficulty": "medium",
      "marks": 5,
      "question": "Formal exam question",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctOptionIndex": 0,
      "modelAnswer": "Complete model answer",
      "gradingRubric": "Point-by-point grading rubric criteria",
      "page": 1,
      "documentName": "Document.pdf",
      "quoteSnippet": "Verbatim supporting quote from excerpt"
    }
  ]
}
Note: For "short_answer" or "long_essay" types, set "options" and "correctOptionIndex" to null.

Source Excerpts:
${contextBlock}`;
  }

  // researcher
  if (mode === "limitations_matrix") {
    return `You are a Principal Investigator constructing a rigorous Limitations & Open Gaps Matrix.
${topicDirective}
Generate ${count} analytical entries (mix of "Limitation", "Assumption", and "Open Research Gap").
${groundingRules}

Return ONLY valid JSON:
{
  "title": "Limitations & Open Research Gaps Matrix",
  "role": "researcher",
  "mode": "limitations_matrix",
  "items": [
    {
      "id": "lim-1",
      "category": "Limitation",
      "claim": "Concise analytical claim",
      "evidenceQuote": "Verbatim supporting quote from excerpt",
      "futureDirection": "Concrete future research direction",
      "page": 1,
      "documentName": "Document.pdf"
    }
  ]
}

Source Excerpts:
${contextBlock}`;
  }

  // literature_synthesis
  return `You are a Principal Research Analyst authoring a cross-document Literature Synthesis.
${topicDirective}
${groundingRules}

Return ONLY valid JSON:
{
  "title": "Literature Synthesis & Methodology Comparison",
  "role": "researcher",
  "mode": "literature_synthesis",
  "executiveAbstract": "4-sentence academic abstract synthesizing the corpus.",
  "thematicFindings": [
    {
      "theme": "Thematic Area",
      "synthesis": "Concise synthesis grounded in the source",
      "page": 1,
      "documentName": "Document.pdf",
      "quoteSnippet": "Verbatim supporting quote from excerpt"
    }
  ],
  "methodologyComparison": [
    {
      "aspect": "Methodology / Evaluation Aspect",
      "detail": "Grounded comparison or technical detail",
      "page": 1,
      "documentName": "Document.pdf"
    }
  ]
}

Source Excerpts:
${contextBlock}`;
}

function attachDocumentIds(payload, docNameToId, defaultDocId) {
  const resolveId = (docName) => {
    if (!docName) return defaultDocId;
    const exact = docNameToId.get(docName);
    if (exact) return exact;
    const lower = String(docName).toLowerCase();
    for (const [name, id] of docNameToId.entries()) {
      if (name.toLowerCase() === lower || name.toLowerCase().includes(lower)) {
        return id;
      }
    }
    return defaultDocId;
  };

  const enrichList = (arr) =>
    Array.isArray(arr)
      ? arr.map((item) => ({
          ...item,
          documentId: item.documentId || resolveId(item.documentName),
          page: Math.max(1, Number(item.page) || 1),
        }))
      : arr;

  if (payload.items) payload.items = enrichList(payload.items);
  if (payload.keyConcepts) payload.keyConcepts = enrichList(payload.keyConcepts);
  if (payload.thematicFindings) payload.thematicFindings = enrichList(payload.thematicFindings);
  if (payload.methodologyComparison) payload.methodologyComparison = enrichList(payload.methodologyComparison);
  return payload;
}

/**
 * Generates role-targeted Study & Exam Studio content across selected PDFs or the entire vault.
 */
export async function generateStudyStudioContent({
  user = null,
  userId,
  role = "student",
  mode,
  documentIds = [],
  useAllDocuments = false,
  difficulty = "mixed",
  questionTypes = ["mcq", "short_answer"],
  count = 8,
  topic = "",
  forceRefresh = false,
}) {
  const effectiveUserId = userId || user?._id;
  const userRecord =
    user && user.email !== undefined
      ? user
      : await User.findById(effectiveUserId).select("_id email ragPreferences").lean();

  const { role: resolvedRole, mode: resolvedMode } = resolveRoleAndMode(
    userRecord,
    role,
    mode,
  );
  const normalizedDifficulty = VALID_DIFFICULTIES.has(String(difficulty).toLowerCase())
    ? String(difficulty).toLowerCase()
    : "mixed";
  const effectiveCount = Math.min(30, Math.max(3, Number(count) || 8));
  const cleanTopic = String(topic || "").trim();

  // 1. Document Scope Resolution
  let targetDocs = [];
  if (useAllDocuments === true || !Array.isArray(documentIds) || documentIds.length === 0) {
    targetDocs = await Document.find({ userId, status: "ready" })
      .sort({ createdAt: -1 })
      .select("_id fileName name totalPageCount pages")
      .lean();
  } else {
    const validIds = documentIds
      .filter((id) => id && mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    if (validIds.length === 0) {
      const err = new Error("No valid documentIds provided.");
      err.statusCode = 400;
      throw err;
    }
    targetDocs = await Document.find({
      _id: { $in: validIds },
      userId,
      status: "ready",
    })
      .select("_id fileName name totalPageCount pages")
      .lean();
  }

  if (targetDocs.length === 0) {
    const err = new Error("No ready indexed documents found for Study Studio generation.");
    err.statusCode = 400;
    throw err;
  }

  const targetDocIds = targetDocs.map((d) => d._id);
  const sortedDocIds = targetDocIds.map(String).sort();
  const scopeKey = `${resolvedRole}:${resolvedMode}:${normalizedDifficulty}:${effectiveCount}:${sortedDocIds.join(",")}:${cleanTopic}`;

  if (!forceRefresh) {
    const existing = await StudyArtifact.findOne({ userId, scopeKey })
      .sort({ updatedAt: -1 })
      .lean();
    if (existing && existing.payload) {
      return {
        ...existing.payload,
        artifactId: existing._id,
        cached: true,
        updatedAt: existing.updatedAt,
      };
    }
  }

  const docNameToId = new Map(
    targetDocs.map((d) => [d.fileName || d.name || "Document.pdf", String(d._id)]),
  );
  const docNames = Array.from(docNameToId.keys());
  const defaultDocId = String(targetDocs[0]._id);

  // 2. Balanced Multi-PDF Context
  let selectedChunks = [];
  if (cleanTopic) {
    const queryVector = await getEmbedding(cleanExtractedText(cleanTopic));
    selectedChunks = await hybridSearch({
      queryText: cleanTopic,
      userId,
      documentId: targetDocIds.length === 1 ? targetDocIds[0] : undefined,
      documentIds: targetDocIds,
      queryVector,
      limit: 16,
      minSimilarity: 0.35,
    });
  }

  if (selectedChunks.length < 4) {
    const allChunks = await DocumentChunk.find({
      userId,
      documentId: { $in: targetDocIds },
    })
      .sort({ "metadata.pageNumber": 1, _id: 1 })
      .select("_id text metadata fileName documentId")
      .lean();

    const docChunksMap = new Map();
    for (const c of allChunks) {
      const idStr = String(c.documentId);
      if (!docChunksMap.has(idStr)) docChunksMap.set(idStr, []);
      docChunksMap.get(idStr).push(c);
    }
    selectedChunks = sampleChunksAcrossDocs(docChunksMap, 16);
  }

  const contextBlock = selectedChunks
    .slice(0, 16)
    .map(
      (c, i) =>
        `[${i + 1}] (documentName: "${c.fileName || "Document.pdf"}" | Page ${Number(c.metadata?.pageNumber || 1)})\n${makeExcerpt(c.text, 400)}`,
    )
    .join("\n\n");

  const prompt = buildRolePrompt({
    role: resolvedRole,
    mode: resolvedMode,
    difficulty: normalizedDifficulty,
    questionTypes,
    count: effectiveCount,
    topic: cleanTopic,
    contextBlock,
    docNames,
  });

  // 3. Role-Targeted Structured Output
  const completion = await createResilientGroqCompletion(groq, {
    model: "openai/gpt-oss-120b",
    temperature: 0.25,
    max_tokens: effectiveCount >= 12 ? 4096 : 3200,
    response_format: { type: "json_object" },
    messages: [{ role: "user", content: prompt }],
  });

  await accountTokens(userId, completion);

  const raw = completion?.choices?.[0]?.message?.content || "{}";
  let parsed = {};
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = {};
  }

  const enriched = attachDocumentIds(parsed, docNameToId, defaultDocId);

  const resultPayload = {
    role: resolvedRole,
    mode: resolvedMode,
    documentCount: targetDocs.length,
    documentIds: targetDocIds.map(String),
    topic: cleanTopic || null,
    ...enriched,
  };

  const title =
    String(resultPayload.title || "").trim() ||
    `${resolvedRole.toUpperCase()} — ${resolvedMode}`;

  const saved = await StudyArtifact.findOneAndUpdate(
    { userId, scopeKey },
    {
      $set: {
        userId,
        role: resolvedRole,
        mode: resolvedMode,
        scopeKey,
        title,
        difficulty: normalizedDifficulty,
        topic: cleanTopic || null,
        documentIds: targetDocIds,
        documentCount: targetDocs.length,
        payload: resultPayload,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean();

  return {
    ...resultPayload,
    artifactId: saved._id,
    cached: false,
    updatedAt: saved.updatedAt,
  };
}

/**
 * Lists the user's saved Study & Exam Studio artifacts sorted by most recently updated.
 * Standard users are strictly scoped to their effective role; demo@gmail.com sees all roles.
 */
export async function listStudyStudioHistory(userOrId, limit = 20) {
  const effectiveLimit = Math.max(1, Math.min(50, Number(limit) || 20));
  const userRecord =
    userOrId && typeof userOrId === "object" && userOrId.email !== undefined
      ? userOrId
      : await User.findById(userOrId).select("_id email ragPreferences").lean();

  const filter = { userId: userRecord._id };
  if (!isDemoStudioUser(userRecord)) {
    filter.role = resolveEffectiveStudioRole(userRecord);
  }

  return StudyArtifact.find(filter)
    .sort({ updatedAt: -1 })
    .limit(effectiveLimit)
    .lean();
}

/**
 * Deletes a saved Study & Exam Studio artifact owned by the user.
 */
export async function deleteStudyStudioArtifact(artifactId, userId) {
  if (!mongoose.Types.ObjectId.isValid(artifactId)) {
    const err = new Error("Invalid artifact ID.");
    err.statusCode = 400;
    throw err;
  }
  const deleted = await StudyArtifact.findOneAndDelete({
    _id: artifactId,
    userId,
  }).lean();
  if (!deleted) {
    const err = new Error("Saved study artifact not found.");
    err.statusCode = 404;
    throw err;
  }
  return { deleted: true, id: String(deleted._id) };
}

export default generateStudyStudioContent;
