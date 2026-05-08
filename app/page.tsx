"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import type { TextItem } from "pdfjs-dist/types/src/display/api";
import {
  AlertTriangle,
  ArrowDown,
  Check,
  ChevronDown,
  Clipboard,
  Columns3,
  Crosshair,
  FileText,
  Pencil,
  Menu,
  Paperclip,
  Pin,
  PinOff,
  Plus,
  Send,
  Settings2,
  ThumbsUp,
  Trash2,
  X,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

const MODEL_CATEGORIES = ["Premium", "Fast", "Coding", "Open-source"] as const;
const DEFAULT_COMPARE_MODEL_IDS = [
  "openai/gpt-4o",
  "anthropic/claude-sonnet-4.6",
  "google/gemini-2.5-flash",
];
const EXPENSIVE_MODEL_IDS = [
  "openai/gpt-5.5-pro",
  "x-ai/grok-4.20-multi-agent",
];

type ModelCategory = (typeof MODEL_CATEGORIES)[number];
type AvailableModel = {
  id: string;
  name: string;
  provider: string;
  category: ModelCategory;
  cost: "Cheap" | "Medium" | "Expensive";
  supportsImages: boolean;
  tags: string[];
};

const AVAILABLE_MODELS: AvailableModel[] = [
  {
    id: "openai/gpt-5.5",
    name: "GPT-5.5",
    provider: "OpenAI",
    category: "Premium",
    cost: "Expensive",
    supportsImages: true,
    tags: ["Premium", "Vision"],
  },
  {
    id: "openai/gpt-5.5-pro",
    name: "GPT-5.5 Pro",
    provider: "OpenAI",
    category: "Premium",
    cost: "Expensive",
    supportsImages: true,
    tags: ["Premium", "Vision"],
  },
  {
    id: "openai/gpt-4o",
    name: "GPT-4o",
    provider: "OpenAI",
    category: "Premium",
    cost: "Medium",
    supportsImages: true,
    tags: ["Vision"],
  },
  {
    id: "anthropic/claude-sonnet-4.6",
    name: "Claude Sonnet 4.6",
    provider: "Anthropic",
    category: "Premium",
    cost: "Medium",
    supportsImages: true,
    tags: ["Premium", "Coding", "Vision"],
  },
  {
    id: "google/gemini-2.5-flash",
    name: "Gemini 2.5 Flash",
    provider: "Google",
    category: "Premium",
    cost: "Cheap",
    supportsImages: true,
    tags: ["Fast", "Cheap", "Vision"],
  },
  {
    id: "x-ai/grok-4.20",
    name: "Grok 4.20",
    provider: "xAI",
    category: "Premium",
    cost: "Expensive",
    supportsImages: false,
    tags: ["Premium"],
  },
  {
    id: "x-ai/grok-4.20-multi-agent",
    name: "Grok 4.20 Multi-Agent",
    provider: "xAI",
    category: "Premium",
    cost: "Expensive",
    supportsImages: false,
    tags: ["Premium"],
  },
  {
    id: "openai/gpt-4o-mini",
    name: "GPT-4o Mini",
    provider: "OpenAI",
    category: "Fast",
    cost: "Cheap",
    supportsImages: true,
    tags: ["Fast", "Cheap", "Vision"],
  },
  {
    id: "deepseek/deepseek-chat",
    name: "DeepSeek Chat",
    provider: "DeepSeek",
    category: "Fast",
    cost: "Cheap",
    supportsImages: false,
    tags: ["Fast", "Cheap"],
  },
  {
    id: "mistralai/mistral-large",
    name: "Mistral Large",
    provider: "Mistral AI",
    category: "Fast",
    cost: "Medium",
    supportsImages: false,
    tags: ["Fast"],
  },
  {
    id: "deepseek/deepseek-coder",
    name: "DeepSeek Coder",
    provider: "DeepSeek",
    category: "Coding",
    cost: "Cheap",
    supportsImages: false,
    tags: ["Coding", "Cheap"],
  },
  {
    id: "x-ai/grok-code-fast-1",
    name: "Grok Code Fast 1",
    provider: "xAI",
    category: "Coding",
    cost: "Expensive",
    supportsImages: false,
    tags: ["Coding", "Fast"],
  },
  {
    id: "meta-llama/llama-3.3-70b-instruct",
    name: "Llama 3.3 70B",
    provider: "Meta",
    category: "Open-source",
    cost: "Cheap",
    supportsImages: false,
    tags: ["Open-source", "Cheap"],
  },
  {
    id: "qwen/qwen-2.5-72b-instruct",
    name: "Qwen 2.5 72B",
    provider: "Qwen",
    category: "Open-source",
    cost: "Cheap",
    supportsImages: false,
    tags: ["Open-source", "Cheap"],
  },
];

const CHATS_STORAGE_KEY = "model-compare-chats";
const FOLDERS_STORAGE_KEY = "model-compare-folders";
const FILES_STORAGE_KEY = "model-compare-files";
const ACTIVE_FOLDER_STORAGE_KEY = "model-compare-active-folder";
const PINS_STORAGE_KEY = "model-compare-pins";
const GENERATED_NOTES_STORAGE_KEY = "model-compare-generated-notes";
const THEME_STORAGE_KEY = "model-compare-theme";
const PIN_SIDEBAR_STORAGE_KEY = "model-compare-pin-sidebar-open";
const API_KEYS_STORAGE_KEY = "model-compare-api-keys";
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const TEXT_TYPES = ["text/plain", "text/markdown", "text/csv"];
const TEXT_EXTENSIONS = [".txt", ".md", ".csv"];
const DEV_OPENROUTER_FALLBACK = process.env.NODE_ENV === "development";
const PDF_MAX_PAGES = 12;
const PDF_MAX_CHARACTERS = 24000;
const MEMORY_MAX_TURNS = 10;
const MEMORY_MAX_ESTIMATED_TOKENS = 5500;
const MEMORY_ATTACHMENT_TEXT_CHARACTERS = 5000;
const MEMORY_ASSISTANT_OUTPUT_CHARACTERS = 3500;
const DEFAULT_FOLDER_NAME = "General";
const FILE_CONTEXT_MAX_CHARACTERS = 18000;
let pdfWorkerConfigured = false;

type Result = {
  model: string;
  output?: string;
  note?: StudyNote;
};

type StudyNote = {
  title: string;
  keyConcepts: string[];
  explanation: string[];
  formulas: string[];
  steps: string[];
  commonMistakes: string[];
  quickReview: string[];
  flashcards: Array<{
    question: string;
    answer: string;
  }>;
};

type Attachment = {
  id: string;
  kind: "image" | "text" | "pdf";
  name: string;
  type: string;
  size: number;
  dataUrl?: string;
  text?: string;
  warning?: string;
  pageCount?: number;
  includedPages?: number;
  source?: "upload" | "folder-context";
  fileId?: string;
};

type ChatResponse = {
  results?: Result[];
  error?: string;
};

type ChatMessage = {
  id: string;
  prompt: string;
  mode: "single" | "compare";
  results: Result[];
  attachments?: Attachment[];
  createdAt?: number;
  loading?: boolean;
  comparing?: boolean;
  error?: string;
  bestModel?: string;
};

type Chat = {
  id: string;
  folderId: string;
  title: string;
  renamed?: boolean;
  messages: ChatMessage[];
  createdAt?: number;
  updatedAt: number;
};

type WorkspaceFolder = {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
};

type LibraryFile = {
  id: string;
  folderId: string;
  name: string;
  type: string;
  kind: "image" | "text" | "pdf";
  size: number;
  extractedText?: string;
  dataUrl?: string;
  warning?: string;
  pageCount?: number;
  includedPages?: number;
  includedInContext: boolean;
  createdAt: number;
};

type ThemeMode = "light" | "dark" | "system";

type PinnedNote = {
  id: string;
  text: string;
  model: string;
  prompt: string;
  chatId?: string;
  messageId?: string;
  createdAt: number;
};

type GeneratedNote = {
  id: string;
  chatId: string;
  title: string;
  note: StudyNote;
  content?: string;
  sourcePinIds: string[];
  model: string;
  createdAt: number;
};

type ConversationContextMessage = {
  role: "user" | "assistant";
  content: string;
};

type PinMenu = {
  x: number;
  y: number;
  text: string;
  draftText: string;
  model: string;
  prompt: string;
  chatId: string;
  messageId: string;
} | null;

type PinWarning = {
  x: number;
  y: number;
  message: string;
} | null;

function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createDefaultFolder(): WorkspaceFolder {
  return {
    id: "folder-general",
    name: DEFAULT_FOLDER_NAME,
    parentId: null,
    createdAt: Date.now(),
  };
}

function getModelConfig(modelId: string) {
  return AVAILABLE_MODELS.find((model) => model.id === modelId);
}

function getProviderBadge(model: AvailableModel) {
  const providerInitials: Record<string, string> = {
    OpenAI: "O",
    Anthropic: "C",
    Google: "G",
    xAI: "X",
    DeepSeek: "D",
    Meta: "L",
    "Mistral AI": "M",
    Qwen: "Q",
  };

  return providerInitials[model.provider] || model.provider.slice(0, 1).toUpperCase();
}

function maskApiKey(key = "") {
  if (!key) {
    return "";
  }

  if (key.length <= 8) {
    return "••••";
  }

  return `${key.slice(0, 3)}...${key.slice(-4)}`;
}

function getFloatingPosition(x: number, y: number, width: number, height: number) {
  if (typeof window === "undefined") {
    return { left: x, top: y };
  }

  return {
    left: Math.max(16, Math.min(x, window.innerWidth - width - 16)),
    top: Math.max(16, Math.min(y, window.innerHeight - height - 16)),
  };
}

function getModelName(modelId: string) {
  return getModelConfig(modelId)?.name || modelId;
}

function getResponseId(chatId: string, messageId: string, model: string) {
  return `response-${chatId}-${messageId}-${model.replace(/[^a-z0-9]+/gi, "-")}`;
}

function isImageCapableModel(modelId: string) {
  return Boolean(getModelConfig(modelId)?.supportsImages);
}

function hasImageAttachment(attachments: Attachment[]) {
  return attachments.some((attachment) => attachment.kind === "image");
}

function formatFileSize(size: number) {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${Math.round(size / 1024)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function getAttachmentDescription(attachment: Attachment) {
  if (attachment.kind === "pdf") {
    const pageText = attachment.pageCount
      ? `${attachment.includedPages || attachment.pageCount}/${attachment.pageCount} pages`
      : "PDF";
    const textSize = attachment.text ? `${attachment.text.length.toLocaleString()} chars extracted` : "No text extracted";
    return [pageText, textSize, formatFileSize(attachment.size), attachment.warning].filter(Boolean).join(" · ");
  }

  if (attachment.warning) {
    return attachment.warning;
  }

  return formatFileSize(attachment.size);
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function readFileAsText(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

function normalizePdfPageText(text: string) {
  return text
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .trim();
}

async function loadPdfJs() {
  const pdfjsLib = await import("pdfjs-dist");

  if (!pdfWorkerConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url
    ).toString();
    pdfWorkerConfigured = true;
  }

  return pdfjsLib;
}

async function readPdfAsText(file: File) {
  const pdfjsLib = await loadPdfJs();
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pageCount = pdf.numPages;
  const maxPages = Math.min(pageCount, PDF_MAX_PAGES);
  const pages: string[] = [];
  let includedPages = 0;
  let characterCount = 0;
  let hitCharacterLimit = false;

  for (let pageNumber = 1; pageNumber <= maxPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const textContent = await page.getTextContent();
    const pageText = normalizePdfPageText(
      textContent.items
        .map((item) => ("str" in item ? (item as TextItem).str : ""))
        .join(" ")
    );

    if (!pageText) {
      includedPages = pageNumber;
      continue;
    }

    const pageSection = `Page ${pageNumber}\n${pageText}`;
    const remainingCharacters = PDF_MAX_CHARACTERS - characterCount;

    if (remainingCharacters <= 0) {
      hitCharacterLimit = true;
      break;
    }

    if (pageSection.length > remainingCharacters) {
      pages.push(pageSection.slice(0, remainingCharacters).trim());
      characterCount = PDF_MAX_CHARACTERS;
      includedPages = pageNumber;
      hitCharacterLimit = true;
      break;
    }

    pages.push(pageSection);
    characterCount += pageSection.length;
    includedPages = pageNumber;
  }

  await pdf.destroy();

  const warnings = [];

  if (pageCount > includedPages) {
    warnings.push(`Large PDF detected. Only first ${includedPages} of ${pageCount} pages included.`);
  }

  if (hitCharacterLimit) {
    warnings.push(`PDF text was truncated to ${PDF_MAX_CHARACTERS.toLocaleString()} characters.`);
  }

  if (pages.length === 0) {
    warnings.push("No readable text found. This PDF may be scanned or image-based.");
  }

  return {
    text: pages.join("\n\n"),
    pageCount,
    includedPages,
    warning: warnings.join(" "),
  };
}

function isTextFile(file: File) {
  const lowerName = file.name.toLowerCase();
  return TEXT_TYPES.includes(file.type) || TEXT_EXTENSIONS.some((extension) => lowerName.endsWith(extension));
}

function normalizeMathMarkdown(content = "") {
  return content
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, math: string) => `$$\n${math.trim()}\n$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, math: string) => `$${math.trim()}$`);
}

function getMissingSelectedModelIds(message: ChatMessage, selectedModelIds: string[]) {
  const existingModels = new Set(message.results.map((result) => result.model));
  return selectedModelIds.filter((modelId) => !existingModels.has(modelId));
}

function estimateContextTokens(content: string) {
  return Math.ceil(content.length / 4);
}

function truncateForContext(content: string, maxCharacters: number) {
  if (content.length <= maxCharacters) {
    return content;
  }

  return `${content.slice(0, maxCharacters).trim()}\n[truncated for context window]`;
}

function formatAttachmentForMemory(attachment: Attachment) {
  if (attachment.kind === "image") {
    return `Attached image: ${attachment.name} (${formatFileSize(attachment.size)})`;
  }

  if (attachment.kind === "text" && attachment.text) {
    return [
      `Attached file: ${attachment.name}`,
      "```",
      truncateForContext(attachment.text.trim(), MEMORY_ATTACHMENT_TEXT_CHARACTERS),
      "```",
    ].join("\n");
  }

  if (attachment.kind === "pdf") {
    const pageSummary = attachment.pageCount
      ? `Pages included earlier: ${attachment.includedPages || attachment.pageCount} of ${attachment.pageCount}`
      : "";
    const text = attachment.text?.trim();

    return [
      `Earlier uploaded PDF: ${attachment.name}`,
      pageSummary,
      attachment.warning ? `Note: ${attachment.warning}` : "",
      text
        ? [
            "[document excerpt kept for follow-up context]",
            truncateForContext(text, MEMORY_ATTACHMENT_TEXT_CHARACTERS),
            "[/document excerpt]",
          ].join("\n")
        : "No readable PDF text was extracted.",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return "";
}

function formatUserMessageForMemory(message: ChatMessage) {
  const sections = [];

  if (message.prompt.trim()) {
    sections.push(message.prompt.trim());
  }

  const attachmentContext = (message.attachments || [])
    .map(formatAttachmentForMemory)
    .filter(Boolean);

  if (attachmentContext.length > 0) {
    sections.push(attachmentContext.join("\n\n"));
  }

  return sections.join("\n\n").trim();
}

function formatAssistantResponsesForMemory(message: ChatMessage) {
  const successfulResults = message.results.filter(
    (result) => result.output && !result.output.startsWith("Error:")
  );

  if (successfulResults.length === 0) {
    return "";
  }

  const preferredResult =
    successfulResults.find((result) => result.model === message.bestModel) || successfulResults[0];

  if (message.mode === "single") {
    return truncateForContext(preferredResult.output || "", MEMORY_ASSISTANT_OUTPUT_CHARACTERS);
  }

  return successfulResults
    .map((result) =>
      [
        `Assistant response from ${getModelName(result.model)}:`,
        truncateForContext(result.output || "", MEMORY_ASSISTANT_OUTPUT_CHARACTERS),
      ].join("\n")
    )
    .join("\n\n");
}

function trimConversationContext(context: ConversationContextMessage[]) {
  const kept: ConversationContextMessage[] = [];
  let tokenTotal = 0;

  for (let index = context.length - 1; index >= 0; index -= 1) {
    const message = context[index];
    const tokens = estimateContextTokens(message.content);

    if (kept.length > 0 && tokenTotal + tokens > MEMORY_MAX_ESTIMATED_TOKENS) {
      continue;
    }

    kept.unshift(message);
    tokenTotal += tokens;
  }

  const firstUserMessage = context.find((message) => message.role === "user");
  const alreadyHasFirstUser = firstUserMessage
    ? kept.some((message) => message === firstUserMessage)
    : true;

  if (firstUserMessage && !alreadyHasFirstUser && tokenTotal < MEMORY_MAX_ESTIMATED_TOKENS) {
    kept.unshift({
      role: "user",
      content: `Initial context from this chat:\n${truncateForContext(firstUserMessage.content, 1200)}`,
    });
  }

  return kept;
}

function buildConversationContext(chat?: Chat, beforeMessageId?: string) {
  if (!chat) {
    return [];
  }

  const targetIndex = beforeMessageId
    ? chat.messages.findIndex((message) => message.id === beforeMessageId)
    : -1;
  const sourceMessages =
    targetIndex >= 0 ? chat.messages.slice(0, targetIndex) : chat.messages;
  const recentMessages = sourceMessages.slice(-MEMORY_MAX_TURNS);
  const context: ConversationContextMessage[] = [];

  for (const message of recentMessages) {
    const userContent = formatUserMessageForMemory(message);
    const assistantContent = formatAssistantResponsesForMemory(message);

    if (userContent) {
      context.push({ role: "user", content: userContent });
    }

    if (assistantContent) {
      context.push({ role: "assistant", content: assistantContent });
    }
  }

  return trimConversationContext(context);
}

function parseSavedJson<T>(storageKey: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }

  const savedValue = window.localStorage.getItem(storageKey);

  if (!savedValue) {
    return fallback;
  }

  try {
    return JSON.parse(savedValue) as T;
  } catch {
    return fallback;
  }
}

function getSavedTheme() {
  if (typeof window === "undefined") {
    return "dark";
  }

  const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
  return savedTheme === "light" || savedTheme === "dark" || savedTheme === "system"
    ? savedTheme
    : "dark";
}

function getSavedOpenRouterKey() {
  if (typeof window === "undefined") {
    return "";
  }

  const savedKeys = window.localStorage.getItem(API_KEYS_STORAGE_KEY);

  if (!savedKeys) {
    return "";
  }

  try {
    const parsedKeys = JSON.parse(savedKeys) as { openrouter?: string };
    return parsedKeys.openrouter || "";
  } catch {
    return "";
  }
}

function getSavedFolders() {
  if (typeof window === "undefined") {
    return [createDefaultFolder()];
  }

  const savedFolders = parseSavedJson<WorkspaceFolder[]>(FOLDERS_STORAGE_KEY, []);
  const folders = savedFolders.length > 0 ? savedFolders : [createDefaultFolder()];

  if (!folders.some((folder) => folder.id === "folder-general")) {
    return [createDefaultFolder(), ...folders];
  }

  return folders;
}

function getSavedFiles() {
  return parseSavedJson<LibraryFile[]>(FILES_STORAGE_KEY, []);
}

function getSavedActiveFolderId(folders: WorkspaceFolder[]) {
  if (typeof window === "undefined") {
    return folders[0]?.id || "folder-general";
  }

  const savedFolderId = window.localStorage.getItem(ACTIVE_FOLDER_STORAGE_KEY);
  return folders.some((folder) => folder.id === savedFolderId)
    ? savedFolderId || folders[0]?.id || "folder-general"
    : folders[0]?.id || "folder-general";
}

function getSavedChats(defaultFolderId = "folder-general") {
  const savedChats = parseSavedJson<Chat[]>(CHATS_STORAGE_KEY, []);

  return savedChats.map((chat) => ({
    ...chat,
    folderId: chat.folderId || defaultFolderId,
    createdAt: chat.createdAt || chat.updatedAt || Date.now(),
  }));
}

function getSavedPins() {
  if (typeof window === "undefined") {
    return [];
  }

  const savedPins = window.localStorage.getItem(PINS_STORAGE_KEY);

  if (!savedPins) {
    return [];
  }

  try {
    const parsedPins = JSON.parse(savedPins) as Array<PinnedNote & { output?: string }>;
    return parsedPins.map((pin) => ({
      ...pin,
      text: pin.text || pin.output || "",
    }));
  } catch {
    return [];
  }
}

function getSavedPinSidebarOpen() {
  if (typeof window === "undefined") {
    return true;
  }

  const savedValue = window.localStorage.getItem(PIN_SIDEBAR_STORAGE_KEY);
  return savedValue === null ? true : savedValue === "true";
}

function saveChats(chats: Chat[]) {
  window.localStorage.setItem(CHATS_STORAGE_KEY, JSON.stringify(chats));
}

function saveFolders(folders: WorkspaceFolder[]) {
  window.localStorage.setItem(FOLDERS_STORAGE_KEY, JSON.stringify(folders));
}

function saveFiles(files: LibraryFile[]) {
  window.localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(files));
}

function saveActiveFolderId(folderId: string) {
  window.localStorage.setItem(ACTIVE_FOLDER_STORAGE_KEY, folderId);
}

function savePins(pins: PinnedNote[]) {
  window.localStorage.setItem(PINS_STORAGE_KEY, JSON.stringify(pins));
}

function saveOpenRouterKey(apiKey: string) {
  // In production, API keys should be encrypted and stored securely server-side
  // or handled through a safer auth flow. MVP stores one OpenRouter key locally.
  window.localStorage.setItem(API_KEYS_STORAGE_KEY, JSON.stringify({ openrouter: apiKey }));
}

function removeOpenRouterKey() {
  window.localStorage.removeItem(API_KEYS_STORAGE_KEY);
}

function savePinSidebarOpen(open: boolean) {
  window.localStorage.setItem(PIN_SIDEBAR_STORAGE_KEY, String(open));
}

function applyTheme(theme: ThemeMode) {
  if (theme === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.dataset.theme = theme;
  }

  window.localStorage.setItem(THEME_STORAGE_KEY, theme);
}

function sanitizePinnedSnippet(text: string) {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, "")
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g, "")
    .replace(/[�□◻◼]/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
}

