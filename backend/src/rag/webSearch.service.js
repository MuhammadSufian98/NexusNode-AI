const TAVILY_API_URL = "https://api.tavily.com/search";
const TAVILY_TIMEOUT_MS = 5000;
const MAX_SNIPPET_LENGTH = 600;

/**
 * Runtime check for Tavily API key configuration (avoids ESM import hoisting issues).
 */
export const isTavilyConfigured = () =>
  Boolean(process.env.TAVILY_API_KEY && process.env.TAVILY_API_KEY.trim());

const sanitizeWebText = (value = "") =>
  String(value || "")
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const isValidHttpUrl = (value = "") => {
  try {
    const parsed = new URL(String(value).trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

/**
 * Queries the Tavily Search API and returns sanitized, ranked web citations.
 *
 * @param {string} query - Search query string
 * @returns {Promise<Array<{index: number, title: string, url: string, snippet: string, score: number, sourceType: string}>>}
 */
export async function searchWebWithTavily(query) {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Web search fallback is not configured on the server.");
  }

  const trimmedQuery = sanitizeWebText(query);
  if (!trimmedQuery) {
    throw new Error("Search query is required for web search.");
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), TAVILY_TIMEOUT_MS);

  try {
    const response = await fetch(TAVILY_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query: trimmedQuery,
        search_depth: "basic",
        max_results: 5,
        include_answer: false,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = "";
      try {
        const errPayload = await response.json();
        detail = errPayload?.detail?.error || errPayload?.message || errPayload?.error || "";
      } catch {
        // Ignore non-JSON error body
      }
      const suffix = detail ? `: ${sanitizeWebText(detail)}` : "";
      throw new Error(`Web search failed with status ${response.status}${suffix}`);
    }

    const data = await response.json();
    const rawResults = Array.isArray(data?.results) ? data.results : [];

    return rawResults
      .filter((item) => item && isValidHttpUrl(item.url))
      .slice(0, 5)
      .map((item, idx) => {
        const cleanTitle = sanitizeWebText(item.title) || "Untitled Source";
        const cleanContent = sanitizeWebText(item.content).slice(0, MAX_SNIPPET_LENGTH);
        const numericScore =
          typeof item.score === "number" && Number.isFinite(item.score)
            ? Number(item.score.toFixed(4))
            : 0;

        return {
          index: idx + 1,
          title: cleanTitle,
          url: String(item.url).trim(),
          snippet: cleanContent,
          score: numericScore,
          sourceType: "web",
        };
      });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Web search timed out. Please try again.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export default searchWebWithTavily;
