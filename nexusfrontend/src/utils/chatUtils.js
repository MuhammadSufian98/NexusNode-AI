/**
 * Chat formatting, table-safe clipboard copy, speech sanitization,
 * and branded PDF / JSON / CSV export utilities.
 */

/**
 * Normalizes Unicode mathematical alphanumeric glyphs (e.g. 푡 -> t, 푥 -> x)
 * and repairs legacy intraword single-letter kerning artifacts (e.g. "par a meter" -> "parameter").
 *
 * @param {string} text
 * @returns {string}
 */
export function normalizeMathGlyphs(text) {
  if (!text || typeof text !== "string") return "";
  let normalized = text.normalize("NFKC");
  // Repair legacy single-letter kerning splits (e.g. "par a meter", "di a meter", "cur v e")
  normalized = normalized.replace(/\b(par|di)\s+a\s+meter(s?)\b/gi, "$1ameter$2");
  normalized = normalized.replace(/\bpe\s+r\s+imeter(s?)\b/gi, "perimeter$1");
  return normalized;
}

/**
 * Converts markdown tables in text to tab-separated (\t) rows for Excel / Sheets.
 *
 * @param {string} markdown
 * @returns {string}
 */
export function markdownTablesToTsv(markdown) {
  if (!markdown || typeof markdown !== "string") return "";
  const lines = markdown.split(/\r?\n/);
  const out = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    const isTableRow = line.startsWith("|") && line.endsWith("|") && line.includes("|");
    if (!isTableRow) {
      out.push(lines[i]);
      continue;
    }

    // Skip markdown table separator rows like | --- | :---: |
    const isSeparator = /^\|[\s:-]+(\|[\s:-]+)+\|$/.test(line);
    if (isSeparator) continue;

    const cells = line
      .slice(1, -1)
      .split("|")
      .map((cell) => cell.trim());
    out.push(cells.join("\t"));
  }

  return out.join("\n");
}

/**
 * Clones a rendered message DOM node and applies inline table border styles
 * so pasting into Excel, Google Sheets, or Word preserves table structure.
 *
 * @param {HTMLElement | null} domNode
 * @returns {string}
 */
function buildStyledHtmlFromDom(domNode) {
  if (!domNode) return "";
  const clone = domNode.cloneNode(true);

  const tables = clone.querySelectorAll("table");
  tables.forEach((table) => {
    table.setAttribute(
      "style",
      "border-collapse: collapse; width: 100%; font-family: sans-serif; font-size: 13px; margin: 8px 0;"
    );
  });

  const cells = clone.querySelectorAll("th, td");
  cells.forEach((cell) => {
    const isHeader = cell.tagName === "TH";
    cell.setAttribute(
      "style",
      `border: 1px solid #d4d4d8; padding: 6px 10px; text-align: left; ${
        isHeader ? "background-color: #f4f4f5; font-weight: 600;" : ""
      }`
    );
  });

  return `<div>${clone.innerHTML}</div>`;
}

/**
 * Copies a message with both rich inline-styled HTML (for tables/formatting)
 * and tab-separated plain text (for Excel/Sheets).
 *
 * @param {string} rawMarkdown
 * @param {HTMLElement | null} domNode
 */
export async function copyRichMessage(rawMarkdown, domNode) {
  const cleanText = normalizeMathGlyphs(rawMarkdown || "");
  const plain = markdownTablesToTsv(cleanText);
  const html = buildStyledHtmlFromDom(domNode);

  if (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof ClipboardItem !== "undefined" &&
    html
  ) {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          "text/html": new Blob([html], { type: "text/html" }),
          "text/plain": new Blob([plain], { type: "text/plain" }),
        }),
      ]);
      return;
    } catch {
      // Fall back to plain text copy
    }
  }

  await navigator.clipboard.writeText(plain);
}

/**
 * Strips citation tags and markdown syntax for clean Text-to-Speech playback.
 *
 * @param {string} text
 * @returns {string}
 */
