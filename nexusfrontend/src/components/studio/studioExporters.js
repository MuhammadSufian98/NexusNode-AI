"use client";

function triggerBlobDownload(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value) {
  const str = String(value ?? "").replace(/\r?\n/g, " ");
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function slugify(text) {
  return (
    String(text || "study-studio")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "study-studio"
  );
}

/**
 * Programmatic jsPDF generator for all Study & Exam Studio payloads.
 * Uses splitTextToSize after setting font/size + automatic y-cursor pagination.
 */
export async function exportStudioToPdf(artifact = {}, options = {}) {
  const { includeAnswers = true, title, scopeLabel, role, difficulty, filename } = options;
  const { jsPDF } = await import("jspdf");

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();   // 595.28 pt
  const pageHeight = doc.internal.pageSize.getHeight(); // 841.89 pt
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;              // 499.28 pt
  let y = margin;

  const writeWrapped = (
    text,
    { fontSize = 10.5, bold = false, italic = false, color = [28, 25, 23], indent = 0, spaceAfter = 6 } = {}
  ) => {
    if (!text) return;
    const clean = String(text).trim();
    if (!clean) return;
    doc.setFont("helvetica", bold ? "bold" : italic ? "italic" : "normal");
    doc.setFontSize(fontSize);
    doc.setTextColor(color[0], color[1], color[2]);
    const lines = doc.splitTextToSize(clean, maxWidth - indent);
    const lineHeight = fontSize * 1.42;
    for (const line of lines) {
      if (y + lineHeight > pageHeight - margin) {
        doc.addPage();
        y = margin;
      }
      doc.text(line, margin + indent, y);
      y += lineHeight;
    }
    y += spaceAfter;
  };

  const writeRule = () => {
    if (y + 14 > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
    doc.setDrawColor(230, 226, 218);
    doc.setLineWidth(1);
    doc.line(margin, y, pageWidth - margin, y);
    y += 14;
  };

  const mode = artifact.mode || "exam_paper";
  const items = Array.isArray(artifact.items) ? artifact.items : [];
  const docTitle =
    title ||
    artifact.title ||
    (includeAnswers ? "NexusNode AI — Study & Solution Pack" : "NexusNode AI — Student Examination Paper");

  writeWrapped(docTitle, {
    fontSize: 16,
    bold: true,
    color: includeAnswers ? [217, 93, 57] : [28, 25, 23],
    spaceAfter: 4,
  });

  const metaParts = [
    role ? `Role: ${role}` : null,
    difficulty ? `Difficulty: ${difficulty}` : null,
    scopeLabel ? `Sources: ${scopeLabel}` : null,
    artifact.totalMarks ? `Total Marks: ${artifact.totalMarks}` : null,
  ].filter(Boolean);
  if (metaParts.length > 0) {
    writeWrapped(metaParts.join("  |  "), {
      fontSize: 9.5,
      color: [87, 83, 78],
      spaceAfter: 8,
    });
  }

  if (!includeAnswers && (mode === "exam_paper" || mode === "rubric_bank" || mode === "exam")) {
    writeWrapped(
      "Name: ________________________   Roll No: ______________   Date: ____________",
      { fontSize: 10, bold: true, spaceAfter: 8 }
    );
  }

  if (artifact.instructions) {
    writeWrapped(`Instructions: ${artifact.instructions}`, {
      fontSize: 10,
      color: [68, 64, 60],
      spaceAfter: 8,
    });
  }

  writeRule();

  // 1. Flashcards
  if (mode === "flashcards") {
    items.forEach((fc, idx) => {
      writeWrapped(`Card ${idx + 1}: ${fc.front || ""}`, {
        fontSize: 11,
        bold: true,
        spaceAfter: 3,
      });
      if (fc.hint) {
        writeWrapped(`Hint: ${fc.hint}`, {
          fontSize: 9.5,
          italic: true,
          color: [87, 83, 78],
          indent: 12,
          spaceAfter: 3,
        });
      }
      if (includeAnswers && fc.back) {
        writeWrapped(`Answer: ${fc.back}`, {
          fontSize: 10,
          indent: 12,
          spaceAfter: 3,
        });
      }
      if (includeAnswers && fc.quoteSnippet) {
        writeWrapped(`"${fc.quoteSnippet}"`, {
          fontSize: 9.5,
          italic: true,
          color: [87, 83, 78],
          indent: 12,
          spaceAfter: 3,
        });
      }
      writeWrapped(
        `[${fc.documentName || "Document"} — Page ${fc.page || 1}]`,
        { fontSize: 9, bold: true, color: [217, 93, 57], indent: 12, spaceAfter: 10 }
      );
    });
  }
  // 2. Concept Study Guide
  else if (mode === "concept_guide") {
    if (artifact.summary) {
      writeWrapped("Concept Summary", { fontSize: 12, bold: true, spaceAfter: 4 });
      writeWrapped(artifact.summary, { fontSize: 10, spaceAfter: 10 });
    }
    const concepts =
      Array.isArray(artifact.keyConcepts) && artifact.keyConcepts.length > 0
        ? artifact.keyConcepts
        : items;
    concepts.forEach((c, idx) => {
      writeWrapped(`${idx + 1}. ${c.term || c.title || "Concept"}`, {
        fontSize: 11,
        bold: true,
        spaceAfter: 3,
      });
      if (c.explanation || c.detail) {
        writeWrapped(c.explanation || c.detail, {
          fontSize: 10,
          indent: 12,
          spaceAfter: 3,
        });
      }
      if (c.example) {
        writeWrapped(`Example: ${c.example}`, {
          fontSize: 9.5,
          color: [68, 64, 60],
          indent: 12,
          spaceAfter: 3,
        });
      }
      writeWrapped(
        `[${c.documentName || "Document"} — Page ${c.page || 1}]`,
        { fontSize: 9, bold: true, color: [217, 93, 57], indent: 12, spaceAfter: 10 }
      );
    });
  }
  // 3. Researcher Literature Synthesis
  else if (mode === "literature_synthesis" || mode === "brief") {
    const absText = artifact.executiveAbstract || artifact.executiveSummary || artifact.summary;
    if (absText) {
      writeWrapped("Executive Abstract", { fontSize: 12, bold: true, spaceAfter: 4 });
      writeWrapped(absText, { fontSize: 10, spaceAfter: 10 });
    }

    const findings =
      Array.isArray(artifact.thematicFindings) && artifact.thematicFindings.length > 0
        ? artifact.thematicFindings
        : items;
    if (findings.length > 0) {
      writeWrapped("Thematic Findings", { fontSize: 12, bold: true, spaceAfter: 6 });
      findings.forEach((item, idx) => {
        writeWrapped(
          `${idx + 1}. ${item.theme || item.heading || item.title || "Finding"}`,
          { fontSize: 11, bold: true, spaceAfter: 3 }
        );
        const body = item.synthesis || item.detail || item.explanation || item.summary || "";
        if (body) {
          writeWrapped(body, { fontSize: 10, indent: 12, spaceAfter: 3 });
        }
        if (item.quoteSnippet) {
          writeWrapped(`"${item.quoteSnippet}"`, {
            fontSize: 9.5,
            italic: true,
            color: [87, 83, 78],
            indent: 12,
            spaceAfter: 3,
          });
        }
        writeWrapped(
          `[${item.documentName || "Document"} — Page ${item.page || 1}]`,
          { fontSize: 9, bold: true, color: [217, 93, 57], indent: 12, spaceAfter: 10 }
        );
      });
    }

    const methods = Array.isArray(artifact.methodologyComparison)
      ? artifact.methodologyComparison
      : [];
    if (methods.length > 0) {
      writeWrapped("Methodology Comparison", { fontSize: 12, bold: true, spaceAfter: 6 });
      methods.forEach((item, idx) => {
        writeWrapped(
          `${idx + 1}. ${item.aspect || item.paper || item.documentName || "Study"}`,
          { fontSize: 11, bold: true, spaceAfter: 3 }
        );
        const body = item.detail || item.comparison || item.methodology || item.summary || "";
        if (body) {
          writeWrapped(body, { fontSize: 10, indent: 12, spaceAfter: 3 });
        }
        writeWrapped(
          `[${item.documentName || item.paper || "Document"} — Page ${item.page || 1}]`,
          { fontSize: 9, bold: true, color: [217, 93, 57], indent: 12, spaceAfter: 10 }
        );
      });
    }
  }
  // 4. Researcher Limitations & Research Gaps Matrix
  else if (mode === "limitations_matrix") {
    const absText = artifact.executiveAbstract || artifact.executiveSummary || artifact.summary;
    if (absText) {
      writeWrapped("Overview", { fontSize: 12, bold: true, spaceAfter: 4 });
      writeWrapped(absText, { fontSize: 10, spaceAfter: 10 });
    }
    if (items.length > 0) {
      writeWrapped("Limitations & Research Gaps Matrix", {
        fontSize: 12,
        bold: true,
        spaceAfter: 6,
      });
      items.forEach((item, idx) => {
        const prefix = item.category ? `[${item.category}] ` : `${idx + 1}. `;
        writeWrapped(`${prefix}${item.claim || item.issue || item.title || "Limitation"}`, {
          fontSize: 11,
          bold: true,
          spaceAfter: 3,
        });
        const evidence = item.evidenceQuote || item.evidence || item.detail || "";
        if (evidence) {
          writeWrapped(evidence, { fontSize: 10, indent: 12, spaceAfter: 3 });
        }
        if (item.futureDirection) {
          writeWrapped(`Future Direction: ${item.futureDirection}`, {
            fontSize: 9.5,
            color: [68, 64, 60],
            indent: 12,
            spaceAfter: 3,
          });
        }
        writeWrapped(
          `[${item.documentName || "Document"} — Page ${item.page || 1}]`,
          { fontSize: 9, bold: true, color: [217, 93, 57], indent: 12, spaceAfter: 10 }
        );
      });
    }
  }
  // 5. Exam Paper / Rubric Bank / Practice Quiz
  else {
    items.forEach((q, idx) => {
      const marks = q.marks ? ` • ${q.marks} marks` : "";
      const diff = q.difficulty ? ` • ${q.difficulty}` : "";
      writeWrapped(`Q${idx + 1}. [${q.type || "Question"}${marks}${diff}] ${q.question || ""}`, {
        fontSize: 11,
        bold: true,
        spaceAfter: 5,
      });

      if (Array.isArray(q.options) && q.options.length > 0) {
        q.options.forEach((opt, optIdx) => {
          const letter = String.fromCharCode(65 + optIdx);
          const isCorrect = includeAnswers && optIdx === q.correctIndex;
          writeWrapped(`${isCorrect ? "[CORRECT] " : ""}${letter}.  ${opt}`, {
            fontSize: 10,
            bold: isCorrect,
            color: isCorrect ? [21, 128, 61] : [68, 64, 60],
            indent: 16,
            spaceAfter: 3,
          });
        });
      } else if (!includeAnswers) {
        const lineCount = q.type === "Analytical Essay" || q.type === "Analytical" ? 5 : 3;
        for (let i = 0; i < lineCount; i += 1) {
          writeWrapped("___________________________________________________________________", {
            fontSize: 10,
            color: [180, 174, 165],
            indent: 14,
            spaceAfter: 6,
          });
        }
      }

      if (includeAnswers) {
        if (q.modelAnswer || q.answerKey) {
          writeWrapped(`Model Answer: ${q.modelAnswer || q.answerKey}`, {
            fontSize: 10,
            indent: 14,
            spaceAfter: 3,
          });
        }
        if (q.gradingRubric || q.rubric) {
          writeWrapped(`Grading Rubric: ${q.gradingRubric || q.rubric}`, {
            fontSize: 9.5,
            color: [87, 83, 78],
            indent: 14,
            spaceAfter: 3,
          });
        }
        if (q.explanation) {
          writeWrapped(`Explanation: ${q.explanation}`, {
            fontSize: 9.5,
            color: [87, 83, 78],
            indent: 14,
            spaceAfter: 3,
          });
        }
        writeWrapped(
          `[${q.documentName || "Document"} — Page ${q.page || 1}]`,
          { fontSize: 9, bold: true, color: [217, 93, 57], indent: 14, spaceAfter: 12 }
        );
      } else {
        y += 8;
      }
    });
  }

  const outName =
    filename ||
    `${includeAnswers ? "nexusnode" : "student-exam"}-${mode}-${slugify(title || scopeLabel)}.pdf`;
  doc.save(outName);
}

export function exportStudioMarkdown(payload = {}, meta = {}) {
  const mode = payload.mode || "exam_paper";
  const items = Array.isArray(payload.items) ? payload.items : [];
  const lines = [
    `# ${meta.title || payload.title || "NexusNode AI — Study & Exam Studio"}`,
    `**Scope:** ${meta.scopeLabel || "Selected Documents"}  `,
    `**Mode:** ${mode}  `,
    "",
  ];

  if (mode === "flashcards") {
    items.forEach((fc, idx) => {
      lines.push(`### Card ${idx + 1}`);
      lines.push(`- **Front:** ${fc.front}`);
      if (fc.hint) lines.push(`- **Hint:** ${fc.hint}`);
      lines.push(`- **Back:** ${fc.back}`);
      if (fc.quoteSnippet) lines.push(`- **Quote:** "${fc.quoteSnippet}"`);
      lines.push(`- **Source:** [${fc.documentName || "Document"} — Page ${fc.page || 1}]\n`);
    });
  } else if (mode === "concept_guide") {
    if (payload.summary) lines.push("## Summary", payload.summary, "");
    const concepts =
      Array.isArray(payload.keyConcepts) && payload.keyConcepts.length > 0
        ? payload.keyConcepts
        : items;
    concepts.forEach((c, idx) => {
      lines.push(`### ${idx + 1}. ${c.term || c.title || "Concept"}`);
      lines.push(c.explanation || c.detail || "");
      if (c.example) lines.push(`**Example:** ${c.example}`);
      lines.push(`**Source:** [${c.documentName || "Document"} — Page ${c.page || 1}]\n`);
    });
  } else if (mode === "literature_synthesis" || mode === "limitations_matrix") {
    const absText = payload.executiveAbstract || payload.executiveSummary || payload.summary;
    if (absText) lines.push("## Executive Abstract", absText, "");
    (payload.thematicFindings || []).forEach((f, idx) => {
      lines.push(`### ${idx + 1}. ${f.theme || f.heading || f.title || "Finding"}`);
      lines.push(f.synthesis || f.detail || f.explanation || f.summary || "");
      if (f.quoteSnippet) lines.push(`> "${f.quoteSnippet}"`);
      lines.push(`**Source:** [${f.documentName || "Document"} — Page ${f.page || 1}]\n`);
    });
    (payload.methodologyComparison || []).forEach((m, idx) => {
      lines.push(`- **${idx + 1}. ${m.aspect || m.paper || m.documentName}:** ${m.detail || m.comparison || m.methodology || m.summary || ""} *(${m.documentName || m.paper || "Document"} — Page ${m.page || 1})*`);
    });
    items.forEach((it, idx) => {
      const cat = it.category ? `[${it.category}] ` : "";
      lines.push(`- **${idx + 1}. ${cat}${it.claim || it.issue || it.title || "Item"}:** ${it.evidenceQuote || it.evidence || it.detail || ""} ${it.futureDirection ? `| *Future Direction:* ${it.futureDirection}` : ""} *(${it.documentName || "Document"} — Page ${it.page || 1})*`);
    });
  } else {
    items.forEach((q, idx) => {
      lines.push(`## Q${idx + 1}. ${q.question}`);
      if (Array.isArray(q.options)) {
        q.options.forEach((opt, i) => {
          const mark = i === q.correctIndex ? " *(Correct)*" : "";
          lines.push(`- **${String.fromCharCode(65 + i)}.** ${opt}${mark}`);
        });
      }
      if (q.modelAnswer || q.answerKey) lines.push(`\n**Model Answer:** ${q.modelAnswer || q.answerKey}`);
      if (q.gradingRubric || q.rubric) lines.push(`**Grading Rubric:** ${q.gradingRubric || q.rubric}`);
      if (q.explanation) lines.push(`**Explanation:** ${q.explanation}`);
      lines.push(`**Source:** [${q.documentName || "Document"} — Page ${q.page || 1}]\n`);
    });
  }

  triggerBlobDownload(
    lines.join("\n"),
    `nexusnode-${mode}-${slugify(meta.topicFocus || meta.scopeLabel)}.md`,
    "text/markdown;charset=utf-8"
  );
}

export function exportFlashcardsCsv(items = [], meta = {}) {
  const header = "Front,Back,Source";
  const rows = items.map((fc) => {
    const source = `${fc.documentName || "Document"} — Page ${fc.page || 1}`;
    return [
      escapeCsvCell(fc.front),
      escapeCsvCell(fc.back),
      escapeCsvCell(source),
    ].join(",");
  });
  triggerBlobDownload(
    [header, ...rows].join("\n"),
    `flashcards-${slugify(meta.topicFocus || meta.scopeLabel)}.csv`,
    "text/csv;charset=utf-8"
  );
}
