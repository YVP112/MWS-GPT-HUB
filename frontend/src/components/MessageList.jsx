import React, { useEffect, useMemo, useState } from "react";
import {
  buildRevealChunks,
  formatCompactDuration,
  formatDuration,
  friendlySourceLabel,
  getModelVisualKind,
  isImageResult,
  resolveGeneratedImageSource,
} from "../lib/chat-utils";
import {
  ChevronRightIcon,
  CodeIcon,
  CopyIcon,
  DotsLoaderIcon,
  EditIcon,
  FileIcon,
  GlobeIcon,
  ImageIcon,
  LinkIcon,
  MessageSquareIcon,
  MicrophoneIcon,
  RefreshIcon,
  SearchIcon,
  SparklesIcon,
  TrashIcon,
} from "./icons";
import { MessageRenderer } from "./MessageRenderer";

function MetaChip({ children }) {
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--border-soft)] bg-[var(--surface-soft)] px-3 py-1 text-[11px] font-semibold tracking-[0.01em] text-[var(--text-secondary)]">
      {children}
    </span>
  );
}

function resolveAttachmentPreview(attachment) {
  return attachment?.metadata?.preview_url || attachment?.metadata?.public_url || attachment?.url || "";
}

function AttachmentRow({ attachments, onOpenImage }) {
  return (
    <div className="flex flex-wrap gap-3">
      {attachments.map((attachment, index) => {
        if (attachment.type === "image") {
          const fileName = attachment.metadata?.file_name || attachment.file_id || "Изображение";
          const status = attachment.metadata?.ingestion_status || attachment.metadata?.status || "готово";
          const preview = resolveAttachmentPreview(attachment);
          return (
            <div key={`${fileName}-${index}`} className="overflow-hidden rounded-[22px] border border-[var(--border-soft)] bg-[var(--surface-soft)] shadow-[0_18px_48px_-38px_var(--shadow-color)]">
              {preview ? onOpenImage ? (
                <button
                  type="button"
                  onClick={() => onOpenImage({ src: preview, alt: fileName })}
                  className="group block w-full overflow-hidden text-left"
                  aria-label="Open image preview"
                >
                  <img src={preview} alt={fileName} className="block h-[138px] w-[184px] object-cover transition duration-300 group-hover:scale-[1.03]" />
                </button>
              ) : (
                <img src={preview} alt={fileName} className="block h-[138px] w-[184px] object-cover" />
              ) : (
                <div className="flex h-[138px] w-[184px] items-center justify-center bg-[linear-gradient(180deg,rgba(62,178,255,0.08),transparent)] text-[var(--accent)]">
                  <ImageIcon className="h-7 w-7" />
                </div>
              )}
              <div className="px-4 py-3">
                <div className="truncate text-sm font-semibold text-[var(--text-primary)]">{fileName}</div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">{status}</div>
              </div>
            </div>
          );
        }

        if (attachment.type === "file") {
          const fileName = attachment.metadata?.file_name || attachment.file_id || "Файл";
          const status = attachment.metadata?.ingestion_status || attachment.metadata?.status || "готово";
          return (
            <div key={`${fileName}-${index}`} className="min-w-[220px] max-w-[320px] rounded-[22px] border border-[var(--border-soft)] bg-[var(--surface-soft)] px-4 py-3 shadow-[0_18px_48px_-38px_var(--shadow-color)]">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <FileIcon className="h-4 w-4 text-[var(--accent)]" />
                <span className="truncate">{fileName}</span>
              </div>
              <div className="mt-2 text-xs text-[var(--text-secondary)]">{status}</div>
            </div>
          );
        }

        if (attachment.type === "voice_note") {
          const duration = Number(attachment.metadata?.duration_ms || 0);
          const transcript = attachment.metadata?.transcript || "Распознано как текст";
          return (
            <div key={`voice-${index}`} className="min-w-[240px] max-w-[360px] rounded-[22px] border border-[var(--border-soft)] bg-[var(--surface-soft)] px-4 py-3 shadow-[0_18px_48px_-38px_var(--shadow-color)]">
              <div className="text-sm font-semibold text-[var(--text-primary)]">{duration ? formatDuration(duration) : "Голосовой запрос"}</div>
              <div className="mt-2 h-2 rounded-full bg-[linear-gradient(90deg,var(--accent),rgba(59,148,255,0.35),rgba(59,148,255,0.08))]" />
              <div className="mt-2 text-xs text-[var(--text-secondary)]">{transcript}</div>
            </div>
          );
        }

        if (attachment.type === "url") {
          const url = attachment.url || attachment.metadata?.url || "";
          return (
            <a
              key={`${url}-${index}`}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="min-w-[220px] max-w-[320px] rounded-[22px] border border-[var(--border-soft)] bg-[var(--surface-elevated)] px-4 py-3 text-sm text-[var(--text-secondary)] shadow-[0_18px_48px_-38px_var(--shadow-color)] transition duration-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
            >
              <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                <LinkIcon className="h-4 w-4 text-[var(--accent)]" />
                <span className="truncate">{friendlySourceLabel(url)}</span>
              </div>
              <div className="mt-2 truncate text-xs">{url}</div>
            </a>
          );
        }
        return null;
      })}
    </div>
  );
}

