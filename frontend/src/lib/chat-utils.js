export function makeId(length = 8) {
  if (window.crypto?.randomUUID) {
    return window.crypto.randomUUID().replace(/-/g, "").slice(0, length);
  }
  return Math.random().toString(16).slice(2, 2 + length);
}

export function getStoredTheme() {
  return window.localStorage.getItem("mts-web-theme") || "light";
}

export function persistTheme(theme) {
  window.localStorage.setItem("mts-web-theme", theme);
}

export function applyTheme(theme) {
  const normalized = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = normalized;
  document.documentElement.style.colorScheme = normalized;
  document.body.dataset.theme = normalized;
}

export function friendlyModelLabel(modelId, models) {
  return models.find((item) => item.id === modelId)?.label || modelId || "Автоматически";
}

export function isChatEmpty(chat) {
  const preview = String(chat?.preview || "").trim();
  const messageCount = Number(chat?.message_count || 0);
  const previewLooksEmpty = !preview || /без сообщений|пока без сообщений/i.test(preview);
  if (messageCount > 0) {
    return false;
  }
  return previewLooksEmpty;
}

export function groupChatsByDate(chats) {
  const pinned = [];
  const today = [];
  const yesterday = [];
  const recent = [];

  chats.forEach((chat) => {
    if (chat?.metadata?.pinned) {
      pinned.push(chat);
      return;
    }

    const updatedAt = new Date(chat.updated_at || chat.created_at || Date.now());
    const daysDiff = Math.floor((Date.now() - updatedAt.getTime()) / 86400000);
    if (daysDiff <= 0) {
      today.push(chat);
      return;
    }
    if (daysDiff === 1) {
      yesterday.push(chat);
      return;
    }
    recent.push(chat);
  });

  return [
    { label: "Закреплённые", items: pinned },
    { label: "Сегодня", items: today },
    { label: "Вчера", items: yesterday },
    { label: "Недавние", items: recent },
  ].filter((group) => group.items.length);
}

