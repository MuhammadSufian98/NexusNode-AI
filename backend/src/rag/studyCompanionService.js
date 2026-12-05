import mongoose from "mongoose";
import Document from "./documents.model.js";
import DocumentChunk from "./documentChunks.model.js";
import DocumentGroup from "./documentGroups.model.js";
import User from "../auth/auth.model.js";
import { getEmbedding } from "./rag.controller.js";
import { hybridSearch } from "./hybridSearch.js";
import groq from "../utils/groq.js";
import { createResilientGroqCompletion } from "../utils/resilientGroq.js";
import { cleanExtractedText } from "../utils/textCleaner.js";

const VALID_ROLES = new Set(["student", "teacher", "researcher", "demo"]);
const VALID_ARTIFACTS = new Set([
  "flashcards",
  "quiz",
  "exam_bank",
  "literature_critique",
]);

function resolveActiveRole(requestedRole, user) {
  const normalizedReq = String(requestedRole || "").trim().toLowerCase();
  if (VALID_ROLES.has(normalizedReq)) {
    return normalizedReq;
  }
  if (user?.email === "demo@gmail.com") {
    return "demo";
  }
  const prefRole = String(user?.ragPreferences?.domainRole || "").trim().toLowerCase();
  if (VALID_ROLES.has(prefRole)) {
    return prefRole;
  }
  if (prefRole === "researcher") return "researcher";
  return "student";
}