function sanitizePinnedMarkdownForSave(text: string) {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g, "")
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g, "")
    .replace(/[�□◻◼]/g, "")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/\n{4,}/g, "\n\n\n")
    .trim();
}

function cleanSelectedSnippet(text: string) {
  const normalizedText = sanitizePinnedSnippet(text);
  const lines = normalizedText.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const shortLines = lines.filter((line) => line.length <= 2);

  if (lines.length > 8 && shortLines.length / lines.length > 0.6) {
    return lines.join("");
  }

  return normalizedText;
}

function getMathSource(element: Element) {
  const annotation = element.querySelector(
    'annotation[encoding="application/x-tex"]'
  );
  const math = annotation?.textContent?.trim();
  return math ? math.replace(/\s+/g, " ") : "";
}

function selectionContainsMath(selection: Selection, responseElement: HTMLElement) {
  if (selection.rangeCount === 0) {
    return false;
  }

  const range = selection.getRangeAt(0);
  const mathElements = responseElement.querySelectorAll(
    ".katex, .katex-display, .katex-html, .katex-mathml"
  );

  return Array.from(mathElements).some((element) => {
    try {
      return range.intersectsNode(element);
    } catch {
      return false;
    }
  });
}

function looksLikeMathSnippet(text: string) {
  return /(\$\$?|\\(?:int|frac|sqrt|sum|prod|lim|sin|cos|tan|log|ln)|[∫√∑∏≈≠≤≥])/.test(
    text
  );
}

function extractReadableSelection(selection: Selection, responseElement: HTMLElement) {
  if (selection.rangeCount === 0) {
    return "";
  }

  const range = selection.getRangeAt(0);

  if (
    !responseElement.contains(range.commonAncestorContainer) &&
    !responseElement.contains(selection.anchorNode) &&
    !responseElement.contains(selection.focusNode)
  ) {
    return "";
  }

  const fragment = range.cloneContents();
  const container = document.createElement("div");
  container.appendChild(fragment);

  container.querySelectorAll(".katex").forEach((element) => {
    const mathSource = getMathSource(element);
    element.replaceWith(document.createTextNode(mathSource ? ` $${mathSource}$ ` : " "));
  });

  container
    .querySelectorAll(
      [
        ".katex-mathml",
        ".katex-html",
        "annotation",
        "math",
        "[aria-hidden='true']",
        "[hidden]",
        "[style*='display: none']",
        "[style*='visibility: hidden']",
      ].join(",")
    )
    .forEach((element) => element.remove());

  const extractedText = cleanSelectedSnippet(container.textContent || "");
  const fallbackText = cleanSelectedSnippet(selection.toString());

  return extractedText || fallbackText;
}

function groupPinsByQuestion(pins: PinnedNote[]) {
  return pins.reduce<Record<string, PinnedNote[]>>((groups, pin) => {
    groups[pin.prompt] = [...(groups[pin.prompt] || []), pin];
    return groups;
  }, {});
}

function getSavedGeneratedNotes() {
  if (typeof window === "undefined") {
    return [];
  }

  const savedNotes = window.localStorage.getItem(GENERATED_NOTES_STORAGE_KEY);

  if (!savedNotes) {
    return [];
  }

  try {
    const parsedNotes = JSON.parse(savedNotes) as Array<GeneratedNote & { content?: string }>;
    return parsedNotes
      .map((note) => ({
        ...note,
        note: note.note || convertLegacyMarkdownNote(note.content || note.title),
      }))
      .filter((note) => note.note);
  } catch {
    return [];
  }
}

function saveGeneratedNotes(notes: GeneratedNote[]) {
  window.localStorage.setItem(GENERATED_NOTES_STORAGE_KEY, JSON.stringify(notes));
}

function sectionToText(title: string, items: string[]) {
  if (items.length === 0) {
    return "";
  }

  return [`## ${title}`, ...items.map((item) => `- ${item}`)].join("\n");
}