export function stripMarkdownForSpeech(text) {
  if (!text || typeof text !== "string") return "";
  return normalizeMathGlyphs(text)
    .replace(/\[(\d+)\]\(#citation-\d+\)/g, "")
    .replace(/【\d+】|\[\d+\]/g, "")
    .replace(/```[\s\S]*?```/g, " Code block omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeSlug(name) {
  return String(name || "nexusnode-chat")
    .replace(/\.pdf$/i, "")
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "nexusnode-chat";
}

/**
 * Exports chat messages & citations as an indented JSON file.
 */
export function exportChatAsJson({ documentName, messages }) {
  const allCitations = [];
  (messages || []).forEach((m) => {
    if (Array.isArray(m.citations)) {
      allCitations.push(...m.citations);
    }
  });

  const payload = {
    exportedAt: new Date().toISOString(),
    document: documentName || "Document.pdf",
    messages: (messages || []).map((m) => ({
      id: m.id,
      role: m.role,
      content: normalizeMathGlyphs(m.content || ""),
      createdAt: m.createdAt || null,
      citations: m.citations || [],
    })),
    citations: allCitations,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  triggerDownload(blob, `${safeSlug(documentName)}-export.json`);
}

function escapeCsvCell(val) {
  const str = String(val ?? "").replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * Exports chat messages as a UTF-8 BOM CSV file for Microsoft Excel.
 */
export function exportChatAsCsv({ documentName, messages }) {
  const header = ["Role", "Timestamp", "Message", "Citations"].join(",");
  const rows = (messages || []).map((m) => {
    const role = m.role === "user" ? "User" : "NexusNode AI";
    const ts = m.createdAt ? new Date(m.createdAt).toISOString() : "";
    const text = normalizeMathGlyphs(m.content || "");
    const cits = Array.isArray(m.citations)
      ? m.citations
          .map((c) => `${c.documentName || c.fileName || "Doc"} (p.${c.pageNumber || 1})`)
          .join("; ")
      : "";
    return [role, ts, text, cits].map(escapeCsvCell).join(",");
  });

  const csvContent = "\uFEFF" + [header, ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, `${safeSlug(documentName)}-export.csv`);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function simpleMarkdownToPrintHtml(markdown) {
  const clean = normalizeMathGlyphs(markdown || "");
  const lines = clean.split(/\r?\n/);
  const blocks = [];
  let inTable = false;
  let tableRows = [];

  const flushTable = () => {
    if (!tableRows.length) return;
    let html = "<table>";
    tableRows.forEach((row, idx) => {
      if (idx === 1 && /^\|[\s:-]+(\|[\s:-]+)+\|$/.test(row.trim())) return;
      const tag = idx === 0 ? "th" : "td";
      const cells = row
        .trim()
        .slice(1, -1)
        .split("|")
        .map((c) => `<${tag}>${escapeHtml(c.trim())}</${tag}>`)
        .join("");
      html += `<tr>${cells}</tr>`;
    });
    html += "</table>";
    blocks.push(html);
    tableRows = [];
    inTable = false;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      inTable = true;
      tableRows.push(line);
      continue;
    }
    if (inTable) flushTable();

    if (!trimmed) {
      blocks.push("<br/>");
    } else if (trimmed.startsWith("### ")) {
      blocks.push(`<h3>${escapeHtml(trimmed.slice(4))}</h3>`);
    } else if (trimmed.startsWith("## ")) {
      blocks.push(`<h2>${escapeHtml(trimmed.slice(3))}</h2>`);
    } else if (trimmed.startsWith("# ")) {
      blocks.push(`<h1>${escapeHtml(trimmed.slice(2))}</h1>`);
    } else {
      const formatted = escapeHtml(line).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
      blocks.push(`<p>${formatted}</p>`);
    }
  }
  if (inTable) flushTable();

  return blocks.join("\n");
}

/**
 * Opens a branded NexusNode AI print-to-PDF window with Terracotta header,
 * Q&A blocks, bordered tables, and verified page citations.
 */
export function exportChatAsBrandedPdf({ documentName, messages }) {
  if (typeof window === "undefined") return;
  const exportDate = new Date().toLocaleString();
  const docTitle = escapeHtml(documentName || "Document.pdf");

  const bodyHtml = (messages || [])
    .map((m) => {
      const isUser = m.role === "user";
      const cits =
        !isUser && Array.isArray(m.citations) && m.citations.length > 0
          ? `<div class="citations"><strong>Verified Citations:</strong> ${m.citations
              .map(
                (c) =>
                  `<span class="cit-pill">${escapeHtml(
                    c.documentName || c.fileName || "Doc"
                  )} &bull; Page ${Number(c.pageNumber) || 1}</span>`
              )
              .join(" ")}</div>`
          : "";

      return `
        <div class="msg ${isUser ? "msg-user" : "msg-agent"}">
          <div class="msg-role">${isUser ? "You" : "NexusNode AI"}</div>
          <div class="msg-body">${simpleMarkdownToPrintHtml(m.content || "")}</div>
          ${cits}
        </div>
      `;
    })
    .join("\n");

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>NexusNode AI — ${docTitle}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #18181b; margin: 32px; line-height: 1.6; }
    .header { border-bottom: 3px solid #C96442; padding-bottom: 14px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; color: #18181b; }
    .brand span { color: #C96442; }
    .meta { font-size: 12px; color: #52525b; text-align: right; }
    .msg { margin-bottom: 18px; padding: 14px 16px; border-radius: 12px; border: 1px solid #e5e5e2; page-break-inside: avoid; }
    .msg-user { background: #fdf6f3; border-color: rgba(201, 100, 66, 0.25); }
    .msg-agent { background: #ffffff; }
    .msg-role { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #C96442; margin-bottom: 6px; }
    .msg-body p { margin: 0 0 6px; font-size: 13.5px; }
    table { border-collapse: collapse; width: 100%; margin: 10px 0; font-size: 12.5px; }
    th, td { border: 1px solid #d4d4d8; padding: 6px 10px; text-align: left; }
    th { background: #f4f4f5; font-weight: 600; }
    .citations { margin-top: 10px; padding-top: 8px; border-top: 1px dashed #e5e5e2; font-size: 11.5px; color: #52525b; }
    .cit-pill { display: inline-block; background: #f3f3f1; border: 1px solid #e5e5e2; border-radius: 999px; padding: 2px 8px; margin: 2px 4px 2px 0; font-size: 11px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">NexusNode <span>AI</span></div>
      <div style="font-size:13px; color:#52525b; margin-top:2px;">Document: <strong>${docTitle}</strong></div>
    </div>
    <div class="meta">Exported ${escapeHtml(exportDate)}</div>
  </div>
  ${bodyHtml}
</body>
</html>`;

  const printWin = window.open("", "_blank", "width=900,height=700");
  if (printWin) {
    printWin.document.open();
    printWin.document.write(html);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => {
      printWin.print();
    }, 250);
  }
}