function makeExcerpt(text = "", maxLen = 260) {
  const cleaned = cleanExtractedText(String(text || ""))
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "";
  if (cleaned.length <= maxLen) return cleaned;
  const sliced = cleaned.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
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

function sampleEvenly(items = [], maxCount = 12) {
  if (items.length <= maxCount) return items;
  const sampled = [];
  const step = items.length / maxCount;
  for (let i = 0; i < maxCount; i++) {
    const idx = Math.min(items.length - 1, Math.floor(i * step));
    if (!sampled.includes(items[idx])) {
      sampled.push(items[idx]);
    }
  }
  return sampled;
}

function getRoleBriefInstructions(activeRole) {
  switch (activeRole) {
    case "teacher":
      return {
        lens: "University Educator / Instructor",
        summaryFocus: "pedagogical scope, prerequisite knowledge, and instructional value",
        insightLabels: "Key Learning Objectives, Common Misconceptions, and Teaching Angles",
      };
    case "researcher":
      return {
        lens: "Principal Investigator / Academic Researcher",
        summaryFocus: "core thesis, methodology, empirical findings, and research contributions",
        insightLabels: "Methodology Assumptions, Empirical Evidence, and Limitations / Open Gaps",
      };
    case "demo":
      return {
        lens: "All-in-One Executive, Study & Research Lens",
        summaryFocus: "executive overview combining core concepts, practical takeaways, and analytical depth",
        insightLabels: "Core Definitions, Pedagogical Highlights, and Research Limitations",
      };
    case "student":
    default:
      return {
        lens: "University Student / Exam Learner",
        summaryFocus: "clear, accessible study overview of the main concepts and why they matter",
        insightLabels: "Core Definitions, Key Mechanisms, and Exam-Critical Concepts",
      };
  }
}

/**
 * Generates or returns a cached role-adaptive companion brief for a document.
 */
export async function generateDocumentBrief(
  documentId,
  userId,
  { role, forceRefresh = false } = {},
) {
  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    const err = new Error("Invalid document ID.");
    err.statusCode = 400;
    throw err;
  }

  const [doc, user] = await Promise.all([
    Document.findOne({ _id: documentId, userId }).lean(),
    User.findById(userId).select("email ragPreferences tokensUsedToday").lean(),
  ]);

  if (!doc) {
    const err = new Error("Document not found or access denied.");
    err.statusCode = 404;
    throw err;
  }

  const activeRole = resolveActiveRole(role, user);
  const fileName = doc.fileName || doc.name || "Document.pdf";
  const totalPages = Number(doc.totalPageCount || doc.pages || 1);

  const cachedRoleBrief = doc.companionBrief?.[activeRole];
  if (cachedRoleBrief && cachedRoleBrief.executiveSummary && !forceRefresh) {
    return {
      documentId: String(doc._id),
      fileName,
      totalPages,
      activeRole,
      cached: true,
      ...cachedRoleBrief,
    };
  }

  const rawChunks = await DocumentChunk.find({ documentId: doc._id })
    .sort({ "metadata.pageNumber": 1, _id: 1 })
    .select("_id text metadata")
    .lean();

  const sampledChunks = sampleEvenly(rawChunks, 16);
  const contextText = sampledChunks
    .map(
      (c, i) =>
        `[Excerpt ${i + 1} | Page ${Number(c.metadata?.pageNumber || 1)}]\n${makeExcerpt(c.text, 320)}`,
    )
    .join("\n\n");

  const roleGuide = getRoleBriefInstructions(activeRole);
  const prompt = `You are an AI Research Companion operating through the "${roleGuide.lens}" lens for the document "${fileName}" (${totalPages} pages).

Generate a structured companion brief strictly grounded in the excerpts below. Focus the executiveSummary on ${roleGuide.summaryFocus}, and tailor roleSpecificInsights around ${roleGuide.insightLabels}.

Return ONLY valid JSON matching this exact schema:
{
  "executiveSummary": "3 to 4 sentence synthesis tailored to the ${activeRole} role.",
  "keyTakeaways": [
    { "point": "Concise grounded takeaway", "page": 1 }
  ],
  "roleSpecificInsights": [
    { "label": "Insight Category", "detail": "Concise grounded explanation", "page": 1 }
  ],
  "suggestedQuestions": [
    { "question": "Specific clickable question", "topic": "Short Topic Name", "pageStart": 1, "pageEnd": 3 }
  ]
}
Constraints:
- keyTakeaways: 4 to 6 items with valid integer page numbers (1 to ${totalPages}).
- roleSpecificInsights: exactly 3 items.
- suggestedQuestions: exactly 4 items.

Document Excerpts:
${contextText}`;

  let briefPayload = {
    executiveSummary: `${fileName} spans ${totalPages} pages covering key concepts and structured findings from the uploaded document.`,
    keyTakeaways: sampledChunks.slice(0, 4).map((c) => ({
      point: makeExcerpt(c.text, 140),
      page: Number(c.metadata?.pageNumber || 1),
    })),
    roleSpecificInsights: sampledChunks.slice(0, 3).map((c, idx) => ({
      label: `Core Insight ${idx + 1}`,
      detail: makeExcerpt(c.text, 160),
      page: Number(c.metadata?.pageNumber || 1),
    })),
    suggestedQuestions: [
      {
        question: `What are the main objectives and core findings presented in ${fileName}?`,
        topic: "Overview & Objectives",
        pageStart: 1,
        pageEnd: Math.min(totalPages, 3),
      },
    ],
  };

  if (process.env.GROQ_API_KEY && sampledChunks.length > 0) {
    const completion = await createResilientGroqCompletion(groq, {
      model: "openai/gpt-oss-20b",
      temperature: 0.25,
      max_tokens: 1800,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }],
    });

    await accountTokens(userId, completion);
    const raw = completion?.choices?.[0]?.message?.content || "";
    try {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.executiveSummary) {
        briefPayload = {
          executiveSummary: String(parsed.executiveSummary).trim(),
          keyTakeaways: Array.isArray(parsed.keyTakeaways)
            ? parsed.keyTakeaways.slice(0, 6).map((k) => ({
                point: String(k.point || "").trim(),
                page: Math.max(1, Math.min(totalPages, Number(k.page) || 1)),
              }))
            : briefPayload.keyTakeaways,
          roleSpecificInsights: Array.isArray(parsed.roleSpecificInsights)
            ? parsed.roleSpecificInsights.slice(0, 3).map((ins) => ({
                label: String(ins.label || "Key Insight").trim(),
                detail: String(ins.detail || "").trim(),
                page: Math.max(1, Math.min(totalPages, Number(ins.page) || 1)),
              }))
            : briefPayload.roleSpecificInsights,
          suggestedQuestions: Array.isArray(parsed.suggestedQuestions)
            ? parsed.suggestedQuestions.slice(0, 4).map((sq) => {
                const pStart = Math.max(1, Math.min(totalPages, Number(sq.pageStart) || 1));
                const pEnd = Math.max(pStart, Math.min(totalPages, Number(sq.pageEnd) || pStart));
                return {
                  question: String(sq.question || "").trim(),
                  topic: String(sq.topic || "Section Focus").trim(),
                  pageStart: pStart,
                  pageEnd: pEnd,
                };
              })
            : briefPayload.suggestedQuestions,
        };
      }
    } catch {
      // Keep deterministic fallback briefPayload if JSON parse fails
    }
  }

  await Document.updateOne(
    { _id: doc._id },
    { $set: { [`companionBrief.${activeRole}`]: briefPayload } },
  );

  return {
    documentId: String(doc._id),
    fileName,
    totalPages,
    activeRole,
    cached: false,
    ...briefPayload,
  };
}