function studyNoteToClipboardText(note: StudyNote) {
  return [
    `# ${note.title}`,
    sectionToText("Key Concepts", note.keyConcepts),
    sectionToText("Explanation", note.explanation),
    sectionToText("Important Formulas", note.formulas.map((formula) => `$$${formula}$$`)),
    sectionToText("Step-by-step Reasoning", note.steps),
    sectionToText("Common Mistakes", note.commonMistakes),
    sectionToText("Quick Review", note.quickReview),
    note.flashcards.length > 0
      ? [
          "## Possible Flashcards",
          ...note.flashcards.map(
            (card, index) => `${index + 1}. Q: ${card.question}\n   A: ${card.answer}`
          ),
        ].join("\n")
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

function convertLegacyMarkdownNote(content: string): StudyNote {
  return {
    title: "Saved study notes",
    keyConcepts: [],
    explanation: [content],
    formulas: [],
    steps: [],
    commonMistakes: [],
    quickReview: [],
    flashcards: [],
  };
}

function buildStudyNotesPrompt({
  pins,
  chatTitle,
}: {
  pins: PinnedNote[];
  chatTitle: string;
}) {
  const pinContext = pins
    .map((pin, index) =>
      [
        `Pin ${index + 1}`,
        `Source question: ${pin.prompt}`,
        `Source model: ${getModelName(pin.model)}`,
        "Pinned snippet:",
        pin.text,
      ].join("\n")
    )
    .join("\n\n---\n\n");

  return [
    "Turn the pinned snippets below into clean structured study notes.",
    "Return ONLY one valid JSON object. Do not include markdown, code fences, comments, or prose outside JSON.",
    "All values must be strings or arrays exactly matching this schema:",
    "{",
    '  "title": "short study-note title",',
    '  "keyConcepts": ["concept", "concept"],',
    '  "explanation": ["paragraph", "paragraph"],',
    '  "formulas": ["\\\\int x^n dx = \\\\frac{x^{n+1}}{n+1} + C"],',
    '  "steps": ["step", "step"],',
    '  "commonMistakes": ["mistake", "mistake"],',
    '  "quickReview": ["bullet", "bullet"],',
    '  "flashcards": [{"question": "question", "answer": "answer"}]',
    "}",
    "Formula strings must contain LaTeX only, without $ delimiters.",
    "If a section has no useful content, return an empty array for that section.",
    "",
    `Chat title: ${chatTitle || "Untitled chat"}`,
    "",
    "Pinned snippets:",
    pinContext,
  ].join("\n");
}

function IconButton({
  children,
  label,
  onClick,
  disabled = false,
  active = false,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border transition ${
        active
          ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-700 dark:text-emerald-200"
          : "border-transparent bg-transparent text-[var(--app-muted)] hover:border-[var(--app-border)] hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
      } disabled:cursor-not-allowed disabled:opacity-50`}
    >
      {children}
    </button>
  );
}

function ModelResponse({
  content,
  spacious = false,
  compact = false,
}: {
  content?: string;
  spacious?: boolean;
  compact?: boolean;
}) {
  return (
    <div
      className={
        compact
          ? "max-w-none text-xs leading-5"
          : spacious
            ? "max-w-none text-base leading-8"
            : "max-w-none leading-7"
      }
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        components={{
          h1: ({ children }) => <h1 className={compact ? "mb-1 text-sm font-semibold text-[var(--app-text)]" : "mb-4 mt-7 text-2xl font-semibold tracking-tight text-[var(--app-text)]"}>{children}</h1>,
          h2: ({ children }) => <h2 className={compact ? "mb-1 text-sm font-semibold text-[var(--app-text)]" : "mb-3 mt-6 text-xl font-semibold tracking-tight text-[var(--app-text)]"}>{children}</h2>,
          h3: ({ children }) => <h3 className={compact ? "mb-1 text-sm font-semibold text-[var(--app-text)]" : "mb-2 mt-5 text-lg font-semibold tracking-tight text-[var(--app-text)]"}>{children}</h3>,
          p: ({ children }) => <p className={compact ? "my-1 whitespace-pre-wrap text-[var(--app-muted)]" : "my-3 whitespace-pre-wrap text-[var(--app-text)]"}>{children}</p>,
          ul: ({ children }) => <ul className={compact ? "my-1 list-disc space-y-1 pl-4" : "my-3 list-disc space-y-1.5 pl-5"}>{children}</ul>,
          ol: ({ children }) => <ol className={compact ? "my-1 list-decimal space-y-1 pl-4" : "my-3 list-decimal space-y-1.5 pl-5"}>{children}</ol>,
          li: ({ children }) => <li>{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className={compact ? "my-2 border-l-2 border-blue-400/40 pl-3 text-[var(--app-muted)]" : "my-4 rounded-r-xl border-l-2 border-blue-400/40 bg-[var(--app-soft)] py-2 pl-4 text-[var(--app-muted)]"}>
              {children}
            </blockquote>
          ),
          a: ({ children, href }) => (
            <a className="text-blue-500 underline underline-offset-4 dark:text-blue-300" href={href}>
              {children}
            </a>
          ),
          strong: ({ children }) => <strong className="font-semibold text-[var(--app-text)]">{children}</strong>,
          code: ({ children }) => (
            <code className="rounded-md bg-[var(--app-soft)] px-1.5 py-0.5 text-[0.92em] text-blue-700 dark:text-blue-100">{children}</code>
          ),
          pre: ({ children }) => (
            <pre className={compact ? "my-2 overflow-x-auto rounded-lg border border-[var(--app-border)] bg-[var(--app-panel-muted)] p-2 text-xs leading-5" : "my-4 overflow-x-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-panel-muted)] p-4 text-sm leading-6"}>
              {children}
            </pre>
          ),
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto rounded-xl border border-[var(--app-border)]">
              <table className="w-full border-collapse text-left text-sm">{children}</table>
            </div>
          ),
          th: ({ children }) => (
            <th className="border-b border-[var(--app-border)] bg-[var(--app-soft)] px-3 py-2 font-semibold text-[var(--app-text)]">
              {children}
            </th>
          ),
          td: ({ children }) => <td className="border-b border-[var(--app-border)] px-3 py-2">{children}</td>,
        }}
      >
        {normalizeMathMarkdown(content)}
      </ReactMarkdown>
    </div>
  );
}

function NoteSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] p-4 shadow-sm">
      <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--app-muted)]">
        {title}
      </h3>
      <div className="mt-3 text-sm leading-6 text-[var(--app-text)]">{children}</div>
    </section>
  );
}

function TextList({ items }: { items: string[] }) {
  if (items.length === 0) {
    return <p className="text-[var(--app-muted)]">No items generated for this section.</p>;
  }

  return (
    <ul className="space-y-2">
      {items.map((item, index) => (
        <li key={`${index}-${item.slice(0, 24)}`} className="flex gap-2">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
          <span className="whitespace-pre-wrap">{item}</span>
        </li>
      ))}
    </ul>
  );
}

function FormulaList({ formulas }: { formulas: string[] }) {
  if (formulas.length === 0) {
    return <p className="text-[var(--app-muted)]">No formulas generated.</p>;
  }

  return (
    <div className="space-y-3">
      {formulas.map((formula, index) => (
        <div
          key={`${index}-${formula.slice(0, 24)}`}
          className="overflow-x-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-soft)] px-4 py-3"
        >
          <ModelResponse content={`$$\n${formula}\n$$`} compact />
        </div>
      ))}
    </div>
  );
}

function FlashcardGrid({ flashcards }: { flashcards: StudyNote["flashcards"] }) {
  if (flashcards.length === 0) {
    return <p className="text-[var(--app-muted)]">No flashcards generated.</p>;
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {flashcards.map((card, index) => (
        <article
          key={`${index}-${card.question.slice(0, 24)}`}
          className="rounded-xl border border-[var(--app-border)] bg-[var(--app-soft)] p-3"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--app-muted)]">
            Card {index + 1}
          </p>
          <p className="mt-2 font-medium text-[var(--app-text)]">{card.question}</p>
          <p className="mt-2 text-[var(--app-muted)]">{card.answer}</p>
        </article>
      ))}
    </div>
  );
}

function StudyNoteRenderer({ note }: { note: StudyNote }) {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="rounded-3xl border border-[var(--app-border)] bg-[var(--app-panel)] p-5 shadow-sm">
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--app-muted)]">
          Study Notes
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--app-text)]">
          {note.title}
        </h1>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <NoteSection title="Key Concepts">
          <TextList items={note.keyConcepts} />
        </NoteSection>
        <NoteSection title="Quick Review">
          <TextList items={note.quickReview} />
        </NoteSection>
      </div>

      <NoteSection title="Explanation">
        <TextList items={note.explanation} />
      </NoteSection>

      <NoteSection title="Important Formulas">
        <FormulaList formulas={note.formulas} />
      </NoteSection>

      <NoteSection title="Step-by-step Reasoning">
        <TextList items={note.steps} />
      </NoteSection>

      <NoteSection title="Common Mistakes">
        <TextList items={note.commonMistakes} />
      </NoteSection>

      <NoteSection title="Possible Flashcards">
        <FlashcardGrid flashcards={note.flashcards} />
      </NoteSection>
    </div>
  );
}

function LibraryFileCard({
  file,
  folders,
  onToggle,
  onMove,
  onDelete,
}: {
  file: LibraryFile;
  folders: WorkspaceFolder[];
  onToggle: () => void;
  onMove: (folderId: string) => void;
  onDelete: () => void;
}) {
  return (
    <article className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] p-3 shadow-sm">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-soft)] text-[var(--app-muted)]">
          {file.kind === "pdf" && file.warning ? (
            <AlertTriangle className="h-4 w-4" />
          ) : (
            <FileText className="h-4 w-4" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-[var(--app-text)]">{file.name}</p>
          <p className="mt-1 text-xs leading-5 text-[var(--app-muted)]">
            {file.kind.toUpperCase()} · {formatFileSize(file.size)} · {new Date(file.createdAt).toLocaleDateString()}
          </p>
          {file.warning && (
            <p className="mt-1 line-clamp-2 text-xs text-amber-600 dark:text-amber-300">
              {file.warning}
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onToggle}
          disabled={!file.extractedText}
          className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
            file.includedInContext
              ? "bg-emerald-400/15 text-emerald-700 dark:text-emerald-300"
              : "bg-[var(--app-soft)] text-[var(--app-muted)] hover:bg-[var(--app-soft-hover)]"
          } disabled:cursor-not-allowed disabled:opacity-50`}
        >
          {!file.extractedText ? "No text" : file.includedInContext ? "Context on" : "Context off"}
        </button>
        <select
          value={file.folderId}
          onChange={(event) => onMove(event.target.value)}
          className="rounded-full border border-[var(--app-border)] bg-[var(--app-soft)] px-2.5 py-1 text-xs text-[var(--app-muted)] outline-none"
          aria-label={`Move ${file.name} to folder`}
        >
          {folders.map((folder) => (
            <option key={folder.id} value={folder.id}>
              {folder.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onDelete}
          className="rounded-full px-2.5 py-1 text-xs font-medium text-red-500 transition hover:bg-red-500/10"
        >
          Delete
        </button>
      </div>
    </article>
  );
}

function AttachmentPreview({
  attachment,
  onRemove,
}: {
  attachment: Attachment;
  onRemove?: () => void;
}) {
  return (
    <div className="group relative rounded-2xl border border-[var(--app-border)] bg-[var(--app-soft)] p-3">
      {attachment.kind === "image" && attachment.dataUrl ? (
        <div className="flex items-center gap-3">
          <Image
            src={attachment.dataUrl}
            alt={attachment.name}
            width={64}
            height={64}
            unoptimized
            className="h-16 w-16 rounded-xl object-cover"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[var(--app-text)]">{attachment.name}</p>
            <p className="mt-1 text-xs text-[var(--app-muted)]">{formatFileSize(attachment.size)}</p>
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--app-panel)] text-[var(--app-muted)]">
            {attachment.kind === "pdf" && attachment.warning ? (
              <AlertTriangle className="h-5 w-5" />
            ) : (
              <FileText className="h-5 w-5" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-[var(--app-text)]">{attachment.name}</p>
            <p className="mt-1 text-xs text-[var(--app-muted)]">
              {getAttachmentDescription(attachment)}
            </p>
          </div>
        </div>
      )}

      {onRemove && (
        <button
          onClick={onRemove}
          className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white opacity-100 transition hover:bg-black/80 sm:opacity-0 sm:group-hover:opacity-100"
          aria-label={`Remove ${attachment.name}`}
          title="Remove attachment"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export default function Home() {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [selectedModel, setSelectedModel] = useState("openai/gpt-4o");
  const [compareModelIds, setCompareModelIds] = useState(DEFAULT_COMPARE_MODEL_IDS);
  const [openRouterKey, setOpenRouterKey] = useState("");
  const [openRouterKeyDraft, setOpenRouterKeyDraft] = useState("");
  const [apiTestResult, setApiTestResult] = useState("");
  const [testingApiKey, setTestingApiKey] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>("system");
  const [folders, setFolders] = useState<WorkspaceFolder[]>([]);
  const [files, setFiles] = useState<LibraryFile[]>([]);
  const [activeFolderId, setActiveFolderId] = useState("folder-general");
  const [editingFolderId, setEditingFolderId] = useState("");
  const [editingFolderName, setEditingFolderName] = useState("");
  const [filesPanelOpen, setFilesPanelOpen] = useState(false);
  const [fileContextWarning, setFileContextWarning] = useState("");
  const [chats, setChats] = useState<Chat[]>([]);
  const [activeChatId, setActiveChatId] = useState("");
  const [copiedResponse, setCopiedResponse] = useState("");
  const [pins, setPins] = useState<PinnedNote[]>([]);
  const [generatedNotes, setGeneratedNotes] = useState<GeneratedNote[]>([]);
  const [activeGeneratedNote, setActiveGeneratedNote] = useState<GeneratedNote | null>(null);
  const [generatingNotes, setGeneratingNotes] = useState(false);
  const [notesError, setNotesError] = useState("");
  const [copiedNotes, setCopiedNotes] = useState(false);
  const [savedNotesMessage, setSavedNotesMessage] = useState("");
  const [expandedPinId, setExpandedPinId] = useState("");
  const [reviewPinsOpen, setReviewPinsOpen] = useState(false);
  const [editingChatId, setEditingChatId] = useState("");
  const [editingChatTitle, setEditingChatTitle] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [pinSidebarOpen, setPinSidebarOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [showScrollButton, setShowScrollButton] = useState(false);
  const [highlightedResponseId, setHighlightedResponseId] = useState("");
  const [pinMenu, setPinMenu] = useState<PinMenu>(null);
  const [pinWarning, setPinWarning] = useState<PinWarning>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const libraryFileInputRef = useRef<HTMLInputElement>(null);
  const messageScrollRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);

  const activeChat = useMemo(
    () => chats.find((chat) => chat.id === activeChatId),
    [activeChatId, chats]
  );
  const activeFolder = useMemo(
    () => folders.find((folder) => folder.id === (activeChat?.folderId || activeFolderId)) || folders[0],
    [activeChat?.folderId, activeFolderId, folders]
  );
  const activeFolderChats = useMemo(
    () => chats.filter((chat) => chat.folderId === activeFolderId),
    [activeFolderId, chats]
  );
  const activeFolderFiles = useMemo(
    () => files.filter((file) => file.folderId === (activeChat?.folderId || activeFolderId)),
    [activeChat?.folderId, activeFolderId, files]
  );
  const activeContextFiles = useMemo(
    () => activeFolderFiles.filter((file) => file.includedInContext && file.extractedText),
    [activeFolderFiles]
  );
  const groupedPins = useMemo(() => groupPinsByQuestion(pins), [pins]);
  const currentChatPins = useMemo(
    () => pins.filter((pin) => pin.chatId === activeChatId),
    [activeChatId, pins]
  );
  const selectedCompareModels = useMemo(
    () =>
      compareModelIds
        .map((modelId) => getModelConfig(modelId))
        .filter((model): model is AvailableModel => Boolean(model)),
    [compareModelIds]
  );
  const selectedSingleModel = getModelConfig(selectedModel);
  const selectedExpensiveModels = selectedCompareModels.filter((model) =>
    EXPENSIVE_MODEL_IDS.includes(model.id)
  );
  const singleModelIsExpensive = EXPENSIVE_MODEL_IDS.includes(selectedModel);
  const compareSummary = `Compare: ${compareModelIds.length} ${
    compareModelIds.length === 1 ? "model" : "models"
  }`;
  const hasOpenRouterKey = Boolean(openRouterKey);
  const hasDevFallback = DEV_OPENROUTER_FALLBACK && !hasOpenRouterKey;
  const canRunModels = hasOpenRouterKey || hasDevFallback;

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      const savedFolders = getSavedFolders();
      const savedFolderId = getSavedActiveFolderId(savedFolders);
      const savedChats = getSavedChats(savedFolders[0]?.id || "folder-general");
      const nextActiveFolderId =
        savedChats[0]?.folderId && savedFolders.some((folder) => folder.id === savedChats[0].folderId)
          ? savedChats[0].folderId
          : savedFolderId;
      setFolders(savedFolders);
      setFiles(getSavedFiles());
      setActiveFolderId(nextActiveFolderId);
      saveFolders(savedFolders);
      saveChats(savedChats);
      saveActiveFolderId(nextActiveFolderId);
      setChats(savedChats);
      setActiveChatId(savedChats.find((chat) => chat.folderId === nextActiveFolderId)?.id || "");
      setPins(getSavedPins());
      setGeneratedNotes(getSavedGeneratedNotes());
      const savedOpenRouterKey = getSavedOpenRouterKey();
      setOpenRouterKey(savedOpenRouterKey);
      setOpenRouterKeyDraft("");
      const savedTheme = getSavedTheme();
      setTheme(savedTheme);
      setPinSidebarOpen(getSavedPinSidebarOpen());
      applyTheme(savedTheme);
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    if (!settingsOpen) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSettingsOpen(false);
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleEscape);
    };
  }, [settingsOpen]);

  function updateChats(updater: (currentChats: Chat[]) => Chat[]) {
    setChats((currentChats) => {
      const updatedChats = updater(currentChats);
      saveChats(updatedChats);
      return updatedChats;
    });
  }

  function updateFolders(updater: (currentFolders: WorkspaceFolder[]) => WorkspaceFolder[]) {
    setFolders((currentFolders) => {
      const updatedFolders = updater(currentFolders);
      saveFolders(updatedFolders);
      return updatedFolders;
    });
  }

  function updateFiles(updater: (currentFiles: LibraryFile[]) => LibraryFile[]) {
    setFiles((currentFiles) => {
      const updatedFiles = updater(currentFiles);
      saveFiles(updatedFiles);
      return updatedFiles;
    });
  }

  function updatePins(updater: (currentPins: PinnedNote[]) => PinnedNote[]) {
    setPins((currentPins) => {
      const updatedPins = updater(currentPins);
      savePins(updatedPins);
      return updatedPins;
    });
  }

  function updateGeneratedNotes(updater: (currentNotes: GeneratedNote[]) => GeneratedNote[]) {
    setGeneratedNotes((currentNotes) => {
      const updatedNotes = updater(currentNotes);
      saveGeneratedNotes(updatedNotes);
      return updatedNotes;
    });
  }

  function togglePinSidebar() {
    setPinSidebarOpen((currentOpen) => {
      const nextOpen = !currentOpen;
      savePinSidebarOpen(nextOpen);
      return nextOpen;
    });
  }

  function saveUserOpenRouterKey() {
    const key = openRouterKeyDraft.trim();

    if (!key) {
      return;
    }

    setOpenRouterKey(key);
    setOpenRouterKeyDraft("");
    saveOpenRouterKey(key);
    setApiTestResult("Saved locally");
  }

  function removeUserOpenRouterKey() {
    setOpenRouterKey("");
    setOpenRouterKeyDraft("");
    removeOpenRouterKey();
    setApiTestResult("Removed");
  }

  function getModelUnavailableMessage() {
    return canRunModels ? "" : "Please connect your OpenRouter API key to use models.";
  }

  async function testOpenRouterConnection() {
    const testKey = openRouterKeyDraft.trim() || openRouterKey;

    if (!testKey) {
      setApiTestResult("Add an OpenRouter API key first");
      return;
    }

    setTestingApiKey(true);
    setApiTestResult("Testing...");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: "Reply with OK.",
          models: ["openai/gpt-4o-mini"],
          mode: "single",
          apiKeys: { openrouter: testKey },
        }),
      });
      const data = (await response.json()) as ChatResponse;
      const output = data.results?.[0]?.output || data.error || "";

      setApiTestResult(response.ok && !output.startsWith("Error:") ? "Connected" : output || "Connection failed");
    } catch (error) {
      setApiTestResult(error instanceof Error ? error.message : "Connection failed");
    } finally {
      setTestingApiKey(false);
    }
  }

  function changeTheme(nextTheme: ThemeMode) {
    setTheme(nextTheme);
    applyTheme(nextTheme);
    setSettingsOpen(false);
  }

  function toggleCompareModel(modelId: string) {
    setCompareModelIds((currentModelIds) =>
      currentModelIds.includes(modelId)
        ? currentModelIds.filter((currentModelId) => currentModelId !== modelId)
        : [...currentModelIds, modelId]
    );
  }

  async function addFiles(files: FileList | File[]) {
    const fileList = Array.from(files);
    const nextAttachments = await Promise.all(
      fileList.map((file) => parseFileAsAttachment(file))
    );

    setAttachments((currentAttachments) => [...currentAttachments, ...nextAttachments]);
  }

  async function parseFileAsAttachment(file: File): Promise<Attachment> {
    const lowerName = file.name.toLowerCase();

    if (IMAGE_TYPES.includes(file.type)) {
      return {
        id: createId("attachment"),
        kind: "image",
        name: file.name,
        type: file.type,
        size: file.size,
        dataUrl: await readFileAsDataUrl(file),
      };
    }

    if (isTextFile(file)) {
      return {
        id: createId("attachment"),
        kind: "text",
        name: file.name,
        type: file.type || "text/plain",
        size: file.size,
        text: await readFileAsText(file),
      };
    }

    if (file.type === "application/pdf" || lowerName.endsWith(".pdf")) {
      try {
        const pdf = await readPdfAsText(file);

        return {
          id: createId("attachment"),
          kind: "pdf",
          name: file.name,
          type: file.type || "application/pdf",
          size: file.size,
          text: pdf.text,
          warning: pdf.warning,
          pageCount: pdf.pageCount,
          includedPages: pdf.includedPages,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not read this PDF";

        return {
          id: createId("attachment"),
          kind: "pdf",
          name: file.name,
          type: file.type || "application/pdf",
          size: file.size,
          text: "",
          warning: `Could not extract PDF text: ${message}`,
        };
      }
    }

    return {
      id: createId("attachment"),
      kind: "text",
      name: file.name,
      type: file.type || "application/octet-stream",
      size: file.size,
      text: "",
      warning: "Unsupported file type",
    };
  }

  async function addLibraryFiles(fileListInput: FileList | File[]) {
    const folderId = activeFolder?.id || activeFolderId || "folder-general";
    const nextFiles = await Promise.all(
      Array.from(fileListInput).map(async (file) => {
        const attachment = await parseFileAsAttachment(file);

        return {
          id: createId("file"),
          folderId,
          name: attachment.name,
          type: attachment.type,
          kind: attachment.kind,
          size: attachment.size,
          extractedText: attachment.text,
          dataUrl: attachment.dataUrl,
          warning: attachment.warning,
          pageCount: attachment.pageCount,
          includedPages: attachment.includedPages,
          includedInContext: attachment.kind !== "image" && Boolean(attachment.text),
          createdAt: Date.now(),
        } satisfies LibraryFile;
      })
    );

    updateFiles((currentFiles) => [...nextFiles, ...currentFiles]);
    setFilesPanelOpen(true);
  }

  function removeAttachment(attachmentId: string) {
    setAttachments((currentAttachments) =>
      currentAttachments.filter((attachment) => attachment.id !== attachmentId)
    );
  }

  function getImageSupportWarning(modelIds: string[], selectedAttachments = attachments) {
    if (!hasImageAttachment(selectedAttachments)) {
      return "";
    }

    const unsupportedModels = modelIds.filter((modelId) => !isImageCapableModel(modelId));

    if (unsupportedModels.length === 0) {
      return "";
    }

    return "This model may not support image input.";
  }

  function selectFolder(folderId: string) {
    setActiveFolderId(folderId);
    saveActiveFolderId(folderId);
    setActiveChatId(chats.find((chat) => chat.folderId === folderId)?.id || "");
    setInput("");
    setAttachments([]);
    setCopiedResponse("");
    setReviewPinsOpen(false);
    cancelRenameChat();
  }

  function createFolder() {
    const name = window.prompt("Folder name", "New Folder")?.trim();

    if (!name) {
      return;
    }

    const folder: WorkspaceFolder = {
      id: createId("folder"),
      name,
      parentId: null,
      createdAt: Date.now(),
    };

    updateFolders((currentFolders) => [...currentFolders, folder]);
    setActiveFolderId(folder.id);
    saveActiveFolderId(folder.id);
    setActiveChatId("");
  }

  function startRenameFolder(folder: WorkspaceFolder) {
    setEditingFolderId(folder.id);
    setEditingFolderName(folder.name);
  }

  function saveRenameFolder(folderId: string) {
    const name = editingFolderName.trim();

    if (!name) {
      setEditingFolderId("");
      setEditingFolderName("");
      return;
    }

    updateFolders((currentFolders) =>
      currentFolders.map((folder) => (folder.id === folderId ? { ...folder, name } : folder))
    );
    setEditingFolderId("");
    setEditingFolderName("");
  }

  function deleteFolder(folderId: string) {
    if (folders.length <= 1) {
      window.alert("Keep at least one folder.");
      return;
    }

    const confirmed = window.confirm("Delete this folder? Chats and files in it will move to General.");

    if (!confirmed) {
      return;
    }

    const fallbackFolder = folders.find((folder) => folder.id !== folderId) || createDefaultFolder();
    updateFolders((currentFolders) => currentFolders.filter((folder) => folder.id !== folderId));
    updateChats((currentChats) =>
      currentChats.map((chat) =>
        chat.folderId === folderId ? { ...chat, folderId: fallbackFolder.id, updatedAt: Date.now() } : chat
      )
    );
    updateFiles((currentFiles) =>
      currentFiles.map((file) =>
        file.folderId === folderId ? { ...file, folderId: fallbackFolder.id } : file
      )
    );
    setActiveFolderId(fallbackFolder.id);
    saveActiveFolderId(fallbackFolder.id);
    setActiveChatId(chats.find((chat) => chat.folderId === fallbackFolder.id)?.id || "");
  }

  function toggleLibraryFileContext(fileId: string) {
    updateFiles((currentFiles) =>
      currentFiles.map((file) =>
        file.id === fileId && file.extractedText
          ? { ...file, includedInContext: !file.includedInContext }
          : file
      )
    );
  }

  function moveLibraryFile(fileId: string, folderId: string) {
    updateFiles((currentFiles) =>
      currentFiles.map((file) =>
        file.id === fileId ? { ...file, folderId } : file
      )
    );
  }

  function deleteLibraryFile(fileId: string) {
    updateFiles((currentFiles) => currentFiles.filter((file) => file.id !== fileId));
  }

  function startRenameChat(chat: Chat) {
    setEditingChatId(chat.id);
    setEditingChatTitle(chat.title);
  }

  function cancelRenameChat() {
    setEditingChatId("");
    setEditingChatTitle("");
  }

  function saveRenameChat(chatId: string) {
    const title = editingChatTitle.trim();

    if (!title) {
      cancelRenameChat();
      return;
    }

    updateChats((currentChats) =>
      currentChats.map((chat) =>
        chat.id === chatId
          ? {
              ...chat,
              title,
              renamed: true,
              updatedAt: Date.now(),
            }
          : chat
      )
    );
    cancelRenameChat();
  }

  function startNewChat() {
    setActiveChatId("");
    setActiveFolderId(activeFolder?.id || activeFolderId || "folder-general");
    setInput("");
    setAttachments([]);
    setCopiedResponse("");
    setReviewPinsOpen(false);
    cancelRenameChat();
    setSidebarOpen(false);
    setSettingsOpen(false);
    setModelPickerOpen(false);
    setPinMenu(null);
    setPinWarning(null);
  }

  function selectChat(chatId: string) {
    const chat = chats.find((currentChat) => currentChat.id === chatId);
    setActiveChatId(chatId);
    if (chat?.folderId) {
      setActiveFolderId(chat.folderId);
      saveActiveFolderId(chat.folderId);
    }
    setInput("");
    setAttachments([]);
    setCopiedResponse("");
    setReviewPinsOpen(false);
    cancelRenameChat();
    setSidebarOpen(false);
    setSettingsOpen(false);
    setModelPickerOpen(false);
    setPinMenu(null);
    setPinWarning(null);
  }

  function deleteChat(chatId: string) {
    const confirmed = window.confirm("Delete this conversation?");

    if (!confirmed) {
      return;
    }

    updateChats((currentChats) => currentChats.filter((chat) => chat.id !== chatId));

    if (activeChatId === chatId) {
      setActiveChatId("");
      setInput("");
      setReviewPinsOpen(false);
      cancelRenameChat();
      setSidebarOpen(false);
      setSettingsOpen(false);
      setModelPickerOpen(false);
      setPinMenu(null);
      setPinWarning(null);
    }
  }

  function updateMessage(chatId: string, messageId: string, update: Partial<ChatMessage>) {
    updateChats((currentChats) =>
      currentChats.map((chat) => {
        if (chat.id !== chatId) {
          return chat;
        }

        return {
          ...chat,
          updatedAt: Date.now(),
          messages: chat.messages.map((message) =>
            message.id === messageId ? { ...message, ...update } : message
          ),
        };
      })
    );
  }

  function buildFolderContextAttachments(folderId: string) {
    const contextFiles = files.filter(
      (file) => file.folderId === folderId && file.includedInContext && file.extractedText
    );
    const contextAttachments: Attachment[] = [];
    let characterCount = 0;
    let truncated = false;

    for (const file of contextFiles) {
      const remainingCharacters = FILE_CONTEXT_MAX_CHARACTERS - characterCount;

      if (remainingCharacters <= 0) {
        truncated = true;
        break;
      }

      const text = file.extractedText || "";
      const includedText =
        text.length > remainingCharacters ? text.slice(0, remainingCharacters).trim() : text;

      if (text.length > remainingCharacters) {
        truncated = true;
      }

      contextAttachments.push({
        id: createId("folder-context"),
        kind: file.kind === "pdf" ? "pdf" : "text",
        name: file.name,
        type: file.type,
        size: file.size,
        text: includedText,
        warning: file.warning,
        pageCount: file.pageCount,
        includedPages: file.includedPages,
        source: "folder-context",
        fileId: file.id,
      });
      characterCount += includedText.length;
    }

    return {
      attachments: contextAttachments,
      warning: truncated ? "Some file context was truncated to reduce token usage." : "",
    };
  }

  async function copyResponse(messageId: string, model: string, output = "") {
    await navigator.clipboard.writeText(output);
    setCopiedResponse(`${messageId}:${model}`);

    window.setTimeout(() => {
      setCopiedResponse("");
    }, 1500);
  }

  function voteBestAnswer(chatId: string, messageId: string, model: string) {
    updateMessage(chatId, messageId, { bestModel: model });
  }

  function removePin(pinId: string) {
    updatePins((currentPins) => currentPins.filter((pin) => pin.id !== pinId));
  }

  async function generateNotesFromPins() {
    const sourcePins = currentChatPins;

    setNotesError("");
    setSavedNotesMessage("");
    setCopiedNotes(false);

    if (!canRunModels) {
      setNotesError("Please connect your OpenRouter API key to use models.");
      return;
    }

    if (!activeChat || sourcePins.length === 0 || generatingNotes) {
      setNotesError("Pin snippets in this chat before generating notes.");
      return;
    }

    setGeneratingNotes(true);

    try {
      const prompt = buildStudyNotesPrompt({
        pins: sourcePins,
        chatTitle: activeChat.title,
      });
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt,
          models: [selectedModel],
          mode: "single",
          responseFormat: "study_notes_json",
          apiKeys: { openrouter: openRouterKey },
        }),
      });
      const responseText = await response.text();
      const data = responseText ? (JSON.parse(responseText) as ChatResponse) : {};

      if (!response.ok) {
        throw new Error(data.error || `Request failed with status ${response.status}`);
      }

      const result = data.results?.[0];
      const output = result?.output || data.error || "";

      if (!result?.note || !output || output.startsWith("Error:")) {
        throw new Error(output.replace(/^Error:\s*/, "") || "Could not generate notes");
      }

      // TODO: Later, saved generated notes + source pins can become a supervised
      // dataset for fine-tuning an open-source study-note model.
      setActiveGeneratedNote({
        id: createId("note"),
        chatId: activeChat.id,
        title: result.note.title || `${activeChat.title || "Study notes"} notes`,
        note: result.note,
        sourcePinIds: sourcePins.map((pin) => pin.id),
        model: selectedModel,
        createdAt: Date.now(),
      });
    } catch (error) {
      setNotesError(error instanceof Error ? error.message : "Could not generate notes");
    } finally {
      setGeneratingNotes(false);
    }
  }

  async function copyGeneratedNotes() {
    if (!activeGeneratedNote) {
      return;
    }

    await navigator.clipboard.writeText(studyNoteToClipboardText(activeGeneratedNote.note));
    setCopiedNotes(true);
    window.setTimeout(() => {
      setCopiedNotes(false);
    }, 1500);
  }

  function saveActiveGeneratedNote() {
    if (!activeGeneratedNote) {
      return;
    }

    updateGeneratedNotes((currentNotes) => [
      activeGeneratedNote,
      ...currentNotes.filter((note) => note.id !== activeGeneratedNote.id),
    ]);
    setSavedNotesMessage("Saved to this browser");
    window.setTimeout(() => {
      setSavedNotesMessage("");
    }, 1800);
  }

  function pinSelectedText(pin: Exclude<PinMenu, null>) {
    const cleanedText = sanitizePinnedMarkdownForSave(pin.draftText);

    if (!cleanedText) {
      setPinMenu(null);
      return;
    }

    updatePins((currentPins) => [
      {
        id: createId("pin"),
        text: cleanedText,
        model: pin.model,
        prompt: pin.prompt,
        chatId: pin.chatId,
        messageId: pin.messageId,
        createdAt: Date.now(),
      },
      ...currentPins,
    ]);
    setPinSidebarOpen(true);
    savePinSidebarOpen(true);
    setPinMenu(null);
    window.getSelection()?.removeAllRanges();
  }

  function handleResponseContextMenu(
    event: React.MouseEvent<HTMLDivElement>,
    details: {
      chatId: string;
      messageId: string;
      model: string;
      prompt: string;
    }
  ) {
    const selection = window.getSelection();
    const selectedText = selection
      ? extractReadableSelection(selection, event.currentTarget)
      : "";

    if (!selection || !selectedText || !event.currentTarget.contains(selection.anchorNode)) {
      setPinMenu(null);
      setPinWarning(null);
      return;
    }

    if (selectionContainsMath(selection, event.currentTarget) || looksLikeMathSnippet(selectedText)) {
      event.preventDefault();
      setPinMenu(null);
      setPinWarning({
        x: event.clientX,
        y: event.clientY,
        message:
          "Math/equation pinning is not supported yet. Please pin surrounding explanation text.",
      });
      return;
    }

    event.preventDefault();
    setPinWarning(null);
    setPinMenu({
      x: event.clientX,
      y: event.clientY,
      text: selectedText,
      draftText: selectedText,
      ...details,
    });
  }

  function jumpToPinnedResponse(pin: PinnedNote) {
    if (!pin.chatId || !pin.messageId) {
      return;
    }

    setActiveChatId(pin.chatId);
    const sourceChat = chats.find((chat) => chat.id === pin.chatId);
    if (sourceChat?.folderId) {
      setActiveFolderId(sourceChat.folderId);
      saveActiveFolderId(sourceChat.folderId);
    }
    setReviewPinsOpen(false);
    setPinMenu(null);

    window.setTimeout(() => {
      const responseId = getResponseId(pin.chatId || "", pin.messageId || "", pin.model);
      setHighlightedResponseId(responseId);
      document
        .getElementById(responseId)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });

      window.setTimeout(() => {
        setHighlightedResponseId("");
      }, 2000);
    }, 50);
  }

  async function compareMoreResponses(chatId: string, message: ChatMessage) {
    const sourceChat = chats.find((chat) => chat.id === chatId);
    const conversationContext = buildConversationContext(sourceChat, message.id);
    const folderContext = buildFolderContextAttachments(sourceChat?.folderId || activeFolderId);
    setFileContextWarning(folderContext.warning);
    const missingModels = getMissingSelectedModelIds(message, compareModelIds);
    const unavailableResults = missingModels
      .map((model) => ({ model, message: getModelUnavailableMessage() }))
      .filter((result) => result.message)
      .map((result) => ({ model: result.model, output: `Error: ${result.message}` }));
    const availableModels = missingModels.filter(() => !getModelUnavailableMessage());

    if (missingModels.length === 0 || message.comparing) {
      return;
    }

    if (unavailableResults.length > 0) {
      updateChats((currentChats) =>
        currentChats.map((chat) =>
          chat.id === chatId
            ? {
                ...chat,
                updatedAt: Date.now(),
                messages: chat.messages.map((currentMessage) =>
                  currentMessage.id === message.id
                    ? {
                        ...currentMessage,
                        mode: "compare",
                        results: [...currentMessage.results, ...unavailableResults],
                      }
                    : currentMessage
                ),
              }
            : chat
        )
      );
    }

    if (availableModels.length === 0) {
      return;
    }

    updateMessage(chatId, message.id, { comparing: true, error: undefined });

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: message.prompt,
          models: availableModels,
          mode: "compare",
          attachments: [...folderContext.attachments, ...(message.attachments || [])],
          conversationContext,
          apiKeys: { openrouter: openRouterKey },
        }),
      });

      const responseText = await res.text();
      const data = responseText ? (JSON.parse(responseText) as ChatResponse) : {};

      if (!res.ok) {
        throw new Error(data.error || `Request failed with status ${res.status}`);
      }

      updateChats((currentChats) =>
        currentChats.map((chat) => {
          if (chat.id !== chatId) {
            return chat;
          }

          return {
            ...chat,
            updatedAt: Date.now(),
            messages: chat.messages.map((currentMessage) => {
              if (currentMessage.id !== message.id) {
                return currentMessage;
              }

              const currentModels = new Set(
                currentMessage.results.map((result) => result.model)
              );
              const newResults = (data.results || []).filter(
                (result) => !currentModels.has(result.model)
              );

              return {
                ...currentMessage,
                mode: "compare",
                comparing: false,
                results: [...currentMessage.results, ...newResults],
              };
            }),
          };
        })
      );
    } catch (error) {
      const messageText = error instanceof Error ? error.message : "Something went wrong";
      updateMessage(chatId, message.id, {
        comparing: false,
        error: messageText,
      });
    }
  }

  async function sendMessage(models: string[], mode: ChatMessage["mode"]) {
    const prompt = input.trim();
    const messageAttachments = attachments.filter((attachment) => attachment.kind !== "text" || attachment.text || attachment.warning);
    const fallbackTitle = prompt || messageAttachments[0]?.name || "New chat";
    const chatFolderId = activeChat?.folderId || activeFolder?.id || activeFolderId || "folder-general";
    const conversationContext = buildConversationContext(activeChat);
    const folderContext = buildFolderContextAttachments(chatFolderId);
    const unavailableResults = models
      .map((model) => ({ model, message: getModelUnavailableMessage() }))
      .filter((result) => result.message)
      .map((result) => ({ model: result.model, output: `Error: ${result.message}` }));
    const availableModels = models.filter(() => !getModelUnavailableMessage());

    if ((!prompt && messageAttachments.length === 0) || loading) {
      return;
    }

    setFileContextWarning(folderContext.warning);
    const chatId = activeChat?.id || createId("chat");
    const messageId = createId("message");
    const now = Date.now();
    const message: ChatMessage = {
      id: messageId,
      prompt,
      mode,
      results: unavailableResults,
      attachments: messageAttachments,
      createdAt: now,
      loading: availableModels.length > 0,
    };

    setInput("");
    setAttachments([]);
    setCopiedResponse("");
    setLoading(availableModels.length > 0);

    updateChats((currentChats) => {
      const existingChat = currentChats.find((chat) => chat.id === chatId);
      const nextChat: Chat = existingChat
        ? {
            ...existingChat,
            title: existingChat.renamed ? existingChat.title : existingChat.title || fallbackTitle,
            folderId: existingChat.folderId || chatFolderId,
            messages: [...existingChat.messages, message],
            updatedAt: now,
          }
        : {
            id: chatId,
            folderId: chatFolderId,
            title: fallbackTitle,
            renamed: false,
            messages: [message],
            createdAt: now,
            updatedAt: now,
          };

      return [
        nextChat,
        ...currentChats.filter((chat) => chat.id !== chatId),
      ].slice(0, 20);
    });
    setActiveChatId(chatId);

    if (availableModels.length === 0) {
      return;
    }

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt,
          models: availableModels,
          mode,
          attachments: [...folderContext.attachments, ...messageAttachments],
          conversationContext,
          apiKeys: { openrouter: openRouterKey },
        }),
      });

      const responseText = await res.text();
      const data = responseText ? (JSON.parse(responseText) as ChatResponse) : {};

      if (!res.ok) {
        throw new Error(data.error || `Request failed with status ${res.status}`);
      }

      updateMessage(chatId, messageId, {
        results: [...unavailableResults, ...(data.results || [])],
        loading: false,
      });
    } catch (error) {
      const messageText = error instanceof Error ? error.message : "Something went wrong";
      updateMessage(chatId, messageId, {
        error: messageText,
        loading: false,
      });
    } finally {
      setLoading(false);
    }
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && !isComposing) {
      event.preventDefault();
      void sendMessage([selectedModel], "single");
    }
  }

  function updateScrollButton() {
    const scrollElement = messageScrollRef.current;

    if (!scrollElement) {
      return;
    }

    const distanceFromBottom =
      scrollElement.scrollHeight - scrollElement.scrollTop - scrollElement.clientHeight;
    setShowScrollButton(distanceFromBottom > 180);
  }

  function scrollToBottom() {
    messageScrollRef.current?.scrollTo({
      top: messageScrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }

  return (
    <main className="h-screen w-screen min-h-0 overflow-hidden bg-[var(--app-bg)] text-[var(--app-text)] antialiased" onClick={() => {
      setPinMenu(null);
      setPinWarning(null);
      setModelPickerOpen(false);
    }}>
      <div className="flex h-full w-full min-h-0 min-w-0 overflow-hidden">
        {sidebarOpen && (
          <button
            className="fixed inset-0 z-30 bg-black/50 lg:hidden"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
          />
        )}

        <aside
          className={`fixed inset-y-0 left-0 z-40 h-screen w-[min(86vw,320px)] shrink-0 overflow-y-auto border-r border-[var(--app-border)] bg-[var(--app-sidebar)] px-3 py-4 transition-[width,transform] duration-200 lg:static lg:z-auto lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0" : "-translate-x-full"
          } ${sidebarCollapsed ? "lg:w-20" : "lg:w-80"}`}
        >
          <div className={`mb-3 flex items-center gap-3 px-2 ${sidebarCollapsed ? "justify-center lg:px-0" : "justify-between"}`}>
            <div className={sidebarCollapsed ? "hidden" : ""}>
              <p className="text-sm font-semibold tracking-tight text-[var(--app-text)]">Model Compare</p>
              <p className="mt-0.5 text-xs text-[var(--app-muted)]">Compare answers, keep notes.</p>
            </div>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((current) => !current)}
              className="hidden h-9 w-9 items-center justify-center rounded-full text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)] lg:inline-flex"
              title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>

          <button
            onClick={startNewChat}
            title="New Chat"
            className={`mb-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] text-sm font-medium text-[var(--app-text)] shadow-sm transition hover:bg-[var(--app-soft-hover)] ${
              sidebarCollapsed ? "lg:h-11 lg:px-0 lg:py-0" : "px-4 py-3"
            }`}
          >
            <Plus className="h-4 w-4" />
            <span className={sidebarCollapsed ? "lg:hidden" : ""}>New Chat</span>
          </button>

          <input
            ref={libraryFileInputRef}
            type="file"
            multiple
            accept=".png,.jpg,.jpeg,.webp,.txt,.md,.csv,.pdf,image/png,image/jpeg,image/webp,text/plain,text/markdown,text/csv,application/pdf"
            className="hidden"
            onChange={(event) => {
              if (event.target.files) {
                void addLibraryFiles(event.target.files);
                event.target.value = "";
              }
            }}
          />

          <div className={sidebarCollapsed ? "mb-4 hidden space-y-2 lg:block" : "hidden"}>
            <div className="my-3 border-t border-[var(--app-border)]" />
            {activeFolderChats.slice(0, 8).map((chat) => (
              <button
                key={chat.id}
                type="button"
                title={chat.title}
                aria-label={chat.title}
                onClick={() => selectChat(chat.id)}
                className={`flex h-11 w-full items-center justify-center rounded-2xl text-sm font-semibold transition ${
                  activeChatId === chat.id
                    ? "bg-[var(--app-panel)] text-[var(--app-text)] shadow-sm"
                    : "text-[var(--app-muted)] hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                }`}
              >
                {chat.title.trim().slice(0, 1).toUpperCase() || "C"}
              </button>
            ))}
          </div>

          <div className={`space-y-1.5 ${sidebarCollapsed ? "lg:hidden" : ""}`}>
            <div className="mb-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-soft)] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
                  Folders
                </p>
                <button
                  type="button"
                  onClick={createFolder}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                  title="Create folder"
                  aria-label="Create folder"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="space-y-1">
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    className={`group flex items-center gap-1 rounded-xl px-2 py-1.5 text-sm transition ${
                      activeFolderId === folder.id
                        ? "bg-[var(--app-panel)] text-[var(--app-text)]"
                        : "text-[var(--app-muted)] hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                    }`}
                  >
                    {editingFolderId === folder.id ? (
                      <input
                        value={editingFolderName}
                        autoFocus
                        onChange={(event) => setEditingFolderName(event.target.value)}
                        onBlur={() => saveRenameFolder(folder.id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            saveRenameFolder(folder.id);
                          }

                          if (event.key === "Escape") {
                            event.preventDefault();
                            setEditingFolderId("");
                            setEditingFolderName("");
                          }
                        }}
                        className="min-w-0 flex-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2 py-1 text-xs text-[var(--app-text)] outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => selectFolder(folder.id)}
                        className="min-w-0 flex-1 truncate text-left"
                      >
                        {folder.name}
                      </button>
                    )}
                    {editingFolderId !== folder.id && (
                      <>
                        <button
                          type="button"
                          onClick={() => startRenameFolder(folder)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-lg opacity-70 transition hover:bg-[var(--app-soft-hover)] group-hover:opacity-100"
                          title="Rename folder"
                          aria-label="Rename folder"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteFolder(folder.id)}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-red-500 opacity-70 transition hover:bg-red-500/10 group-hover:opacity-100"
                          title="Delete folder"
                          aria-label="Delete folder"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="mb-4 rounded-2xl border border-[var(--app-border)] bg-[var(--app-soft)] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setFilesPanelOpen((current) => !current)}
                  className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)] transition hover:text-[var(--app-text)]"
                >
                  Files · {activeFolderFiles.length}
                </button>
                <button
                  type="button"
                  onClick={() => libraryFileInputRef.current?.click()}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                  title="Upload files to folder"
                  aria-label="Upload files to folder"
                >
                  <Paperclip className="h-3.5 w-3.5" />
                </button>
              </div>
              {filesPanelOpen && (
                <div className="space-y-2">
                  {activeFolderFiles.length === 0 && (
                    <p className="rounded-xl border border-dashed border-[var(--app-border)] p-3 text-xs leading-5 text-[var(--app-muted)]">
                      Upload PDFs, text files, or images into {activeFolder?.name || DEFAULT_FOLDER_NAME}.
                    </p>
                  )}
                  {activeFolderFiles.map((file) => (
                    <LibraryFileCard
                      key={file.id}
                      file={file}
                      folders={folders}
                      onToggle={() => toggleLibraryFileContext(file.id)}
                      onMove={(folderId) => moveLibraryFile(file.id, folderId)}
                      onDelete={() => deleteLibraryFile(file.id)}
                    />
                  ))}
                </div>
              )}
            </div>

            {activeFolderChats.length === 0 && (
              <p className="rounded-2xl border border-dashed border-[var(--app-border)] p-4 text-sm leading-6 text-[var(--app-muted)]">
                Conversations in {activeFolder?.name || DEFAULT_FOLDER_NAME} will appear here.
              </p>
            )}

            {activeFolderChats.map((chat) => (
              <div
                key={chat.id}
                className={`group w-full rounded-2xl border px-3 py-2.5 text-left text-sm transition ${
                  activeChatId === chat.id
                    ? "border-transparent bg-[var(--app-panel)] text-[var(--app-text)] shadow-sm"
                    : "border-transparent bg-transparent text-[var(--app-muted)] hover:bg-[var(--app-soft)] hover:text-[var(--app-text)]"
                }`}
              >
                <div className="flex items-start gap-2">
                  {editingChatId === chat.id ? (
                    <input
                      value={editingChatTitle}
                      autoFocus
                      onChange={(event) => setEditingChatTitle(event.target.value)}
                      onBlur={() => saveRenameChat(chat.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          saveRenameChat(chat.id);
                        }

                        if (event.key === "Escape") {
                          event.preventDefault();
                          cancelRenameChat();
                        }
                      }}
                      className="min-w-0 flex-1 rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-1.5 text-sm font-medium text-[var(--app-text)] outline-none transition focus:border-blue-400/60"
                      aria-label="Rename chat"
                    />
                  ) : (
                    <button
                      onClick={() => selectChat(chat.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block truncate font-medium">{chat.title}</span>
                      <span className="mt-1 block text-xs text-[var(--app-muted)]">
                        {chat.messages.length}{" "}
                        {chat.messages.length === 1 ? "message" : "messages"}
                      </span>
                    </button>
                  )}

                  {editingChatId !== chat.id && (
                    <button
                      onClick={() => startRenameChat(chat)}
                      title="Rename conversation"
                      aria-label="Rename conversation"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--app-muted)] opacity-100 transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)] sm:opacity-0 sm:group-hover:opacity-100"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}

                  <button
                    onClick={() => deleteChat(chat.id)}
                    title="Delete conversation"
                    aria-label="Delete conversation"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--app-muted)] opacity-100 transition hover:bg-red-500/10 hover:text-red-500 sm:opacity-0 sm:group-hover:opacity-100 dark:hover:text-red-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </aside>

        <section className="relative flex h-screen min-w-0 min-h-0 flex-1 flex-col overflow-hidden">
          <div className="shrink-0 border-b border-[var(--app-border)] bg-[var(--app-bg)]/90 px-4 py-3 backdrop-blur-xl sm:px-8">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--app-border)] bg-[var(--app-soft)] text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)] lg:hidden"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open sidebar"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--app-muted)]">
                    AI response lab
                  </p>
                  <h1 className="mt-0.5 truncate text-lg font-semibold tracking-tight text-[var(--app-text)] sm:text-xl">
                    {activeChat?.title || "New comparison chat"}
                  </h1>
                  <p className="mt-1 text-xs text-[var(--app-muted)]">
                    Context: {activeFolder?.name || DEFAULT_FOLDER_NAME} · Using {activeContextFiles.length}{" "}
                    {activeContextFiles.length === 1 ? "file" : "files"}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--app-border)] bg-[var(--app-soft)] text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                  onClick={() => setSettingsOpen((current) => !current)}
                  aria-label="Open settings"
                  title="Settings"
                >
                  <Settings2 className="h-5 w-5" />
                </button>

              </div>
            </div>
          </div>

          <div
            ref={messageScrollRef}
            onScroll={updateScrollButton}
            className="min-h-0 flex-1 overflow-y-auto px-4 pb-8 pt-8 sm:px-8"
          >
            <div className="mx-auto max-w-5xl space-y-10">
              {reviewPinsOpen && (
                <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] p-6 shadow-2xl shadow-black/10 dark:shadow-black/30">
                  <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="text-sm font-medium text-blue-300">Review mode</p>
                      <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--app-text)]">
                        Pinned Notes
                      </h2>
                      <p className="mt-2 text-sm text-[var(--app-muted)]">
                        Review the best explanations, equations, and code snippets from your model comparisons.
                      </p>
                    </div>
                    <button
                      onClick={() => setReviewPinsOpen(false)}
                      className="inline-flex items-center gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-soft)] px-4 py-2 text-sm text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                    >
                      <X className="h-4 w-4" />
                      Close
                    </button>
                  </div>

                  <div className="space-y-4">
                    {pins.length === 0 && (
                      <p className="rounded-xl border border-dashed border-[var(--app-border)] p-5 text-sm text-[var(--app-muted)]">
                        No pinned notes yet.
                      </p>
                    )}

                    {Object.entries(groupedPins).map(([question, questionPins]) => (
                      <section key={question} className="rounded-xl border border-[var(--app-border)] bg-[var(--app-panel-muted)] p-5">
                        <h3 className="text-sm font-semibold text-[var(--app-text)]">Question</h3>
                        <p className="mt-2 text-sm text-[var(--app-muted)]">{question}</p>

                        <div className="mt-5 space-y-3">
                          {questionPins.map((pin) => (
                            <article key={pin.id} className="rounded-lg border border-[var(--app-border)] bg-[var(--app-panel)] p-4">
                              <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                                <div>
                                  <p className="text-sm font-semibold text-blue-200">{getModelName(pin.model)}</p>
                                  <p className="mt-1 text-xs text-[var(--app-muted)]">
                                    {new Date(pin.createdAt).toLocaleString()}
                                  </p>
                                </div>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => jumpToPinnedResponse(pin)}
                                    title="Jump to original response"
                                    aria-label="Jump to original response"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-blue-500 transition hover:bg-blue-500/10 dark:text-blue-300"
                                  >
                                    <Crosshair className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => removePin(pin.id)}
                                    title="Unpin"
                                    aria-label="Unpin"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-full text-red-500 transition hover:bg-red-500/10"
                                  >
                                    <PinOff className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                              <div className="max-h-80 overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-[var(--app-text)]">
                                <ModelResponse content={pin.text} />
                              </div>
                            </article>
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                </div>
              )}

              {!activeChat && (
                <div className="flex min-h-[58vh] items-center justify-center text-center">
                  <div className="w-full max-w-3xl">
                    {!canRunModels && (
                      <div className="mx-auto mb-8 max-w-2xl rounded-[1.5rem] border border-[var(--app-border)] bg-[var(--app-panel)] p-6 text-left shadow-sm">
                        <p className="text-sm font-semibold text-[var(--app-text)]">
                          Connect OpenRouter to start
                        </p>
                        <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">
                          Bring your own OpenRouter API key to use GPT, Claude, Gemini, Grok,
                          DeepSeek and more. Model usage is billed to your OpenRouter account.
                        </p>
                        <div className="mt-4 flex flex-wrap gap-2">
                          <a
                            href="https://openrouter.ai/settings/keys"
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-full bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-400"
                          >
                            Get OpenRouter API Key
                          </a>
                          <button
                            type="button"
                            onClick={() => setSettingsOpen(true)}
                            className="rounded-full border border-[var(--app-border)] bg-[var(--app-soft)] px-4 py-2 text-sm font-medium text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                          >
                            Add key in Settings
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] shadow-sm">
                      <Columns3 className="h-5 w-5 text-blue-500" />
                    </div>
                    <p className="text-sm font-medium text-[var(--app-muted)]">Start a new chat</p>
                    <h2 className="mt-3 text-4xl font-semibold tracking-tight text-[var(--app-text)] sm:text-5xl">
                      Ask anything.
                    </h2>
                    <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-[var(--app-muted)]">
                      Compare GPT, Claude, and Gemini in one calm workspace. Upload files, save useful snippets, and keep the best answers close.
                    </p>
                    <div className="mx-auto mt-8 grid max-w-2xl gap-3 text-left sm:grid-cols-3">
                      {[
                        "Explain this concept simply",
                        "Compare approaches for my project",
                        "Turn my notes into a study guide",
                      ].map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => setInput(suggestion)}
                          className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] p-4 text-sm leading-5 text-[var(--app-muted)] shadow-sm transition hover:-translate-y-0.5 hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                        >
                          {suggestion}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeChat?.messages.map((message) => (
                <div key={message.id} className="space-y-5">
                  <div className="flex justify-end">
                    <div className="max-w-3xl rounded-[1.4rem] rounded-tr-md bg-[var(--app-user)] px-5 py-3.5 text-sm leading-6 text-[var(--app-user-text)] shadow-lg shadow-blue-950/15">
                      {message.prompt && <p className="whitespace-pre-wrap break-words">{message.prompt}</p>}
                      {message.attachments && message.attachments.length > 0 && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {message.attachments.map((attachment) => (
                            <div key={attachment.id} className="rounded-xl bg-white/15 p-2">
                              {attachment.kind === "image" && attachment.dataUrl ? (
                                <div className="flex items-center gap-2">
                                  <Image
                                    src={attachment.dataUrl}
                                    alt={attachment.name}
                                    width={56}
                                    height={56}
                                    unoptimized
                                    className="h-14 w-14 rounded-lg object-cover"
                                  />
                                  <div className="min-w-0">
                                    <p className="truncate font-medium">{attachment.name}</p>
                                    <p className="text-xs opacity-80">{formatFileSize(attachment.size)}</p>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2">
                                  <FileText className="h-4 w-4 shrink-0" />
                                  <div className="min-w-0">
                                    <p className="truncate font-medium">{attachment.name}</p>
                                    <p className="text-xs opacity-80">
                                      {getAttachmentDescription(attachment)}
                                    </p>
                                  </div>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {message.loading && (
                    <div className="max-w-3xl rounded-[1.4rem] bg-[var(--app-panel)] p-5 text-sm text-[var(--app-muted)] shadow-sm">
                      Running {message.mode === "compare" ? "selected models" : getModelName(selectedModel)}...
                    </div>
                  )}

                  {message.error && (
                    <div className="max-w-3xl rounded-[1.4rem] border border-red-500/20 bg-red-500/10 p-5 text-sm text-red-700 dark:text-red-200">
                      {message.error}
                    </div>
                  )}

                  {message.results.length > 0 && (
                    <div className={message.mode === "compare" ? "grid gap-4 xl:grid-cols-3" : "max-w-3xl"}>
                      {message.results.map((result) => (
                        <div
                          id={getResponseId(activeChat.id, message.id, result.model)}
                          key={result.model}
                          className={`group/response flex min-h-52 flex-col rounded-[1.4rem] border bg-[var(--app-panel)] p-5 shadow-sm transition hover:shadow-lg hover:shadow-black/5 dark:hover:shadow-black/20 ${
                            highlightedResponseId === getResponseId(activeChat.id, message.id, result.model)
                              ? "border-blue-400/60 ring-4 ring-blue-400/20"
                              : message.bestModel === result.model
                              ? "border-emerald-400/45 ring-4 ring-emerald-400/10"
                              : "border-transparent ring-1 ring-[var(--app-border)]"
                          }`}
                        >
                          <div className="mb-4 flex items-start justify-between gap-3">
                            <div>
                              <h2 className="text-sm font-semibold tracking-tight text-[var(--app-text)]">
                                {getModelName(result.model)}
                              </h2>
                              <p className="mt-1 truncate text-xs text-[var(--app-muted)]">{result.model}</p>
                              {message.bestModel === result.model && (
                                <p className="mt-2 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                                  Selected as Best Answer
                                </p>
                              )}
                            </div>

                            <IconButton
                              label={
                                message.bestModel === result.model
                                  ? "Selected as Best Answer"
                                  : "Mark as Best Answer"
                              }
                              onClick={() => voteBestAnswer(activeChat.id, message.id, result.model)}
                              active={message.bestModel === result.model}
                            >
                              <ThumbsUp className="h-4 w-4" />
                            </IconButton>
                          </div>

                          <div
                            className={`flex-1 break-words text-[15px] ${
                              result.output?.startsWith("Error:")
                                ? "rounded-2xl border border-red-500/20 bg-red-500/10 p-3 text-red-700 dark:text-red-200"
                                : "text-[var(--app-text)]"
                            }`}
                            onContextMenu={(event) =>
                              handleResponseContextMenu(event, {
                                chatId: activeChat.id,
                                messageId: message.id,
                                model: result.model,
                                prompt: message.prompt,
                              })
                            }
                          >
                            <ModelResponse content={result.output} />
                          </div>

                          <div className="mt-5 flex items-center gap-1 opacity-100 transition sm:opacity-0 sm:group-hover/response:opacity-100">
                            <IconButton
                              label={
                                copiedResponse === `${message.id}:${result.model}`
                                  ? "Copied"
                                  : "Copy response"
                              }
                              onClick={() => copyResponse(message.id, result.model, result.output)}
                            >
                              {copiedResponse === `${message.id}:${result.model}` ? (
                                <Check className="h-4 w-4" />
                              ) : (
                                <Clipboard className="h-4 w-4" />
                              )}
                            </IconButton>

                            <IconButton
                              label="Select text, then right-click to pin selected text"
                              onClick={() => undefined}
                            >
                              <Pin className="h-4 w-4" />
                            </IconButton>

                            <IconButton
                              label={
                                message.comparing
                                  ? "Comparing..."
                                  : getMissingSelectedModelIds(message, compareModelIds).length === 0
                                    ? "Selected models compared"
                                    : "Compare more responses"
                              }
                              onClick={() => compareMoreResponses(activeChat.id, message)}
                              disabled={
                                !canRunModels ||
                                message.comparing ||
                                getMissingSelectedModelIds(message, compareModelIds).length === 0
                              }
                            >
                              <Columns3 className="h-4 w-4" />
                            </IconButton>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {showScrollButton && (
            <button
              type="button"
              onClick={scrollToBottom}
              className="absolute bottom-36 right-1/2 z-20 inline-flex h-10 w-10 translate-x-1/2 items-center justify-center rounded-full border border-[var(--app-border)] bg-[var(--app-panel)] text-[var(--app-muted)] shadow-xl shadow-black/10 transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)] dark:shadow-black/40 sm:right-8 sm:translate-x-0"
              title="Scroll to latest message"
              aria-label="Scroll to latest message"
            >
              <ArrowDown className="h-5 w-5" />
            </button>
          )}

          <div className="shrink-0 bg-gradient-to-t from-[var(--app-bg)] via-[var(--app-bg)]/95 to-transparent px-3 pb-4 pt-6 backdrop-blur sm:px-6">
            <div
              className="mx-auto max-w-4xl rounded-[1.75rem] border border-[var(--app-border)] bg-[var(--app-panel)] p-2.5 shadow-2xl shadow-black/10 transition dark:shadow-black/35"
              onDragOver={(event) => {
                event.preventDefault();
              }}
              onDrop={(event) => {
                event.preventDefault();
                void addFiles(event.dataTransfer.files);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".png,.jpg,.jpeg,.webp,.txt,.md,.csv,.pdf,image/png,image/jpeg,image/webp,text/plain,text/markdown,text/csv,application/pdf"
                className="hidden"
                onChange={(event) => {
                  if (event.target.files) {
                    void addFiles(event.target.files);
                    event.target.value = "";
                  }
                }}
              />

              {attachments.length > 0 && (
                <div className="mb-2 grid gap-2 px-1 sm:grid-cols-2">
                  {attachments.map((attachment) => (
                    <AttachmentPreview
                      key={attachment.id}
                      attachment={attachment}
                      onRemove={() => removeAttachment(attachment.id)}
                    />
                  ))}
                </div>
              )}

              <div className="flex items-end gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mb-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                  title="Attach files"
                  aria-label="Attach files"
                >
                  <Paperclip className="h-5 w-5" />
                </button>

                <textarea
                  className="max-h-40 min-h-12 w-full resize-none bg-transparent px-2 py-3 text-base leading-6 text-[var(--app-text)] outline-none placeholder:text-[var(--app-muted)]"
                  placeholder="Message GPT, Claude, and Gemini... Drop files here."
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleInputKeyDown}
                  onCompositionStart={() => setIsComposing(true)}
                  onCompositionEnd={() => setIsComposing(false)}
                  rows={2}
                />
                <button
                  type="button"
                  onClick={() => sendMessage(compareModelIds, "compare")}
                  disabled={!canRunModels || loading || (!input.trim() && attachments.length === 0) || compareModelIds.length === 0}
                  className="mb-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)] disabled:cursor-not-allowed disabled:opacity-40"
                  title="Compare selected models"
                  aria-label="Compare selected models"
                >
                  <Columns3 className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => sendMessage([selectedModel], "single")}
                  disabled={!canRunModels || loading || (!input.trim() && attachments.length === 0)}
                  className="mb-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--app-inverse)] text-[var(--app-inverse-text)] transition opacity-95 hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-40"
                  title="Send"
                  aria-label="Send"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>

              {getImageSupportWarning([selectedModel]) && (
                <p className="mt-2 flex items-center gap-2 px-3 text-xs text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  {getImageSupportWarning([selectedModel])}
                </p>
              )}

              {getImageSupportWarning(compareModelIds) && (
                <p className="mt-2 flex items-center gap-2 px-3 text-xs text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  Some selected comparison models may not support image input.
                </p>
              )}

              {!canRunModels && (
                <p className="mt-2 flex items-center gap-2 px-3 text-xs text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  Please connect your OpenRouter API key to use models.
                </p>
              )}

              <p className="mt-2 px-3 text-xs text-[var(--app-muted)]">
                Model usage is billed to your OpenRouter account.
              </p>

              {activeChat && activeChat.messages.length > 0 && (
                <p
                  className="mt-1 px-3 text-xs text-[var(--app-muted)]"
                  title="Follow-up questions include recent messages, selected model responses, and recent file excerpts from this chat only."
                >
                  Memory: using recent chat context
                </p>
              )}

              {fileContextWarning && (
                <p className="mt-1 flex items-center gap-2 px-3 text-xs text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  {fileContextWarning}
                </p>
              )}

              {(singleModelIsExpensive || selectedExpensiveModels.length > 0) && (
                <p className="mt-2 flex items-center gap-2 px-3 text-xs text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  Premium models may use more credits.
                </p>
              )}

              {compareModelIds.length > 3 && (
                <p className="mt-2 flex items-center gap-2 px-3 text-xs text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4" />
                  Comparing many models may cost more.
                </p>
              )}

              <div className="relative mt-1 flex flex-col gap-2 border-t border-[var(--app-border)] px-1 pt-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setModelPickerOpen((current) => !current);
                    }}
                    className="inline-flex items-center justify-between gap-3 rounded-full border border-transparent bg-[var(--app-soft)] px-4 py-2.5 text-sm text-[var(--app-text)] transition hover:bg-[var(--app-soft-hover)]"
                  >
                    <span className="flex items-center gap-2">
                      <Columns3 className="h-4 w-4 text-[var(--app-muted)]" />
                      {compareSummary}
                    </span>
                    <span className="flex items-center gap-1">
                      {selectedCompareModels.slice(0, 3).map((model) => (
                        <span
                          key={model.id}
                          className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--app-panel)] text-[10px] font-semibold text-[var(--app-muted)]"
                          title={model.provider}
                        >
                          {getProviderBadge(model)}
                        </span>
                      ))}
                      <ChevronDown className="h-4 w-4 text-[var(--app-muted)]" />
                    </span>
                  </button>

                <select
                  className="rounded-full border border-transparent bg-[var(--app-soft)] px-4 py-2.5 text-sm text-[var(--app-text)] outline-none transition hover:bg-[var(--app-soft-hover)] focus:border-blue-400/60 focus:ring-4 focus:ring-blue-500/10"
                  value={selectedModel}
                  onChange={(event) => setSelectedModel(event.target.value)}
                >
                  {MODEL_CATEGORIES.map((category) => (
                    <optgroup key={category} label={category}>
                      {AVAILABLE_MODELS.filter((model) => model.category === category).map((model) => (
                        <option
                          key={model.id}
                          value={model.id}
                          disabled={!canRunModels}
                        >
                          {model.name} · {model.provider} · {model.cost}
                          {!canRunModels ? " · API key required" : ""}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {selectedSingleModel && (
                  <div className="flex flex-wrap gap-1.5 px-1">
                    {Array.from(
                      new Set((selectedSingleModel.tags ?? []).filter(Boolean))
                    ).map((tag) => (
                      <span
                        key={`${selectedSingleModel.id}-${tag}`}
                        className="rounded-full bg-[var(--app-soft)] px-2 py-1 text-[11px] font-medium text-[var(--app-muted)]"
                      >
                        {tag}
                      </span>
                    ))}
                    <span
                      className={`rounded-full px-2 py-1 text-[11px] font-medium ${
                        selectedSingleModel.cost === "Expensive"
                          ? "bg-amber-400/15 text-amber-700 dark:text-amber-300"
                          : selectedSingleModel.cost === "Cheap"
                            ? "bg-emerald-400/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-[var(--app-soft)] text-[var(--app-muted)]"
                      }`}
                    >
                      {selectedSingleModel.cost}
                    </span>
                  </div>
                )}
                </div>
                {modelPickerOpen && (
                  <div
                    className="absolute bottom-full left-0 z-30 mb-3 max-h-[min(70vh,34rem)] w-[min(calc(100vw-2rem),42rem)] overflow-y-auto rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] p-4 shadow-2xl shadow-black/20 dark:shadow-black/50"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[var(--app-text)]">Compare models</p>
                        <p className="mt-1 text-xs text-[var(--app-muted)]">
                          Select the models used by Compare and Compare more.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setModelPickerOpen(false)}
                        className="rounded-full p-1 text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                        aria-label="Close model picker"
                        title="Close"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-4">
                      {MODEL_CATEGORIES.map((category) => {
                        const categoryModels = AVAILABLE_MODELS.filter(
                          (model) => model.category === category
                        );

                        return (
                          <div key={category}>
                            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)]">
                              {category}
                            </p>
                            <div className="grid gap-2 sm:grid-cols-2">
                              {categoryModels.map((model) => {
                                const unavailableMessage = getModelUnavailableMessage();

                                return (
                                <label
                                  key={model.id}
                                  title={unavailableMessage || undefined}
                                  className={`flex items-start gap-3 rounded-2xl border p-3 text-sm transition ${
                                    unavailableMessage
                                      ? "cursor-not-allowed border-[var(--app-border)] bg-[var(--app-soft)] text-[var(--app-muted)] opacity-60"
                                      : compareModelIds.includes(model.id)
                                        ? "cursor-pointer border-blue-400/30 bg-blue-400/10 text-[var(--app-text)]"
                                        : "cursor-pointer border-[var(--app-border)] bg-[var(--app-soft)] text-[var(--app-muted)] hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={compareModelIds.includes(model.id)}
                                    onChange={() => toggleCompareModel(model.id)}
                                    disabled={Boolean(unavailableMessage)}
                                    className="mt-1 h-4 w-4 accent-blue-500"
                                  />
                                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--app-panel)] text-xs font-semibold text-[var(--app-muted)]">
                                    {getProviderBadge(model)}
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block font-medium">{model.name}</span>
                                    <span className="mt-0.5 block text-xs text-[var(--app-muted)]">
                                      {unavailableMessage || model.provider}
                                    </span>
                                    <span className="mt-2 flex flex-wrap gap-1.5">
                                      {Array.from(
                                        new Set(
                                          [model.cost, ...(model.tags ?? []).slice(0, 2)].filter(Boolean)
                                        )
                                      ).map((tag) => (
                                          <span
                                            key={`${model.id}-${tag}`}
                                            className={`rounded-full px-2 py-0.5 text-[10px] ${
                                              tag === "Expensive" || tag === "Premium"
                                                ? "bg-amber-400/15 text-amber-700 dark:text-amber-300"
                                                : tag === "Cheap" || tag === "Fast"
                                                  ? "bg-emerald-400/15 text-emerald-700 dark:text-emerald-300"
                                                  : "bg-[var(--app-panel)] text-[var(--app-muted)]"
                                            }`}
                                          >
                                            {tag}
                                          </span>
                                        ))}
                                    </span>
                                  </span>
                                </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        <aside
          className={`hidden h-screen shrink-0 overflow-hidden border-l border-[var(--app-border)] bg-[var(--app-sidebar)] transition-[width] duration-200 lg:flex ${
            pinSidebarOpen ? "w-96" : "w-16"
          }`}
        >
          {pinSidebarOpen ? (
            <div className="flex min-h-0 w-full flex-col">
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--app-border)] px-4 py-4">
                <div>
                  <p className="text-sm font-semibold text-[var(--app-text)]">Pinned Notes</p>
                  <p className="mt-1 text-xs text-[var(--app-muted)]">
                    {currentChatPins.length} in this chat · {pins.length} total
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={generateNotesFromPins}
                    disabled={!canRunModels || currentChatPins.length === 0 || generatingNotes}
                    className="rounded-full border border-blue-400/30 bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-600 transition hover:bg-blue-500/15 disabled:cursor-not-allowed disabled:opacity-50 dark:text-blue-200"
                    title="Generate structured study notes from this chat's pins"
                  >
                    {generatingNotes ? "Generating..." : "Generate Notes"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewPinsOpen(true)}
                    className="rounded-full border border-[var(--app-border)] bg-[var(--app-soft)] px-3 py-1.5 text-xs font-medium text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                  >
                    Review
                  </button>
                  <button
                    type="button"
                    onClick={togglePinSidebar}
                    title="Collapse pins"
                    aria-label="Collapse pins"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                  >
                    <Pin className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
                {notesError && (
                  <p className="rounded-2xl border border-amber-400/20 bg-amber-400/10 p-3 text-xs leading-5 text-amber-700 dark:text-amber-200">
                    {notesError}
                  </p>
                )}

                {currentChatPins.length === 0 && (
                  <p className="rounded-2xl border border-dashed border-[var(--app-border)] p-4 text-sm leading-6 text-[var(--app-muted)]">
                    Select text in a response from this chat, right-click, and save it as a pin.
                  </p>
                )}

                {currentChatPins.map((pin) => {
                  const isExpanded = expandedPinId === pin.id;

                  return (
                    <article
                      key={pin.id}
                      className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] p-4 shadow-sm"
                    >
                      <div className="mb-3 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-blue-600 dark:text-blue-200">
                            {getModelName(pin.model)}
                          </p>
                          <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--app-muted)]">
                            {pin.prompt}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => jumpToPinnedResponse(pin)}
                            title="Jump to original response"
                            aria-label="Jump to original response"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-blue-500 transition hover:bg-blue-500/10 dark:text-blue-300"
                          >
                            <Crosshair className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removePin(pin.id)}
                            title="Unpin"
                            aria-label="Unpin"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-red-500 transition hover:bg-red-500/10"
                          >
                            <PinOff className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div
                        className={`overflow-hidden text-sm text-[var(--app-text)] ${
                          isExpanded ? "max-h-none" : "max-h-40"
                        }`}
                      >
                        <ModelResponse content={pin.text} />
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedPinId(isExpanded ? "" : pin.id)}
                        className="mt-3 text-xs font-medium text-[var(--app-muted)] transition hover:text-[var(--app-text)]"
                      >
                        {isExpanded ? "Collapse" : "Expand"}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex w-full flex-col items-center gap-3 px-2 py-4">
              <button
                type="button"
                onClick={togglePinSidebar}
                title="Open pinned notes"
                aria-label="Open pinned notes"
                className="relative inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] text-[var(--app-muted)] shadow-sm transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
              >
                <Pin className="h-4 w-4" />
                {pins.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-500 px-1 text-[10px] font-semibold text-white">
                    {pins.length}
                  </span>
                )}
              </button>
            </div>
          )}
        </aside>
      </div>

      {settingsOpen && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[900] bg-black/45 backdrop-blur-sm"
            aria-label="Close settings"
            onClick={() => setSettingsOpen(false)}
          />
          <div
            className="fixed right-4 top-20 z-[1000] isolate max-h-[calc(100vh-6rem)] w-[min(calc(100vw-2rem),52rem)] overflow-y-auto rounded-[1.4rem] border border-[var(--app-border)] bg-[var(--app-panel)] p-5 text-sm shadow-2xl shadow-black/25 sm:right-8 dark:shadow-black/60"
            role="dialog"
            aria-modal="true"
            aria-label="Settings"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5">
              <p className="text-lg font-semibold tracking-tight text-[var(--app-text)]">Settings</p>
              <p className="mt-1 text-xs text-[var(--app-muted)]">
                Personalize your workspace.
              </p>
            </div>

            <div className="border-t border-[var(--app-border)] pt-4">
              <p className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-[var(--app-muted)]">
                Theme
              </p>
              <div className="space-y-2">
                {(["light", "dark", "system"] as ThemeMode[]).map((themeMode) => (
                  <button
                    key={themeMode}
                    onClick={() => changeTheme(themeMode)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left capitalize text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                  >
                    <span
                      className={`h-3 w-3 rounded-full border ${
                        theme === themeMode
                          ? "border-blue-400 bg-blue-400"
                          : "border-[var(--app-border)]"
                      }`}
                    />
                    {themeMode}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 border-t border-[var(--app-border)] pt-5">
              <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--app-muted)]">
                    OpenRouter API Key
                  </p>
                  <p className="mt-2 max-w-2xl text-xs leading-5 text-[var(--app-muted)]">
                    Bring your own OpenRouter key to use GPT, Claude, Gemini, Grok, DeepSeek,
                    Llama, Mistral, Qwen, and more. Your OpenRouter API key is stored locally in
                    this browser for this MVP. Use a spending limit on your OpenRouter key.
                  </p>
                  {hasDevFallback && (
                    <p className="mt-2 text-xs text-blue-600 dark:text-blue-300">
                      Local development fallback is active: the server OpenRouter key can be used
                      until you save a browser key.
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--app-border)] bg-[var(--app-soft)] p-4">
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[var(--app-text)]">OpenRouter</p>
                    <p className="mt-1 text-xs leading-5 text-[var(--app-muted)]">
                      One key routes all OpenRouter-compatible models in this workspace.
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${
                      hasOpenRouterKey
                        ? "bg-emerald-400/15 text-emerald-700 dark:text-emerald-300"
                        : "bg-[var(--app-panel)] text-[var(--app-muted)]"
                    }`}
                  >
                    {hasOpenRouterKey ? "Connected" : "Not connected"}
                  </span>
                </div>

                {hasOpenRouterKey && (
                  <p className="mb-2 text-xs text-[var(--app-muted)]">
                    Saved key: <span className="font-mono">{maskApiKey(openRouterKey)}</span>
                  </p>
                )}

                <input
                  type="password"
                  value={openRouterKeyDraft}
                  placeholder={hasOpenRouterKey ? "Replace saved OpenRouter key" : "Paste OpenRouter API key"}
                  onChange={(event) => setOpenRouterKeyDraft(event.target.value)}
                  className="w-full rounded-xl border border-[var(--app-border)] bg-[var(--app-panel)] px-3 py-2 text-sm text-[var(--app-text)] outline-none transition placeholder:text-[var(--app-muted)] focus:border-blue-400/60 focus:ring-4 focus:ring-blue-500/10"
                />

                {apiTestResult && (
                  <p className="mt-2 line-clamp-2 text-xs text-[var(--app-muted)]">
                    {apiTestResult}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={saveUserOpenRouterKey}
                    disabled={!openRouterKeyDraft.trim()}
                    className="rounded-full bg-blue-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Save key
                  </button>
                  <button
                    type="button"
                    onClick={testOpenRouterConnection}
                    disabled={testingApiKey}
                    className="rounded-full border border-[var(--app-border)] bg-[var(--app-panel)] px-3 py-1.5 text-xs font-medium text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {testingApiKey ? "Testing..." : "Test connection"}
                  </button>
                  <button
                    type="button"
                    onClick={removeUserOpenRouterKey}
                    disabled={!hasOpenRouterKey}
                    className="rounded-full border border-red-400/20 bg-red-400/10 px-3 py-1.5 text-xs font-medium text-red-500 transition hover:bg-red-400/15 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Remove key
                  </button>
                  <a
                    href="https://openrouter.ai/settings/keys"
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-[var(--app-border)] bg-[var(--app-panel)] px-3 py-1.5 text-xs font-medium text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                  >
                    Get OpenRouter API Key
                  </a>
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-[var(--app-border)] pt-4">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--app-muted)]">
                Model preferences
              </p>
              <p className="mt-2 text-xs text-[var(--app-muted)]">Coming soon</p>
            </div>

            <div className="mt-4 border-t border-[var(--app-border)] pt-4">
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--app-muted)]">
                Notifications
              </p>
              <p className="mt-2 text-xs text-[var(--app-muted)]">Coming soon</p>
            </div>
          </div>
        </>
      )}

      {activeGeneratedNote && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[900] bg-black/50 backdrop-blur-sm"
            aria-label="Close generated notes"
            onClick={() => setActiveGeneratedNote(null)}
          />
          <div
            className="fixed left-1/2 top-8 z-[1000] flex max-h-[calc(100vh-4rem)] w-[min(calc(100vw-2rem),58rem)] -translate-x-1/2 flex-col overflow-hidden rounded-[1.6rem] border border-[var(--app-border)] bg-[var(--app-panel)] shadow-2xl shadow-black/25 dark:shadow-black/60"
            role="dialog"
            aria-modal="true"
            aria-label="Generated study notes"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[var(--app-border)] px-5 py-4">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-[0.16em] text-[var(--app-muted)]">
                  Generated Notes
                </p>
                <h2 className="mt-1 truncate text-xl font-semibold tracking-tight text-[var(--app-text)]">
                  {activeGeneratedNote.title}
                </h2>
                <p className="mt-1 text-xs text-[var(--app-muted)]">
                  From {activeGeneratedNote.sourcePinIds.length} pins · {getModelName(activeGeneratedNote.model)} · {generatedNotes.length} saved
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveGeneratedNote(null)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                title="Close notes"
                aria-label="Close notes"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
              <div className="rounded-[1.4rem] bg-[var(--app-soft)] px-3 py-4 sm:px-5">
                <StudyNoteRenderer note={activeGeneratedNote.note} />
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[var(--app-border)] px-5 py-4">
              <p className="text-xs text-[var(--app-muted)]">
                {savedNotesMessage || "Saved notes persist locally in this browser."}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={copyGeneratedNotes}
                  className="rounded-full border border-[var(--app-border)] bg-[var(--app-soft)] px-4 py-2 text-xs font-medium text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
                >
                  {copiedNotes ? "Copied" : "Copy Notes"}
                </button>
                <button
                  type="button"
                  onClick={saveActiveGeneratedNote}
                  className="rounded-full bg-blue-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-400"
                >
                  Save Notes
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {pinWarning && (
        <div
          className="fixed z-[950] max-h-[calc(100vh-2rem)] w-[min(calc(100vw-2rem),22rem)] overflow-y-auto rounded-2xl border border-amber-400/20 bg-[var(--app-panel)] p-4 text-sm shadow-2xl shadow-black/25 dark:shadow-black/60"
          style={getFloatingPosition(pinWarning.x, pinWarning.y, 352, 180)}
          onClick={(event) => event.stopPropagation()}
          role="status"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div>
              <p className="font-medium text-[var(--app-text)]">Can’t pin equations yet</p>
              <p className="mt-1 text-xs leading-5 text-[var(--app-muted)]">
                {pinWarning.message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPinWarning(null)}
              className="ml-auto rounded-full p-1 text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
              aria-label="Close warning"
              title="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {pinMenu && (
        <div
          className="fixed z-[950] max-h-[calc(100vh-2rem)] w-[min(calc(100vw-2rem),28rem)] overflow-y-auto rounded-2xl border border-[var(--app-border)] bg-[var(--app-panel)] p-4 shadow-2xl shadow-black/25 dark:shadow-black/60"
          style={getFloatingPosition(pinMenu.x, pinMenu.y, 448, 672)}
          onClick={(event) => event.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-label="Save Pin"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--app-text)]">
                <Pin className="h-4 w-4 text-amber-400" />
                Save Text Pin
              </div>
              <p className="mt-1 text-xs leading-5 text-[var(--app-muted)]">
                Edit the selected explanation before saving. Equation pinning is disabled for now.
              </p>
            </div>
            <button
              onClick={() => setPinMenu(null)}
              className="rounded-full p-1.5 text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
              title="Cancel"
              aria-label="Cancel pin"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-3 rounded-xl border border-[var(--app-border)] bg-[var(--app-soft)] p-3 text-xs leading-5 text-[var(--app-muted)]">
            Pin normal text, explanations, paragraphs, and lists. Math/equation selections are blocked
            because browser selection from rendered KaTeX can be corrupted.
          </div>

          <textarea
            value={pinMenu.draftText}
            onChange={(event) =>
              setPinMenu((currentPinMenu) =>
                currentPinMenu
                  ? { ...currentPinMenu, draftText: event.target.value }
                  : currentPinMenu
              )
            }
            className="max-h-60 min-h-32 w-full resize-y rounded-xl border border-[var(--app-border)] bg-[var(--app-panel-muted)] p-3 font-mono text-sm leading-6 text-[var(--app-text)] outline-none focus:border-blue-400/60 focus:ring-4 focus:ring-blue-500/10"
            aria-label="Pinned text"
          />

          {sanitizePinnedMarkdownForSave(pinMenu.draftText) && (
            <div className="mt-3 max-h-48 overflow-y-auto rounded-xl border border-[var(--app-border)] bg-[var(--app-bg)] p-3 text-sm">
              <p className="mb-2 text-xs font-medium uppercase tracking-[0.16em] text-[var(--app-muted)]">
                Preview
              </p>
              <ModelResponse content={pinMenu.draftText} />
            </div>
          )}

          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              onClick={() => setPinMenu(null)}
              className="rounded-full border border-[var(--app-border)] bg-[var(--app-soft)] px-4 py-2 text-sm text-[var(--app-muted)] transition hover:bg-[var(--app-soft-hover)] hover:text-[var(--app-text)]"
            >
              Cancel
            </button>
            <button
              onClick={() => pinSelectedText(pinMenu)}
              disabled={!sanitizePinnedMarkdownForSave(pinMenu.draftText)}
              className="rounded-full bg-blue-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
                Save Pin
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