function SourceRow({ sources }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {sources.map((source, index) => {
        const url = source.url || source;
        const label = source.title || friendlySourceLabel(url);
        return (
          <a
            key={`${url}-${index}`}
            href={url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex max-w-full items-center gap-2 rounded-full border border-[var(--border-soft)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition duration-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
          >
            <GlobeIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{label}</span>
          </a>
        );
      })}
    </div>
  );
}

function ToolRow({ tools }) {
  return (
    <div className="flex flex-wrap gap-2.5">
      {tools.map((tool, index) => (
        <span
          key={`${tool.name || "tool"}-${index}`}
          className="inline-flex items-center gap-2 rounded-full border border-[var(--border-soft)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
        >
          <SparklesIcon className="h-3.5 w-3.5" />
          {tool.metadata?.title || tool.name || "Инструмент"}
        </span>
      ))}
    </div>
  );
}

function MessageActions({ items, visible = true }) {
  return (
    <div
      className={[
        "flex items-center gap-1 rounded-full border border-[var(--border-soft)] bg-[var(--surface-elevated)] px-1.5 py-1 shadow-[0_14px_32px_-28px_var(--shadow-color)] transition duration-200",
        visible ? "opacity-100" : "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100",
      ].join(" ")}
    >
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          onClick={item.onClick}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-secondary)] transition duration-200 hover:bg-[var(--surface-soft)] hover:text-[var(--text-primary)]"
          aria-label={item.label}
          title={item.label}
        >
          {item.icon}
        </button>
      ))}
    </div>
  );
}

