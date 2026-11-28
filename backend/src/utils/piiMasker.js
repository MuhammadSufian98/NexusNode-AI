/**
 * Utility to redact personally identifiable information (PII) and secret keys
 * before transmitting text to external third-party LLMs (Groq, OpenAI, Gemini).
 *
 * @param {string} text - Raw text containing potential PII/secrets
 * @returns {string} Sanitized text with sensitive data masked
 */
export function maskPII(text = "") {
  if (!text || typeof text !== "string") return "";

  return (
    text
      // 1. Cloud API Keys (Groq, OpenAI, Google Gemini)
      .replace(/\b(gsk_[a-zA-Z0-9_-]{16,})\b/g, "[REDACTED_KEY]")
      .replace(/\b(sk-[a-zA-Z0-9_-]{16,})\b/g, "[REDACTED_KEY]")
      .replace(/\b(AIza[0-9A-Za-z-_]{30,})\b/g, "[REDACTED_KEY]")

      // 2. Email Addresses
      .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]")

      // 3. National Identification & Social Security Numbers
      // e.g. CNIC: 42101-1234567-1, US SSN: 123-45-6789
      .replace(/\b\d{5}-\d{7}-\d\b/g, "[REDACTED_ID]")
      .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_ID]")

      // 4. Financial Identifiers & Credit Card Numbers (13-19 digits with optional delimiters)
      .replace(/\b(?:\d[ -]*?){13,19}\b/g, (match) => {
        const digitsOnly = match.replace(/\D/g, "");
        if (digitsOnly.length >= 13 && digitsOnly.length <= 19) {
          return "[REDACTED_FINANCIAL_ID]";
        }
        return match;
      })

      // 5. Phone Numbers (International, parenthesized, or delimited local numbers)
      .replace(/(?:\+\d{1,3}[-.\s]?)?\(?\d{3,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}\b/g, (match) => {
        const digitsOnly = match.replace(/\D/g, "");
        if (digitsOnly.length >= 7 && digitsOnly.length <= 15) {
          return "[REDACTED_PHONE]";
        }
        return match;
      })
  );
}
