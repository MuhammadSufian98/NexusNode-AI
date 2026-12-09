export const BYOK_PROVIDERS = [
  {
    id: "groq",
    name: "Groq",
    short: "GQ",
    placeholder: "gsk_...",
    consoleUrl: "https://console.groq.com/keys",
    consoleLabel: "Open Groq Console",
    models: [
      { id: "openai/gpt-oss-20b", label: "openai/gpt-oss-20b" },
      { id: "openai/gpt-oss-120b", label: "openai/gpt-oss-120b" },
      { id: "llama-3.3-70b-versatile", label: "llama-3.3-70b-versatile" },
    ],
    steps: [
      "Sign in to the GroqCloud Console and open API Keys in the left sidebar.",
      "Click 'Create API Key', give it a name like 'NexusNode', and submit.",
      "Copy the generated 'gsk_...' secret key immediately and paste it into Settings.",
    ],
  },
  {
    id: "openai",
    name: "OpenAI",
    short: "OA",
    placeholder: "sk-proj-...",
    consoleUrl: "https://platform.openai.com/api-keys",
    consoleLabel: "Open OpenAI Console",
    models: [
      { id: "gpt-4o-mini", label: "gpt-4o-mini" },
      { id: "gpt-4o", label: "gpt-4o" },
    ],
    steps: [
      "Log in to the OpenAI Platform dashboard and select API Keys.",
      "Click '+ Create new secret key', choose your project, and confirm.",
      "Copy the 'sk-proj-...' key once shown and paste it into NexusNode Settings.",
    ],
  },
  {
    id: "gemini",
    name: "Google Gemini",
    short: "GM",
    placeholder: "AIzaSy...",
    consoleUrl: "https://aistudio.google.com/apikey",
    consoleLabel: "Open Google AI Studio",
    models: [
      { id: "gemini-2.5-flash", label: "gemini-2.5-flash" },
      { id: "gemini-2.5-pro", label: "gemini-2.5-pro" },
    ],
    steps: [
      "Open Google AI Studio with your Google account and go to Get API key.",
      "Click 'Create API key' and link it to a new or existing Google Cloud project.",
      "Copy the 'AIzaSy...' key and paste it into the Gemini key field in Settings.",
    ],
  },
  {
    id: "claude",
    name: "Anthropic Claude",
    short: "CL",
    placeholder: "sk-ant-...",
    consoleUrl: "https://console.anthropic.com/settings/keys",
    consoleLabel: "Open Anthropic Console",
    models: [
      { id: "claude-3-5-haiku-latest", label: "claude-3-5-haiku-latest" },
      { id: "claude-3-7-sonnet-latest", label: "claude-3-7-sonnet-latest" },
    ],
    steps: [
      "Sign in to the Anthropic Console and navigate to Settings -> API Keys.",
      "Click 'Create Key', assign a workspace and descriptive label, and generate.",
      "Copy the 'sk-ant-...' secret key and paste it into NexusNode Settings.",
    ],
  },
];

export const BYOK_PROVIDER_MAP = Object.fromEntries(
  BYOK_PROVIDERS.map((p) => [p.id, p])
);

export function getProviderMeta(providerId) {
  return BYOK_PROVIDER_MAP[providerId] || BYOK_PROVIDERS[0];
}

export function getDefaultModelForProvider(providerId) {
  const meta = getProviderMeta(providerId);
  return meta.models[0]?.id || "";
}

/**
 * Formats remaining milliseconds until quotaResetAt as HH:MM:SS
 */
export function formatCountdownToReset(resetAt) {
  const now = Date.now();
  let targetMs = resetAt ? new Date(resetAt).getTime() : NaN;
  if (!Number.isFinite(targetMs) || targetMs <= now) {
    // Fallback to next UTC midnight
    const d = new Date(now);
    d.setUTCHours(24, 0, 0, 0);
    targetMs = d.getTime();
  }
  const diffSec = Math.max(0, Math.floor((targetMs - now) / 1000));
  const hrs = String(Math.floor(diffSec / 3600)).padStart(2, "0");
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, "0");
  const secs = String(diffSec % 60).padStart(2, "0");
  return `${hrs}:${mins}:${secs}`;
}