function getArtifactPromptSpec(artifactType, count, topic) {
  const topicNote = topic ? `Focus specifically on the topic: "${topic}".` : "";
  switch (artifactType) {
    case "quiz":
      return {
        description: `Generate ${count} multiple-choice quiz questions for a student. ${topicNote}`,
        schema: `{
  "artifactType": "quiz",
  "items": [
    {
      "id": "quiz-1",
      "question": "Clear question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctIndex": 0,
      "explanation": "Grounded explanation referencing the source",
      "page": 1,
      "documentName": "Document.pdf"
    }
  ]
}`,
      };
    case "exam_bank":
      return {
        description: `Generate ${count} exam bank questions (mix of MCQ and Short Answer, varying Easy/Medium/Hard difficulty) with grading rubrics for an instructor. ${topicNote}`,
        schema: `{
  "artifactType": "exam_bank",
  "items": [
    {
      "id": "exam-1",
      "questionType": "MCQ",
      "difficulty": "Medium",
      "question": "Exam question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answerKey": "Correct answer or model solution",
      "rubricCriteria": "Key points required for full credit",
      "page": 1,
      "documentName": "Document.pdf"
    }
  ]
}`,
      };
    case "literature_critique":
      return {
        description: `Generate ${count} rigorous literature critique items (mix of Claim, Limitation, and Open Gap) for a researcher. ${topicNote}`,
        schema: `{
  "artifactType": "literature_critique",
  "items": [
    {
      "id": "critique-1",
      "category": "Claim",
      "statement": "Concise analytical statement",
      "evidenceQuote": "Verbatim supporting quote from the excerpt",
      "implication": "Research implication or methodological significance",
      "page": 1,
      "documentName": "Document.pdf"
    }
  ]
}`,
      };
    case "flashcards":
    default:
      return {
        description: `Generate ${count} high-yield study flashcards with verbatim quote snippets for a student. ${topicNote}`,
        schema: `{
  "artifactType": "flashcards",
  "items": [
    {
      "id": "fc-1",
      "front": "Concept or question prompt",
      "back": "Clear, concise grounded answer",
      "page": 1,
      "documentName": "Document.pdf",
      "quoteSnippet": "Short verbatim supporting quote"
    }
  ]
}`,
      };
  }
}

/**
 * Generates citation-verified Study Studio artifacts (flashcards, quiz, exam_bank, literature_critique)
 * scoped to a single document or a document group.
 */
