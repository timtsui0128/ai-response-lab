import { NextRequest, NextResponse } from "next/server";

type ContentPart = {
  type?: string;
  text?: string;
  content?: string;
};

type Attachment = {
  kind?: "image" | "text" | "pdf";
  name?: string;
  dataUrl?: string;
  text?: string;
  warning?: string;
  pageCount?: number;
  includedPages?: number;
  source?: "upload" | "folder-context";
  fileId?: string;
};

type OpenRouterMessage = {
  role: "system" | "user" | "assistant";
  content: string | ReturnType<typeof buildMessageContent>;
};

type StudyNoteJson = {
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

const NORMAL_OUTPUT_TOKENS = 400;
const COMPARE_OUTPUT_TOKENS = 300;
const LONG_INPUT_OUTPUT_TOKENS = 600;
const STUDY_NOTES_OUTPUT_TOKENS = 1200;
const LONG_INPUT_CHARACTER_THRESHOLD = 2500;
const SYSTEM_PROMPT =
  "You are a helpful assistant. Use the provided recent conversation context to answer follow-up questions. Keep answers grounded in the current chat and uploaded document context.";

function extractTextFromContent(content: unknown) {
  if (typeof content === "string") {
    return content;
  }

  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") {
          return part;
        }

        if (part && typeof part === "object") {
          const contentPart = part as ContentPart;
          return contentPart.text || contentPart.content || "";
        }

        return "";
      })
      .join("")
      .trim();
  }

  return "";
}

function extractModelOutput(data: unknown) {
  if (!data || typeof data !== "object") {
    return "";
  }

  const responseData = data as {
    error?: { message?: string };
    choices?: Array<{
      message?: {
        content?: unknown;
        reasoning?: unknown;
      };
      text?: string;
      delta?: {
        content?: unknown;
      };
    }>;
    output_text?: string;
  };

  if (responseData.error?.message) {
    return `Error: ${responseData.error.message}`;
  }

  if (responseData.output_text) {
    return responseData.output_text;
  }

  const choice = responseData.choices?.[0];
  if (!choice) {
    return "";
  }

  return (
    extractTextFromContent(choice.message?.content) ||
    extractTextFromContent(choice.delta?.content) ||
    choice.text ||
    extractTextFromContent(choice.message?.reasoning)
  );
}

function getOpenRouterErrorMessage(status: number, statusText: string, errorText: string) {
  try {
    const data = JSON.parse(errorText) as {
      error?: {
        message?: string;
      };
      message?: string;
    };

    if (data.error?.message) {
      return `OpenRouter API error: ${status} ${statusText} - ${data.error.message}`;
    }

    if (data.message) {
      return `OpenRouter API error: ${status} ${statusText} - ${data.message}`;
    }
  } catch {
    // Fall through to the raw text when OpenRouter does not return JSON.
  }

  return `OpenRouter API error: ${status} ${statusText} - ${errorText}`;
}

function asStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function asFlashcards(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const question = (item as { question?: unknown }).question;
      const answer = (item as { answer?: unknown }).answer;

      if (typeof question !== "string" || typeof answer !== "string") {
        return null;
      }

      return {
        question: question.trim(),
        answer: answer.trim(),
      };
    })
    .filter(
      (item): item is { question: string; answer: string } =>
        Boolean(item?.question && item.answer)
    );
}

function normalizeStudyNoteJson(value: unknown): StudyNoteJson | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const note = value as {
    title?: unknown;
    keyConcepts?: unknown;
    explanation?: unknown;
    formulas?: unknown;
    steps?: unknown;
    commonMistakes?: unknown;
    quickReview?: unknown;
    quickReviewBullets?: unknown;
    flashcards?: unknown;
  };
  const title = typeof note.title === "string" ? note.title.trim() : "";
  const normalizedNote = {
    title,
    keyConcepts: asStringArray(note.keyConcepts),
    explanation: asStringArray(note.explanation),
    formulas: asStringArray(note.formulas),
    steps: asStringArray(note.steps),
    commonMistakes: asStringArray(note.commonMistakes),
    quickReview: asStringArray(note.quickReview || note.quickReviewBullets),
    flashcards: asFlashcards(note.flashcards),
  };

  if (
    !normalizedNote.title ||
    [
      normalizedNote.keyConcepts,
      normalizedNote.explanation,
      normalizedNote.formulas,
      normalizedNote.steps,
      normalizedNote.commonMistakes,
      normalizedNote.quickReview,
      normalizedNote.flashcards,
    ].every((section) => section.length === 0)
  ) {
    return null;
  }

  return normalizedNote;
}