function ResponseAnalysis({ message, displayContent }) {
  const [open, setOpen] = useState(false);
  const lineCount = String(displayContent || "").split("\n").length;
  const hasCode = /```/.test(displayContent || "");
  const hasTable = /\|/.test(displayContent || "") && /\n\s*\|?\s*[:-]/.test(displayContent || "");
  const hasList = /^\s*([-*]|\d+\.)\s+/m.test(displayContent || "");
  const insightItems = [
    message.model_used ? `Модель: ${message.model_used}` : null,
    message.tool_outputs?.length ? `Инструменты: ${message.tool_outputs.length}` : "Ответ сформирован без внешних инструментов",
    message.sources?.length ? `Источники: ${message.sources.length}` : null,
    hasCode ? "Есть кодовые блоки — ответ можно открыть как артефакт справа" : null,
    hasTable ? "Есть таблицы — структура уже оформлена для быстрого чтения" : null,
    hasList ? "Ответ содержит пошаговую структуру и списки" : null,
    lineCount > 18 ? `Объём: ${lineCount} строк` : "Краткий ответ без перегруза",
  ].filter(Boolean);

  return (
    <div className="mt-4 max-w-[760px]">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 rounded-full border border-[var(--border-soft)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition duration-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
      >
        <SparklesIcon className="h-3.5 w-3.5" />
        Разбор ответа
        <ChevronRightIcon className={`h-3.5 w-3.5 transition ${open ? "rotate-90" : ""}`} />
      </button>
      {open ? (
        <div className="mt-3 rounded-[24px] border border-[var(--border-soft)] bg-[var(--surface-elevated)] px-4 py-4 shadow-[0_18px_42px_-34px_var(--shadow-color)] animate-[messageIn_.22s_ease-out]">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-tertiary)]">Почему ответ выглядит так</div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {insightItems.map((item) => (
              <div key={item} className="rounded-[18px] border border-[var(--border-soft)] bg-[var(--surface-soft)] px-3 py-2.5 text-sm leading-6 text-[var(--text-secondary)]">
                {item}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ImageLoadingBubble() {
  return (
    <div className="flex justify-start pl-[52px]">
      <div className="w-full max-w-[760px] overflow-hidden rounded-[30px] border border-[var(--border-soft)] bg-[var(--surface-elevated)] p-6 shadow-[0_18px_42px_-34px_var(--shadow-color)]">
        <div className="flex items-center gap-4">
          <div className="relative h-12 w-12 rounded-full border border-[var(--border-soft)] bg-[var(--surface-soft)] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <div className="absolute inset-[5px] rounded-full border-[2.5px] border-[rgba(62,178,255,0.16)]" />
            <div className="absolute inset-[5px] rounded-full border-[2.5px] border-transparent border-t-[var(--accent)] border-r-[var(--accent)] animate-spin" />
            <div className="absolute inset-[13px] rounded-full bg-[var(--surface-elevated)]" />
          </div>
          <div>
            <div className="text-sm font-semibold text-[var(--text-primary)]">Создаю изображение</div>
            <div className="mt-1 text-sm text-[var(--text-secondary)]">Готовлю композицию, свет и детали кадра…</div>
          </div>
        </div>
        <div className="mt-5">
          <div
            className="relative h-[252px] overflow-hidden rounded-[26px] border border-[var(--border-soft)]"
            style={{ background: "var(--image-loader-scene)", boxShadow: "var(--image-loader-inset)" }}
          >
            <div className="absolute inset-0 animate-[imageLoaderPulse_4.6s_ease-in-out_infinite]" style={{ background: "var(--image-loader-overlay)" }} />
            <div className="absolute inset-y-0 left-[-18%] w-[36%] rotate-[14deg] blur-[10px] animate-[imageLoaderSweep_2.8s_ease-in-out_infinite]" style={{ background: "var(--image-loader-sweep)" }} />
            <div className="absolute left-[11%] top-[18%] h-[96px] w-[136px] rounded-[24px] border backdrop-blur-[2px] animate-[imageLoaderFloat_5.2s_ease-in-out_infinite]" style={{ background: "var(--image-loader-card-bg)", borderColor: "var(--image-loader-card-border)", boxShadow: "var(--image-loader-card-shadow)" }} />
            <div className="absolute right-[10%] top-[16%] h-[72px] w-[104px] rounded-[22px] border backdrop-blur-[2px] animate-[imageLoaderFloat_4.4s_ease-in-out_.4s_infinite]" style={{ background: "var(--image-loader-card-bg)", borderColor: "var(--image-loader-card-border)", boxShadow: "var(--image-loader-card-shadow)" }} />
            <div className="absolute left-[32%] bottom-[14%] h-[84px] w-[122px] rounded-[26px] border backdrop-blur-[2px] animate-[imageLoaderFloat_5.8s_ease-in-out_.8s_infinite]" style={{ background: "var(--image-loader-card-bg)", borderColor: "var(--image-loader-card-border)", boxShadow: "var(--image-loader-card-shadow)" }} />
            <div className="absolute inset-x-0 bottom-0 h-[38%]" style={{ background: "var(--image-loader-fade)" }} />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--text-tertiary)]">Preview</div>
                <div className="mt-2 text-sm font-medium text-[var(--text-primary)]">Собираю аккуратную композицию</div>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] shadow-[0_10px_24px_-18px_var(--shadow-color)] backdrop-blur-sm" style={{ background: "var(--image-loader-chip-bg)", borderColor: "var(--image-loader-chip-border)" }}>
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-[loaderDot_1.1s_ease-in-out_infinite]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-[loaderDot_1.1s_ease-in-out_.16s_infinite]" />
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-[loaderDot_1.1s_ease-in-out_.32s_infinite]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function useStreamedContent(content, enabled) {
  const [visible, setVisible] = useState(enabled ? "" : content);

  useEffect(() => {
    if (!enabled) {
      setVisible(content);
      return undefined;
    }

    const chunks = buildRevealChunks(content);
    if (!chunks.length) {
      setVisible(content);
      return undefined;
    }

    let cancelled = false;
    let index = 0;
    setVisible("");

    function step() {
      if (cancelled) return;
      index += 1;
      const nextCount = Math.min(chunks.length, index > 14 ? index + 3 : index + 1);
      setVisible(chunks.slice(0, nextCount).join(""));
      if (nextCount >= chunks.length) return;
      index = nextCount;
      window.setTimeout(step, 18);
    }

    step();
    return () => {
      cancelled = true;
    };
  }, [content, enabled]);

  return visible;
}

function VoiceSessionBubble({ message }) {
  const totalDuration = formatCompactDuration(message?.metadata?.voice_total_duration_ms || 0);
  const turnCount = Number(message?.metadata?.voice_turn_count || 1);

  return (
    <article className="group flex justify-start">
      <div className="w-full max-w-[900px] animate-[messageIn_.24s_ease-out]">
        <div className="mb-3 flex items-center gap-3 text-sm text-[var(--text-secondary)]">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-soft)] text-[var(--accent)]">
            <MicrophoneIcon className="h-5 w-5" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--text-primary)]">Голосовой чат</span>
            <MetaChip>{totalDuration}</MetaChip>
          </div>
        </div>

        <div className="pl-[52px]">
          <div className="max-w-[560px] rounded-[26px] border border-[var(--border-soft)] bg-[linear-gradient(135deg,rgba(62,178,255,0.1),rgba(255,255,255,0.02))] px-5 py-4 shadow-[0_18px_42px_-34px_var(--shadow-color)]">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm font-semibold text-[var(--text-primary)]">Диалог сохранён без текста</div>
                <div className="mt-2 text-sm leading-7 text-[var(--text-secondary)]">
                  Реплика пользователя и ответ ассистента были озвучены и скрыты из переписки.
                </div>
                <div className="mt-3 text-xs font-medium uppercase tracking-[0.16em] text-[var(--text-tertiary)]">
                  {turnCount > 1 ? `${turnCount} голосовых обмена` : "1 голосовой обмен"}
                </div>
              </div>

              <div className="flex items-end gap-1.5 self-start rounded-[22px] border border-[var(--border-soft)] bg-[var(--surface-elevated)] px-3 py-3 sm:self-auto">
                {[0.38, 0.62, 0.48, 0.9, 0.58, 0.76].map((weight, index) => (
                  <span
                    key={`${weight}-${index}`}
                    className="block origin-bottom w-2 rounded-full bg-[linear-gradient(180deg,var(--accent),rgba(62,178,255,0.2))] shadow-[0_10px_22px_-16px_var(--accent-glow)] animate-[voiceBar_1.4s_ease-in-out_infinite]"
                    style={{
                      height: `${18 + Math.round(weight * 24)}px`,
                      animationDelay: `${index * 0.08}s`,
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function MessageBubble({
  message,
  appName,
  isLastUser,
  isLastAssistant,
  onCopyMessage,
  onDeleteMessage,
  onEditMessage,
  onRegenerate,
  onOpenPanel,
  onOpenImage,
  onCopyCode,
  onExportDocument,
  streamMessageId,
  streamResponses = true,
}) {
  if (message.message_kind === "voice_session_summary" || message?.metadata?.message_kind === "voice_session_summary") {
    return <VoiceSessionBubble message={message} />;
  }

  const displayContent = message.content;
  const shouldStream = Boolean(streamResponses && streamMessageId && isLastAssistant && message.message_id === streamMessageId && !isImageResult({ ...message, content: displayContent }));
  const streamedContent = useStreamedContent(displayContent, shouldStream);
  const renderContent = shouldStream ? streamedContent : displayContent;
  const imageSrc = resolveGeneratedImageSource(message, renderContent || displayContent);
  const imageError = message.task_type === "image_generation" && !imageSrc && Boolean(String(displayContent || "").trim());
  const exportFormats = Array.isArray(message.metadata?.export_formats) ? message.metadata.export_formats : [];

  const actionItems = message.role === "user"
    ? [
        { label: "Копировать", onClick: () => onCopyMessage(message), icon: <CopyIcon className="h-4 w-4" /> },
        ...(isLastUser ? [{ label: "Изменить", onClick: () => onEditMessage(message), icon: <EditIcon className="h-4 w-4" /> }] : []),
        { label: "Удалить", onClick: () => onDeleteMessage(message), icon: <TrashIcon className="h-4 w-4" /> },
      ]
    : [
        { label: "Копировать", onClick: () => onCopyMessage({ ...message, content: displayContent }), icon: <CopyIcon className="h-4 w-4" /> },
        ...(isLastAssistant ? [{ label: "Повторить", onClick: onRegenerate, icon: <RefreshIcon className="h-4 w-4" /> }] : []),
      ];

  if (message.role === "user") {
    return (
      <article className="group flex justify-end">
        <div className="w-full max-w-[900px] animate-[messageIn_.24s_ease-out]">
          <div className="mb-3 flex justify-end gap-3 text-sm text-[var(--text-secondary)]">
            <MessageActions items={actionItems} visible={false} />
          </div>
          <div className="rounded-[28px] border border-[var(--user-border)] bg-[var(--user-bg)] px-5 py-4 text-[var(--text-primary)] shadow-[0_18px_42px_-34px_var(--shadow-color)]">
            {message.attachments?.length ? <div className="mb-4"><AttachmentRow attachments={message.attachments} onOpenImage={onOpenImage} /></div> : null}
            {message.content?.trim() ? <div className="whitespace-pre-wrap text-[15px] leading-8 text-current">{message.content}</div> : null}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex justify-start">
      <div className="w-full max-w-[900px] animate-[messageIn_.24s_ease-out]">
        <div className="mb-3 flex items-start justify-between gap-4 text-sm text-[var(--text-secondary)]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-soft)] text-[var(--accent)]">
              <SparklesIcon className="h-5 w-5" />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-[var(--text-primary)]">{appName}</span>
              {message.model_used ? <MetaChip>{message.model_used}</MetaChip> : null}
            </div>
          </div>
          <MessageActions items={actionItems} visible={false} />
        </div>

        <div className="pl-[52px]">
          {message.attachments?.length ? <div className="mb-4"><AttachmentRow attachments={message.attachments} onOpenImage={onOpenImage} /></div> : null}
          {message.tool_outputs?.length ? <div className="mb-4"><ToolRow tools={message.tool_outputs} /></div> : null}

          {renderContent?.trim() ? (
            imageSrc ? (
              <button
                type="button"
                onClick={() => onOpenImage?.({ src: imageSrc, alt: "Generated image" })}
                className="group block max-w-[760px] overflow-hidden rounded-[28px] border border-[var(--border-soft)] bg-[var(--surface-elevated)] text-left shadow-[0_18px_42px_-34px_var(--shadow-color)]"
                aria-label="Open image preview"
              >
                <img src={imageSrc} alt="Сгенерированное изображение" className="block h-auto w-full transition duration-300" />
              </button>
            ) : imageError ? (
              <div className="max-w-[760px] rounded-[24px] border border-[var(--border-soft)] bg-[var(--surface-elevated)] px-5 py-4 shadow-[0_18px_42px_-34px_var(--shadow-color)]">
                <div className="text-sm font-semibold text-[var(--text-primary)]">Не удалось получить изображение</div>
                <div className="mt-2 text-sm leading-7 text-[var(--text-secondary)]">{displayContent}</div>
              </div>
            ) : (
              <div className="max-w-[760px]">
                <MessageRenderer content={renderContent} onOpenPanel={onOpenPanel} onCopyCode={onCopyCode} />
              </div>
            )
          ) : null}

          {exportFormats.length && onExportDocument ? (
            <div className="mt-4 flex flex-wrap gap-2.5">
              {exportFormats.map((format) => (
                <button
                  key={format}
                  type="button"
                  onClick={() => onExportDocument(format)}
                  className="inline-flex items-center gap-2 rounded-full border border-[var(--border-soft)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition duration-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]"
                >
                  <FileIcon className="h-3.5 w-3.5" />
                  Скачать {String(format).toUpperCase()}
                </button>
              ))}
            </div>
          ) : null}
          {!imageSrc && !imageError && message.task_type !== "image_generation" ? <ResponseAnalysis message={message} displayContent={displayContent} /> : null}
          {message.sources?.length ? <div className="mt-5"><SourceRow sources={message.sources} /></div> : null}
        </div>
      </div>
    </article>
  );
}

export function MessageList({
  messages,
  loading,
  typingText,
  loadingKind = "text",
  appName,
  onCopyMessage,
  onDeleteMessage,
  onEditMessage,
  onRegenerate,
  onOpenPanel,
  onOpenImage,
  onCopyCode,
  onExportDocument,
  streamMessageId,
  streamResponses = true,
}) {
  const lastUserId = [...messages].reverse().find((message) => message.role === "user")?.message_id;
  const lastAssistantId = [...messages].reverse().find((message) => message.role === "assistant")?.message_id;

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-7">
      {messages.map((message) => (
        <MessageBubble
          key={message.message_id || `${message.role}-${message.created_at || "message"}`}
          message={message}
          appName={appName}
          isLastUser={message.message_id === lastUserId}
          isLastAssistant={message.message_id === lastAssistantId}
          onCopyMessage={onCopyMessage}
          onDeleteMessage={onDeleteMessage}
          onEditMessage={onEditMessage}
          onRegenerate={onRegenerate}
          onOpenPanel={onOpenPanel}
          onOpenImage={onOpenImage}
          onCopyCode={onCopyCode}
          onExportDocument={onExportDocument ? ((format) => onExportDocument(message, format)) : undefined}
          streamMessageId={streamMessageId}
        />
      ))}

      {loading && (loadingKind === "image" ? <ImageLoadingBubble /> : (
        <div className="flex justify-start pl-[52px]">
          <div className="inline-flex items-center gap-3 rounded-full border border-[var(--border-soft)] bg-[var(--surface-elevated)] px-4 py-2.5 text-sm text-[var(--text-secondary)] shadow-[0_18px_40px_-34px_var(--shadow-color)]">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-soft)] px-2 py-1 text-[var(--accent)]">
              <DotsLoaderIcon className="h-4 w-4" />
            </span>
            <span className="font-medium text-[var(--text-primary)]">{typingText || "Думаю"}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function modelOptionIcon(model) {
  const kind = getModelVisualKind(model);
  if (kind === "image") return <ImageIcon className="h-5 w-5" />;
  if (kind === "document") return <FileIcon className="h-5 w-5" />;
  if (kind === "code") return <CodeIcon className="h-5 w-5" />;
  if (kind === "search") return <SearchIcon className="h-5 w-5" />;
  if (kind === "audio") return <MicrophoneIcon className="h-5 w-5" />;
  if (kind === "auto") return <SparklesIcon className="h-5 w-5" />;
  return <MessageSquareIcon className="h-5 w-5" />;
}

export function ModelPopover({ models, mode, selectedModel, onSelect }) {
  const options = [
    {
      key: "auto",
      label: "Автоматически",
      subtitle: "Система сама выберет модель",
      icon: <SparklesIcon className="h-5 w-5" />,
      active: mode === "auto",
      onClick: () => onSelect({ mode: "auto", selectedModel: "" }),
    },
    ...(models.manual_models || []).map((model) => ({
      key: model.id,
      label: model.label,
      subtitle: model.kind,
      icon: modelOptionIcon(model),
      active: mode === "manual" && selectedModel === model.id,
      onClick: () => onSelect({ mode: "manual", selectedModel: model.id }),
    })),
  ];

  return (
    <div className="absolute bottom-[calc(100%+12px)] right-0 z-40 w-[292px] rounded-[24px] border border-[var(--border-soft)] bg-[var(--surface-elevated)] p-2 shadow-[0_28px_68px_-38px_var(--shadow-color)] backdrop-blur-xl animate-[messageIn_.18s_ease-out]">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          onClick={option.onClick}
          className={[
            "flex w-full items-start gap-3 rounded-[18px] px-3 py-3 text-left transition duration-200",
            option.active
              ? "bg-[var(--surface-soft)] text-[var(--text-primary)]"
              : "text-[var(--text-secondary)] hover:bg-[var(--surface-soft)] hover:text-[var(--text-primary)]",
          ].join(" ")}
        >
          <span className="mt-0.5 inline-flex h-9 w-9 items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-elevated)] text-[var(--accent)]">
            {option.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{option.label}</span>
            <span className="mt-1 block text-xs text-[var(--text-tertiary)]">{option.subtitle}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
