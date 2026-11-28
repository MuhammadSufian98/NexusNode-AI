/**
 * Normalizes text while preserving Unicode letters, numbers, punctuation,
 * currency, and mathematical symbols across all languages and technical formats.
 *
 * @param {string} str - Raw text extracted from document/PDF
 * @returns {string} Normalized and cleaned text
 */
export function cleanExtractedText(str = "") {
  if (!str) return "";
  return str
    // Normalize characters using NFKC (Compatibility Decomposition, followed by Canonical Composition)
    .normalize("NFKC")
    // Keep letters, numbers, punctuation, symbols (math, currency), and standard whitespace
    .replace(/[^\p{L}\p{N}\p{P}\p{S}\s]/gu, " ")
    // Normalize various newline forms and carriage returns
    .replace(/[\r\f\v]/g, "\n")
    // Compress multiple spaces while preserving single spaces and newlines
    .replace(/[^\S\r\n]{2,}/g, " ")
    .trim();
}