function parseStudyNoteJson(output: string) {
  const trimmedOutput = output.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const candidates = [
    trimmedOutput,
    trimmedOutput.slice(trimmedOutput.indexOf("{"), trimmedOutput.lastIndexOf("}") + 1),
  ].filter((candidate) => candidate.startsWith("{") && candidate.endsWith("}"));

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      const normalizedNote = normalizeStudyNoteJson(parsed);

      if (normalizedNote) {
        return normalizedNote;
      }
    } catch {
      // Try the next candidate. Some models add prose despite the JSON-only prompt.
    }
  }

  return null;
}

function buildPromptWithAttachments(prompt: string, attachments: Attachment[]) {
  const contextAttachments = attachments.filter(
    (attachment) => attachment.source === "folder-context" && attachment.text
  );
  const textAttachments = attachments.filter(
    (attachment) => attachment.source !== "folder-context" && attachment.kind === "text" && attachment.text
  );
  const pdfAttachments = attachments.filter(
    (attachment) => attachment.source !== "folder-context" && attachment.kind === "pdf"
  );
  const documentSections: string[] = [];

  if (contextAttachments.length > 0) {
    documentSections.push(
      [
        "Relevant files:",
        ...contextAttachments.map((attachment) =>
          [
            `[File: ${attachment.name || "untitled"}]`,
            attachment.warning ? `Note: ${attachment.warning}` : "",
            attachment.text?.trim() || "",
          ]
            .filter(Boolean)
            .join("\n")
        ),
      ].join("\n\n")
    );
  }

  for (const attachment of textAttachments) {
    documentSections.push(
      [
        `Attached file: ${attachment.name || "untitled"}`,
        "```",
        attachment.text?.trim() || "",
        "```",
      ].join("\n")
    );
  }

  for (const attachment of pdfAttachments) {
    const pageSummary =
      attachment.pageCount && attachment.includedPages
        ? `Pages included: ${attachment.includedPages} of ${attachment.pageCount}`
        : "";
    const warning = attachment.warning ? `Note: ${attachment.warning}` : "";
    const documentText = attachment.text?.trim();

    documentSections.push(
      [
        `User uploaded PDF: ${attachment.name || "PDF"}`,
        pageSummary,
        warning,
        documentText
          ? ["[document text]", documentText, "[/document text]"].join("\n")
          : "No readable PDF text was extracted. Ask the user to upload a text-based PDF or paste the document text.",
      ]
        .filter(Boolean)
        .join("\n")
    );
  }

  if (documentSections.length === 0) {
    return prompt.trim();
  }

  return [
    ...documentSections,
    ["User question:", prompt.trim() || "Please analyze the uploaded document."].join("\n"),
  ].join("\n\n");
}

function hasLongInput(prompt: string, attachments: Attachment[]) {
  const textLength =
    prompt.length +
    attachments.reduce((total, attachment) => total + (attachment.text?.length || 0), 0);

  return (
    textLength > LONG_INPUT_CHARACTER_THRESHOLD ||
    attachments.some((attachment) => attachment.kind === "text" || attachment.kind === "pdf")
  );
}

function estimateTokens(text: string) {
  return Math.ceil(text.length / 4);
}

function getConversationContextMessages(context: unknown) {
  if (!Array.isArray(context)) {
    return [];
  }

  return context
    .map((message) => {
      if (!message || typeof message !== "object") {
        return null;
      }

      const role = (message as { role?: unknown }).role;
      const content = extractTextFromContent((message as { content?: unknown }).content);

      if ((role !== "user" && role !== "assistant") || !content) {
        return null;
      }

      return { role, content };
    })
    .filter((message): message is { role: "user" | "assistant"; content: string } => Boolean(message));
}

function getMaxOutputTokens({
  prompt,
  attachments,
  models,
  mode,
  conversationContext,
  responseFormat,
}: {
  prompt: string;
  attachments: Attachment[];
  models: string[];
  mode?: string;
  conversationContext: Array<{ role: "user" | "assistant"; content: string }>;
  responseFormat?: string;
}) {
  if (responseFormat === "study_notes_json") {
    return STUDY_NOTES_OUTPUT_TOKENS;
  }

  const contextTokens = conversationContext.reduce(
    (total, message) => total + estimateTokens(message.content),
    0
  );

  if (hasLongInput(prompt, attachments) || contextTokens > 2000) {
    return LONG_INPUT_OUTPUT_TOKENS;
  }

  if (mode === "compare" || models.length > 1) {
    return COMPARE_OUTPUT_TOKENS;
  }

  return NORMAL_OUTPUT_TOKENS;
}

