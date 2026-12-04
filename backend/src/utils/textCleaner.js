const LIGATURE_MAP = {
  "\uFB00": "ff",
  "\uFB01": "fi",
  "\uFB02": "fl",
  "\uFB03": "ffi",
  "\uFB04": "ffl",
  "\uFB05": "st",
  "\uFB06": "st",
};

/**
 * Repairs truncated 16-bit Mathematical Alphanumeric Symbols (U+D400-U+D7AF)
 * that some PDF extractors emit instead of U+1D400-U+1D7FF (e.g., 푡 -> t, 푥 -> x),
 * while preserving genuine Korean Hangul runs.
 */
function repairTruncatedMathGlyphs(str) {
  const hasCoreHangul = /[\uAC00-\uD3FF]/.test(str);
  if (hasCoreHangul) return str;

  return str.replace(/[\uD400-\uD7AF]/g, (ch) => {
    const cp = ch.codePointAt(0);
    const restored = String.fromCodePoint(0x10000 + cp).normalize("NFKC");
    return /^[A-Za-z0-9]$/.test(restored) ? restored : ch;
  });
}

/**
 * Collapses isolated single-letter kerning splits inside common technical/English words
 * (e.g. "defini t ion" -> "definition", "par a meter" -> "parameter", "smo o th" -> "smooth")
 * without merging valid standalone words like "let t be" or "in a box".
 */
function repairKerningSplits(str) {
  return str
    .replace(/\b([Pp]ar)\s+a\s+(meters?)\b/g, "$1a$2")
    .replace(/\b([Ss]mo)\s+o\s+(th\w*)\b/g, "$1o$2")
    .replace(
      /\b([A-Za-z]{2,})\s+([bcdefghjklmnopqrstuvwxyz])\s+(ions?|tion|tions|sions?|rols?|nomials?|ments?|ings?|ives?|ables?|ibles?|ities|ness|ators?|atives?|ficients?|meters?|tinu\w*|th\w*)\b/g,
      "$1$2$3",
    )
    .replace(
      /\b([A-Za-z]{3,})\s+([aoi])\s+(tions?|meters?|nomials?|th\w*|tives?|bles?|ments?|lities|ties)\b/g,
      "$1$2$3",
    );
}

/**
 * Normalizes text while preserving Unicode letters, numbers, punctuation,
 * currency, and mathematical symbols across all languages and technical formats.
 *
 * @param {string} str - Raw text extracted from document/PDF
 * @returns {string} Normalized and cleaned text
 */
export function cleanExtractedText(str = "") {
  if (!str) return "";
  const repaired = repairTruncatedMathGlyphs(String(str))
    // Expand Unicode typographic ligatures (U+FB00-U+FB06)
    .replace(/[\uFB00-\uFB06]/g, (ch) => LIGATURE_MAP[ch] || ch)
    // Insert spaces where Unicode Mathematical Alphanumeric Symbols (U+1D400-U+1D7FF)
    // collide with adjacent standard words during PDF extraction (e.g. parameter𝑡instead -> parameter t instead)
    .replace(/([A-Za-z])([\u{1D400}-\u{1D7FF}]+)/gu, "$1 $2")
    .replace(/([\u{1D400}-\u{1D7FF}]+)([A-Za-z])/gu, "$1 $2")
    // Normalize characters and math symbols using NFKC (Compatibility Decomposition, followed by Canonical Composition)
    .normalize("NFKC")
    // Keep letters, numbers, punctuation, symbols (math, currency), and standard whitespace
    .replace(/[^\p{L}\p{N}\p{P}\p{S}\s]/gu, " ")
    // Normalize various newline forms and carriage returns
    .replace(/[\r\f\v]/g, "\n")
    // Compress multiple spaces while preserving single spaces and newlines
    .replace(/[^\S\r\n]{2,}/g, " ")
    .trim();

  return repairKerningSplits(repaired);
}
