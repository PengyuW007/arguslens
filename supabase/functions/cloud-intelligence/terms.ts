// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

// Prefer a complete product or technical phrase over its individual words.
const phrases = [
  "ChatGPT for Financial Services", "ChatGPT for Healthcare", "ChatGPT for Marketing",
  "ChatGPT for Sales", "ChatGPT Plus", "ChatGPT Pro", "ChatGPT Enterprise", "ChatGPT Business",
  "ChatGPT Go", "ChatGPT Edu", "OpenAI", "ChatGPT", "Codex", "Sora", "Daybreak Red",
  "Daybreak", "Skydive", "Astra", "Sol", "Gemini Helium", "Gemini Live", "Gemini",
  "Origin", "Flow", "Auto mode", "Side Chats", "Team Marketplaces", "Team MCPs", "Cursor for iOS",
  "Cursor for iPad", "Cursor in Slack", "Cursor iOS", "Environments API", "Cursor Automations",
  "Google Workspace", "Google DeepMind", "Google Flow", "Flow Tools", "Google", "Chrome",
  "Nano Banana", "NotebookLM", "Android", "Claude", "Anthropic", "DeepSeek", "Grok",
  "Cursor Projects", "Cursor Start", "Cursor Router", "Cursor Harness",
  "Cursor Mobile App", "Cursor", "Cloud Agent Canvases", "Agent SDK", "Live Apps",
  "Origin Code Hosting", "Origin App Marketplace", "Security Review", "Rollouts",
  "Microsoft Teams", "Vercel", "Slack", "GitHub", "Linear", "Windows", "Mac", "Linux",
  "iOS", "macOS", "iPad", "iPhone", "MIT FutureTech", "Apple", "Docker", "Kubernetes",
  "cyber-critical models", "cybersecurity", "vulnerability research", "binary reverse engineering",
  "computer-use agents", "cloud agents", "subagents", "subagent", "fine-tuning", "embeddings",
  "context window", "prompt caching", "function calling", "tool calling", "reasoning tokens",
  "financial reasoning", "financial search", "parallel subagents", "high-volume workloads",
  "AI agents", "AI agent", "prompt engineering", "system prompt", "rate limits", "rate limit",
  "tool use", "open weights", "open-weight", "vector search", "inference", "multimodal",
  "computer use", "computer-use", "agentic", "agents", "agent", "plugins", "plugin",
  "OpenRouter", "Perplexity", "Hugging Face", "Claude Code", "Claude Cowork", "Amazon Bedrock",
  "Vertex AI", "Azure", "Mistral", "LangChain", "Python", "JavaScript", "TypeScript", "Rust",
  "chain of thought", "reinforcement learning", "retrieval-augmented generation", "tokens", "token",
].sort((a, b) => b.length - a.length);

const known = new RegExp(String.raw`\b(?:${phrases.join("|")})\b`, "giu");
const identifiers = [
  /\bGPT(?:[-\u2011\u2013 ]?\d+(?:\.\d+)*[a-z]?)?(?:[-\u2011\u2013 ](?:Cyber|Astra|Codex|Pro|Turbo|Thinking|Instant|mini|nano))*(?:[-\u2011\u2013]\d+(?:\.\d+)*)?\b/g,
  /\b(?:Gemini|Claude|Llama|DeepSeek|Qwen|Nano Banana)(?:[-\u2011\u2013 ](?:\d+(?:\.\d+)*[a-z]?|Flash|Lite|Pro|Ultra|Sonnet|Opus|Haiku|[RV]\d+))+\b/g,
  /\b(?:o[1-9](?:-mini)?|v?\d+(?:\.\d+)+|[A-Z]{2,}(?:s|[-\u2011\u2013]?\d+(?:\.\d+)*)?)\b/g,
  /\b[A-Za-z]+[A-Z][a-z]+[A-Za-z\d]*\b/g,
  /(?<=\bIntroducing |\bMeet )(?!(?:The|New|Our)\b)[A-Z][a-z]+(?: [A-Z][a-z]+){0,2}\b/g,
];

// The reservation is for the original UTF-8 length. Never inflate it with placeholders.
export function protectTerms(text: string) {
  const prefix = ["X", "Z", "J"].find(letter => !new RegExp(letter + "\\d", "i").test(text));
  if (!prefix) throw Error("Ambiguous translation marker");
  const marker = new RegExp(prefix + "\\d+", "g");
  const matches = [known, ...identifiers].flatMap(pattern => [...text.matchAll(pattern)])
    .sort((a, b) => a.index - b.index || b[0].length - a[0].length);
  let end = 0, masked = "";
  const terms = new Map<string, string>();
  for (const match of matches) {
    if (match.index < end) continue;
    const key = prefix + terms.size;
    terms.set(key, match[0]);
    masked += text.slice(end, match.index) + key;
    end = match.index + match[0].length;
  }
  masked += text.slice(end);
  if (masked.length > text.length) throw Error("Translation budget exceeded");
  return {
    masked,
    needsTranslation: /[a-z]/i.test(masked.replace(marker, "")),
    restore(value: string) {
      const remaining = new Map(terms);
      const restored = value.replace(marker, (key, index) => {
        const original = remaining.get(key);
        if (!original) throw Error("Unexpected translation marker");
        remaining.delete(key);
        const gap = (char = "") => /[\p{Script=Han}A-Za-z]/u.test(char) ? " " : "";
        return gap(value[index - 1]) + original + gap(value[index + key.length]);
      });
      if (remaining.size) throw Error("Missing translation marker");
      return restored;
    },
  };
}