export async function generateStudyStudioArtifact({
  documentId,
  groupId,
  userId,
  artifactType = "flashcards",
  count = 6,
  topic = "",
}) {
  const normalizedType = VALID_ARTIFACTS.has(artifactType)
    ? artifactType
    : "flashcards";
  const effectiveCount = Math.max(1, Math.min(12, Number(count) || 6));
  const cleanTopic = String(topic || "").trim();

  let targetDocIds = [];
  if (groupId) {
    if (!mongoose.Types.ObjectId.isValid(groupId)) {
      const err = new Error("Invalid groupId.");
      err.statusCode = 400;
      throw err;
    }
    const group = await DocumentGroup.findOne({ _id: groupId, userId }).lean();
    if (!group) {
      const err = new Error("Document group not found or access denied.");
      err.statusCode = 404;
      throw err;
    }
    targetDocIds = (group.documentIds || []).map((id) => new mongoose.Types.ObjectId(id));
  } else if (documentId) {
    if (!mongoose.Types.ObjectId.isValid(documentId)) {
      const err = new Error("Invalid documentId.");
      err.statusCode = 400;
      throw err;
    }
    const doc = await Document.findOne({ _id: documentId, userId }).lean();
    if (!doc) {
      const err = new Error("Document not found or access denied.");
      err.statusCode = 404;
      throw err;
    }
    targetDocIds = [doc._id];
  } else {
    const err = new Error("Either documentId or groupId is required.");
    err.statusCode = 400;
    throw err;
  }

  if (targetDocIds.length === 0) {
    return {
      artifactType: normalizedType,
      documentId: documentId || null,
      groupId: groupId || null,
      topic: cleanTopic || null,
      count: 0,
      items: [],
    };
  }

  let highSignalChunks = [];
  if (cleanTopic) {
    const queryVector = await getEmbedding(cleanExtractedText(cleanTopic));
    highSignalChunks = await hybridSearch({
      queryText: cleanTopic,
      userId,
      documentId: targetDocIds.length === 1 ? targetDocIds[0] : undefined,
      documentIds: targetDocIds,
      queryVector,
      limit: 12,
      minSimilarity: 0.35,
    });
  }

  if (highSignalChunks.length < 4) {
    const rawChunks = await DocumentChunk.find({
      userId,
      documentId: { $in: targetDocIds },
    })
      .sort({ "metadata.pageNumber": 1, _id: 1 })
      .select("_id text metadata fileName documentId")
      .lean();
    highSignalChunks = sampleEvenly(rawChunks, 12);
  }

  const contextBlock = highSignalChunks
    .slice(0, 12)
    .map(
      (c, i) =>
        `[${i + 1}] (${c.fileName || "Document.pdf"} | Page ${Number(c.metadata?.pageNumber || 1)})\n${makeExcerpt(c.text, 420)}`,
    )
    .join("\n\n");

  const spec = getArtifactPromptSpec(normalizedType, effectiveCount, cleanTopic);
  const prompt = `${spec.description}

STRICT GROUNDING RULES:
- Base EVERY item strictly on the provided source excerpts.
- Cite the exact integer "page" and exact "documentName" from the excerpt header.
- Return ONLY valid JSON matching this schema:
${spec.schema}

Source Excerpts:
${contextBlock}`;

  let items = [];
  if (process.env.GROQ_API_KEY && highSignalChunks.length > 0) {
    const completion = await createResilientGroqCompletion(groq, {
      model: "openai/gpt-oss-120b",
      temperature: 0.3,
      max_tokens: 2400,
      response_format: { type: "json_object" },
      messages: [{ role: "user", content: prompt }],
    });

    await accountTokens(userId, completion);
    const raw = completion?.choices?.[0]?.message?.content || "";
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.items)) {
        items = parsed.items.slice(0, effectiveCount);
      }
    } catch {
      items = [];
    }
  }

  return {
    artifactType: normalizedType,
    documentId: documentId || null,
    groupId: groupId || null,
    topic: cleanTopic || null,
    count: items.length,
    items,
  };
}