function normalizeSearchText(value = "") {
  return String(value || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function findMatchSnippet(text = "", query = "", radius = 68) {
  const source = String(text || "").replace(/\s+/g, " ").trim();
  const normalizedSource = source.toLowerCase();
  const normalizedQuery = normalizeSearchText(query);
  if (!source || !normalizedQuery) {
    return "";
  }
  const index = normalizedSource.indexOf(normalizedQuery);
  if (index === -1) {
    return "";
  }
  const start = Math.max(0, index - radius);
  const end = Math.min(source.length, index + normalizedQuery.length + radius);
  const prefix = start > 0 ? "…" : "";
  const suffix = end < source.length ? "…" : "";
  return `${prefix}${source.slice(start, end)}${suffix}`;
}

export function filterGroupedChats(groups, query = "") {
  const normalized = normalizeSearchText(query);
  return groups
    .map((group) => ({
      ...group,
      items: group.items
        .map((chat) => {
          if (!normalized) {
            return { ...chat, _matchPreview: "" };
          }
          const haystack = normalizeSearchText(
            `${chat.title || ""} ${chat.preview || ""} ${chat.search_preview || ""} ${chat.search_text || ""}`
          );
          if (!haystack.includes(normalized)) {
            return null;
          }
          const snippet =
            findMatchSnippet(chat.search_text || "", normalized) ||
            findMatchSnippet(chat.search_preview || "", normalized) ||
            findMatchSnippet(chat.preview || "", normalized) ||
            findMatchSnippet(chat.title || "", normalized);
          return { ...chat, _matchPreview: snippet };
        })
        .filter(Boolean),
    }))
    .filter((group) => group.items.length);
}

export function extractUrls(text) {
  return (text || "").match(/https?:\/\/[^\s]+/gi) || [];
}

export function friendlySourceLabel(source) {
  try {
    const url = new URL(source);
    return url.hostname.replace(/^www\./, "");
  } catch {
    return source;
  }
}

export function formatDuration(durationMs) {
  const totalSeconds = Math.max(1, Math.round(durationMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")} голосовой запрос`;
}

export function formatCompactDuration(durationMs) {
  const totalSeconds = Math.max(1, Math.round(Number(durationMs || 0) / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function normalizeVoicePlaybackText(text = "") {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/[*_#>-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function estimateSpeechDuration(text = "") {
  const normalized = normalizeVoicePlaybackText(text);
  if (!normalized) {
    return 0;
  }
  const words = normalized.split(/\s+/).filter(Boolean).length;
  const characters = normalized.length;
  return Math.max(1800, words * 360 + characters * 18);
}

export function isHiddenVoiceChatMessage(message) {
  const metadata = message?.metadata || {};
  return Boolean(metadata.voice_hidden) || metadata.message_kind === "voice_chat_hidden" || message?.message_kind === "voice_chat_hidden";
}

function getVoiceSessionId(message, fallback = "") {
  const metadata = message?.metadata || {};
  return String(metadata.voice_session_id || fallback || "");
}

function buildVoiceSessionSummary(messages = [], fallbackIndex = 0) {
  if (!messages.length) {
    return null;
  }

  const firstMessage = messages[0];
  const lastMessage = messages[messages.length - 1];
  const userMessage = messages.find((message) => message.role === "user") || firstMessage;
  const assistantMessage = [...messages].reverse().find((message) => message.role === "assistant") || null;
  const sessionId = getVoiceSessionId(userMessage, getVoiceSessionId(lastMessage, `voice-session-${fallbackIndex}`));
  const recordingMs = Number(
    userMessage?.metadata?.voice_recording_duration_ms ||
    firstMessage?.metadata?.voice_recording_duration_ms ||
    0
  );
  const playbackMs = Number(
    assistantMessage?.metadata?.voice_playback_estimate_ms ||
    estimateSpeechDuration(assistantMessage?.content || "")
  );
  const totalDurationMs = Math.max(1000, recordingMs + playbackMs);

  return {
    message_id: `voice-session:${sessionId || fallbackIndex}`,
    role: "voice_session",
    content: "",
    created_at: lastMessage?.created_at || firstMessage?.created_at,
    message_kind: "voice_session_summary",
    metadata: {
      message_kind: "voice_session_summary",
      voice_session_id: sessionId,
      voice_recording_duration_ms: recordingMs,
      voice_playback_estimate_ms: playbackMs,
      voice_total_duration_ms: totalDurationMs,
      voice_turn_count: messages.filter((message) => message.role === "user").length || 1,
      hidden_message_ids: messages.map((message) => message.message_id).filter(Boolean),
    },
  };
}

export function collapseHiddenVoiceChatMessages(messages = []) {
  const result = [];
  let voiceBucket = [];
  let activeSessionId = "";
  let voiceFallbackIndex = 0;

  function flushVoiceBucket() {
    if (!voiceBucket.length) {
      return;
    }
    const summary = buildVoiceSessionSummary(voiceBucket, voiceFallbackIndex);
    if (summary) {
      result.push(summary);
    }
    voiceFallbackIndex += 1;
    voiceBucket = [];
    activeSessionId = "";
  }

  (messages || []).forEach((message) => {
    if (!isHiddenVoiceChatMessage(message)) {
      flushVoiceBucket();
      result.push(message);
      return;
    }

    const sessionId = getVoiceSessionId(message, `voice-fallback-${voiceFallbackIndex}`);
    if (voiceBucket.length && activeSessionId !== sessionId) {
      flushVoiceBucket();
    }

    activeSessionId = sessionId;
    voiceBucket.push(message);
  });

  flushVoiceBucket();
  return result;
}

export function inferTypingText(message, attachments, options = {}) {
  if (options.image) {
    return "Генерирую изображение";
  }
  if (options.document) {
    return "Готовлю документ и оформляю структуру";
  }
  if (options.coding) {
    return "Пишу и проверяю решение";
  }
  if (attachments.some((item) => item.type === "file")) {
    return "Обрабатываю файл и подбираю релевантный контекст";
  }
  if (attachments.some((item) => item.type === "voice_note")) {
    return "Продолжаю диалог по голосовому запросу";
  }
  if (/https?:\/\//i.test(message)) {
    return "Проверяю содержимое страницы";
  }
  if (/(погода|новости|найди|кто такой|расскажи про|поиск|research|search)/i.test(message)) {
    return "Ищу свежие источники и собираю ответ";
  }
  return "Думаю";
}

function looksLikeBase64Image(value = "") {
  const compact = String(value || "").replace(/\s+/g, "");
  return compact.length > 128 && /^[A-Za-z0-9+/=]+$/.test(compact);
}

function coerceImagePayloadToDisplayValue(value = "") {
  const normalized = String(value || "").trim();
  if (!normalized) {
    return "";
  }
  if (normalized.startsWith("data:image/")) {
    return normalized;
  }
  if (/^https?:\/\//i.test(normalized)) {
    return normalized;
  }
  if (looksLikeBase64Image(normalized)) {
    return `data:image/png;base64,${normalized.replace(/\s+/g, "")}`;
  }
  return "";
}

function extractImagePayloadValue(payload, depth = 0) {
  if (depth > 4 || payload == null) {
    return "";
  }
  if (typeof payload === "string") {
    const directValue = coerceImagePayloadToDisplayValue(payload);
    if (directValue) {
      return directValue;
    }
    const trimmed = payload.trim();
    if (!trimmed || !["{", "["].includes(trimmed[0])) {
      return "";
    }
    try {
      return extractImagePayloadValue(JSON.parse(trimmed), depth + 1);
    } catch {
      return "";
    }
  }
  if (Array.isArray(payload)) {
    for (const item of payload) {
      const candidate = extractImagePayloadValue(item, depth + 1);
      if (candidate) {
        return candidate;
      }
    }
    return "";
  }
  if (typeof payload === "object") {
    const priorityKeys = [
      "url",
      "image_url",
      "src",
      "href",
      "b64_json",
      "base64",
      "image_base64",
      "image",
      "images",
      "output",
      "outputs",
      "result",
      "results",
      "data",
      "artifacts",
      "content",
    ];
    for (const key of priorityKeys) {
      if (!(key in payload)) {
        continue;
      }
      const candidate = extractImagePayloadValue(payload[key], depth + 1);
      if (candidate) {
        return candidate;
      }
    }
    for (const value of Object.values(payload)) {
      const candidate = extractImagePayloadValue(value, depth + 1);
      if (candidate) {
        return candidate;
      }
    }
  }
  return "";
}

export function resolveGeneratedImageSource(message, content) {
  if (message?.task_type !== "image_generation") {
    return "";
  }
  return extractImagePayloadValue(content);
}

export function isImageResult(message) {
  return Boolean(resolveGeneratedImageSource(message, message.content || ""));
}

export function getModelVisualKind(model) {
  const source = `${model?.id || ""} ${model?.label || ""} ${model?.kind || ""}`.toLowerCase();
  if (!source || source.includes("auto")) return "auto";
  if (/(image|изображ|картин|vision|генерац)/.test(source)) return "image";
  if (/(doc|word|pdf|документ|отчет|отчёт|тз|договор)/.test(source)) return "document";
  if (/(code|код|coder|programming|dev)/.test(source)) return "code";
  if (/(search|reason|research|web|поиск|аналит)/.test(source)) return "search";
  if (/(audio|voice|asr|whisper|голос|звук)/.test(source)) return "audio";
  return "chat";
}

export function isImageMode(mode, selectedModel, models) {
  if (mode !== "manual") return false;
  const model = (models?.manual_models || []).find((item) => item.id === selectedModel);
  return getModelVisualKind(model) === "image";
}

export function isDocumentMode(mode, selectedModel, models) {
  if (mode !== "manual") return false;
  const model = (models?.manual_models || []).find((item) => item.id === selectedModel);
  return getModelVisualKind(model) === "document";
}

export function isCodingMode(mode, selectedModel, models) {
  if (mode !== "manual") return false;
  const model = (models?.manual_models || []).find((item) => item.id === selectedModel);
  return getModelVisualKind(model) === "code";
}

export function toolLabel(tool) {
  const labels = {
    retrieve_doc_context: "Анализ документа",
    parse_url: "Ссылка",
    web_search: "Web search",
  };
  return labels[tool.name] || tool.name || "Инструмент";
}

export function toolPreview(tool) {
  if (tool.name === "retrieve_doc_context") {
    const count = tool.metadata?.file_ids?.length || 1;
    return `Использован документ${count > 1 ? "ы" : ""} для ответа`;
  }
  if (tool.name === "parse_url") {
    return tool.metadata?.title || tool.metadata?.url || "Проверено содержимое страницы";
  }
  if (tool.name === "web_search") {
    const count = tool.metadata?.sources?.length || 0;
    return count ? `Найдено источников: ${count}` : "Использован поиск по интернету";
  }
  return (tool.content || "").slice(0, 90) || "Инструмент использован";
}

export function chatStorageKey(userId) {
  return `mts-web-chat-id:${userId || "anonymous"}`;
}

export function rememberChatId(userId, chatId) {
  if (!userId || !chatId) {
    return;
  }
  window.localStorage.setItem(chatStorageKey(userId), chatId);
}

export function getRememberedChatId(userId) {
  if (!userId) {
    return "";
  }
  return window.localStorage.getItem(chatStorageKey(userId)) || "";
}

export function clearRememberedChatId(userId) {
  if (!userId) {
    return;
  }
  window.localStorage.removeItem(chatStorageKey(userId));
}

export function canonicalizeLanguage(language = "") {
  const value = String(language || "").trim().toLowerCase();
  const aliasMap = {
    js: "javascript",
    ts: "typescript",
    py: "python",
    rb: "ruby",
    sh: "bash",
    shell: "bash",
    yml: "yaml",
    md: "markdown",
    html: "html",
    css: "css",
    csharp: "c#",
  };
  return aliasMap[value] || value || "text";
}

export function formatLanguageLabel(language = "") {
  const normalized = canonicalizeLanguage(language);
  const labels = {
    javascript: "JavaScript",
    typescript: "TypeScript",
    python: "Python",
    bash: "Bash",
    json: "JSON",
    yaml: "YAML",
    markdown: "Markdown",
    html: "HTML",
    css: "CSS",
    sql: "SQL",
    text: "Текст",
    plaintext: "Текст",
    "c#": "C#",
  };
  return labels[normalized] || normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function lineCount(value = "") {
  return String(value || "").split("\n").length;
}

export function isLongCodeBlock(code = "", threshold = 22) {
  return lineCount(code) > threshold || String(code || "").length > 1400;
}

export function isLongRichText(content = "") {
  const text = String(content || "").trim();
  return lineCount(text) > 26 || text.length > 2200;
}

export function buildRevealChunks(content = "") {
  const text = String(content || "").replace(/\r\n/g, "\n");
  if (!text) {
    return [];
  }

  const lines = text.split("\n");
  const chunks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (/^```/.test(line)) {
      const codeLines = [line];
      index += 1;
      while (index < lines.length) {
        codeLines.push(lines[index]);
        if (/^```/.test(lines[index])) {
          index += 1;
          break;
        }
        index += 1;
      }
      chunks.push(codeLines.join("\n") + (index < lines.length ? "\n" : ""));
      continue;
    }

    if (!line.trim()) {
      chunks.push("\n");
      index += 1;
      continue;
    }

    const words = line.match(/\S+\s*/g) || [line];
    words.forEach((word) => chunks.push(word));
    if (index < lines.length - 1) {
      chunks.push("\n");
    }
    index += 1;
  }

  return chunks;
}

export async function copyText(text) {
  const value = String(text || "");
  if (!value) {
    return false;
  }
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(value);
    return true;
  }
  const textarea = document.createElement("textarea");
  textarea.value = value;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  const result = document.execCommand("copy");
  document.body.removeChild(textarea);
  return result;
}

export function escapeMarkdown(text = "") {
  return String(text || "").replace(/[\\`*_{}\[\]()#+\-.!|>]/g, "\\$&");
}

export function exportChatMarkdown(chat, messages) {
  const lines = [];
  lines.push(`# ${chat?.title || "Новый чат"}`);
  lines.push("");
  collapseHiddenVoiceChatMessages(messages).forEach((message) => {
    if (message.message_kind === "voice_session_summary" || message?.metadata?.message_kind === "voice_session_summary") {
      lines.push("## Голосовой чат");
      lines.push("");
      lines.push(`Скрытый голосовой диалог без текстовой расшифровки. Длительность: ${formatCompactDuration(message?.metadata?.voice_total_duration_ms || 0)}.`);
      lines.push("");
      return;
    }
    const roleLabel =
      message.role === "assistant" ? "Ассистент" : message.role === "user" ? "Пользователь" : "Система";
    lines.push(`## ${roleLabel}`);
    lines.push("");
    if (message.content) {
      lines.push(message.content);
      lines.push("");
    }
    if (message.attachments?.length) {
      lines.push("Вложения:");
      message.attachments.forEach((attachment) => {
        lines.push(`- ${attachment.metadata?.file_name || attachment.metadata?.transcript || attachment.type || "Вложение"}`);
      });
      lines.push("");
    }
  });
  return lines.join("\n").trim() + "\n";
}

export function downloadTextFile(filename, content) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function slugifyFilename(value = "chat") {
  return (
    String(value || "chat")
      .toLowerCase()
      .replace(/[^a-zа-я0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "") || "chat"
  );
}

export function buildChatShareText(chat, messages) {
  const markdown = exportChatMarkdown(chat, messages);
  return `${chat?.title || "Новый чат"}\n\n${markdown}`;
}

export function apiFetch(url, options = {}) {
  return fetch(url, {
    credentials: "same-origin",
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    },
    ...options,
  }).then(async (response) => {
    const contentType = response.headers.get("content-type") || "";
    const payload = contentType.includes("application/json") ? await response.json() : null;
    if (!response.ok) {
      const error = new Error(payload?.error || "Запрос завершился ошибкой");
      error.status = response.status;
      error.payload = payload;
      throw error;
    }
    return payload;
  });
}