function buildMessageContent(prompt: string, attachments: Attachment[]) {
  const imageAttachments = attachments.filter((attachment) => attachment.kind === "image" && attachment.dataUrl);
  const text =
    buildPromptWithAttachments(prompt, attachments) ||
    (imageAttachments.length > 0 ? "Please review the attached image." : "");

  if (imageAttachments.length === 0) {
    return text;
  }

  return [
    { type: "text", text },
    ...imageAttachments.map((attachment) => ({
      type: "image_url",
      image_url: {
        url: attachment.dataUrl,
      },
    })),
  ];
}

function buildOpenRouterMessages(
  prompt: string,
  attachments: Attachment[],
  conversationContext: Array<{ role: "user" | "assistant"; content: string }>
): OpenRouterMessage[] {
  return [
    { role: "system", content: SYSTEM_PROMPT },
    ...conversationContext,
    { role: "user", content: buildMessageContent(prompt, attachments) },
  ];
}

function getRequestOpenRouterKey(apiKeys: unknown) {
  if (!apiKeys || typeof apiKeys !== "object") {
    return "";
  }

  const apiKey = (apiKeys as { openrouter?: unknown }).openrouter;
  return typeof apiKey === "string" ? apiKey.trim() : "";
}

function getOpenRouterKey(apiKeys: unknown) {
  const userKey = getRequestOpenRouterKey(apiKeys);

  if (userKey) {
    return userKey;
  }

  if (process.env.NODE_ENV !== "production") {
    return process.env.OPENROUTER_API_KEY || "";
  }

  return "";
}

async function callModel({
  model,
  prompt,
  attachments,
  conversationContext,
  maxTokens,
  apiKey,
  responseFormat,
}: {
  model: string;
  prompt: string;
  attachments: Attachment[];
  conversationContext: Array<{ role: "user" | "assistant"; content: string }>;
  maxTokens: number;
  apiKey: string;
  responseFormat?: string;
}) {
  if (!apiKey) {
    throw new Error("Please connect your OpenRouter API key to use models.");
  }

  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://localhost:3000",
      "X-Title": "Model Compare",
    },
    body: JSON.stringify({
      model,
      messages: buildOpenRouterMessages(prompt, attachments, conversationContext),
      max_tokens: maxTokens,
      ...(responseFormat === "study_notes_json"
        ? { response_format: { type: "json_object" } }
        : {}),
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(getOpenRouterErrorMessage(response.status, response.statusText, errorText));
  }

  const data = await response.json();

  return extractModelOutput(data) || "No content in response";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { prompt, models, mode } = body;
    const attachments = Array.isArray(body.attachments) ? (body.attachments as Attachment[]) : [];
    const conversationContext = getConversationContextMessages(body.conversationContext || body.messages);
    const responseFormat = body.responseFormat === "study_notes_json" ? "study_notes_json" : undefined;
    const openRouterKey = getOpenRouterKey(body.apiKeys);

    if (
      (typeof prompt !== "string" || !prompt.trim()) &&
      attachments.filter(
        (attachment) =>
          attachment.kind === "image" ||
          attachment.kind === "text" ||
          (attachment.kind === "pdf" && attachment.text)
      ).length === 0
    ) {
      return NextResponse.json({ error: "Prompt or attachment is required" }, { status: 400 });
    }

    if (!Array.isArray(models) || models.length === 0) {
      return NextResponse.json({ error: "At least one model is required" }, { status: 400 });
    }

    const maxTokens = getMaxOutputTokens({
      prompt: prompt || "",
      attachments,
      models,
      mode,
      conversationContext,
      responseFormat,
    });

    const results = await Promise.all(
      models.map(async (model: string) => {
        try {
          const output = await callModel({
            model,
            prompt: prompt || "",
            attachments,
            conversationContext,
            maxTokens,
            apiKey: openRouterKey,
            responseFormat,
          });

          if (responseFormat === "study_notes_json") {
            let note = parseStudyNoteJson(output);

            if (!note) {
              const retryOutput = await callModel({
                model,
                prompt: `${prompt || ""}\n\nThe previous response was not valid JSON. Return ONLY a valid JSON object matching the requested schema. No markdown, no code fences, no prose outside JSON.`,
                attachments,
                conversationContext,
                maxTokens,
                apiKey: openRouterKey,
                responseFormat,
              });
              note = parseStudyNoteJson(retryOutput);
            }

            if (!note) {
              return {
                model,
                output: "Error: The model did not return valid structured notes JSON. Try generating again or use a different model.",
              };
            }

            return { model, output: JSON.stringify(note), note };
          }

          return { model, output };
        } catch (error) {
          const message = error instanceof Error ? error.message : "Unknown model error";
          return { model, output: `Error: ${message}` };
        }
      })
    );

    return NextResponse.json({ results });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown API error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
