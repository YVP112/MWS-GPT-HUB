import React, { useEffect, useState } from "react";
import { MicrophoneIcon, SparklesIcon, StopCircleIcon } from "./icons";
import { formatCompactDuration } from "../lib/chat-utils";

const BAR_WEIGHTS = [0.48, 0.82, 0.62, 1, 0.74, 0.56, 0.92];

function resolveOverlayTitle(voiceState) {
  if (voiceState === "listening") return "\u0413\u043e\u0432\u043e\u0440\u0438\u0442\u0435";
  if (voiceState === "thinking") return "\u041f\u043e\u0434\u0431\u0438\u0440\u0430\u044e \u043e\u0442\u0432\u0435\u0442";
  if (voiceState === "speaking") return "\u041e\u0442\u0432\u0435\u0447\u0430\u044e \u0433\u043e\u043b\u043e\u0441\u043e\u043c";
  return "\u0420\u0430\u0441\u043f\u043e\u0437\u043d\u0430\u044e \u0433\u043e\u043b\u043e\u0441";
}

function resolveOverlayBadge(voiceState) {
  if (voiceState === "listening") return "\u0421\u043b\u0443\u0448\u0430\u044e";
  if (voiceState === "thinking") return "\u0414\u0443\u043c\u0430\u044e";
  if (voiceState === "speaking") return "\u0413\u043e\u0432\u043e\u0440\u044e";
  return "\u0420\u0430\u0441\u043f\u043e\u0437\u043d\u0430\u044e";
}

function resolveActionLabel(voiceState) {
  if (voiceState === "listening") return "\u0417\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044c \u0437\u0430\u043f\u0438\u0441\u044c";
  if (voiceState === "speaking") return "\u041e\u0441\u0442\u0430\u043d\u043e\u0432\u0438\u0442\u044c \u043e\u0437\u0432\u0443\u0447\u043a\u0443";
  return "";
}

function ActivityBars({ voiceState, voiceLevel }) {
  const level = voiceState === "listening" ? Math.min(1, Math.max(0.08, Number(voiceLevel || 0) * 5)) : 0.58;
  const animated = voiceState === "thinking" || voiceState === "speaking" || voiceState === "transcribing";

  return (
    <div className="flex h-16 items-end justify-center gap-1.5">
      {BAR_WEIGHTS.map((weight, index) => {
        const height = `${Math.max(18, Math.round(58 * (animated ? weight : 0.24 + level * weight)))}px`;
        return (
          <span
            key={`${weight}-${index}`}
            className={[
              "block origin-bottom w-2.5 rounded-full bg-[linear-gradient(180deg,var(--voice-bar-top),var(--voice-bar-bottom))] shadow-[0_8px_20px_-14px_var(--voice-bar-glow)]",
              animated ? "animate-[voiceBar_1.35s_ease-in-out_infinite]" : "transition-[height] duration-100 ease-out",
            ].join(" ")}
            style={{
              height,
              animationDelay: animated ? `${index * 0.08}s` : undefined,
              opacity: animated ? 0.7 + weight * 0.22 : 0.58 + level * 0.34,
            }}
          />
        );
      })}
    </div>
  );
}

export function VoiceChatOverlay({
  open,
  voiceState,
  voiceHint,
  voiceLevel = 0,
  startedAt = 0,
  onStopRecording,
  onStopPlayback,
}) {
  const [elapsedMs, setElapsedMs] = useState(0);

  useEffect(() => {
    if (!open || !startedAt) {
      setElapsedMs(0);
      return undefined;
    }

    const tick = () => setElapsedMs(Math.max(0, Date.now() - startedAt));
    tick();
    const intervalId = window.setInterval(tick, 250);
    return () => window.clearInterval(intervalId);
  }, [open, startedAt]);

  if (!open) {
    return null;
  }

  const title = resolveOverlayTitle(voiceState);
  const badge = resolveOverlayBadge(voiceState);
  const actionLabel = resolveActionLabel(voiceState);
  const canStopRecording = voiceState === "listening";
  const helperText =
    voiceHint ||
    (voiceState === "listening"
      ? "\u0422\u0435\u043a\u0441\u0442 \u043d\u0435 \u043f\u043e\u044f\u0432\u0438\u0442\u0441\u044f \u0432 \u0447\u0430\u0442\u0435. \u041f\u043e\u0441\u043b\u0435 \u043e\u0441\u0442\u0430\u043d\u043e\u0432\u043a\u0438 \u0437\u0430\u043f\u0438\u0441\u0438 \u044f \u043e\u0442\u0432\u0435\u0447\u0443 \u0442\u043e\u043b\u044c\u043a\u043e \u0433\u043e\u043b\u043e\u0441\u043e\u043c."
      : voiceState === "speaking"
        ? "\u041e\u0442\u0432\u0435\u0442 \u043e\u0437\u0432\u0443\u0447\u0438\u0432\u0430\u0435\u0442\u0441\u044f \u0431\u0435\u0437 \u043f\u043e\u043a\u0430\u0437\u0430 \u0442\u0435\u043a\u0441\u0442\u0430."
        : "\u0421\u0435\u043a\u0443\u043d\u0434\u0443, \u043e\u0431\u0440\u0430\u0431\u0430\u0442\u044b\u0432\u0430\u044e \u0433\u043e\u043b\u043e\u0441\u043e\u0432\u043e\u0439 \u0434\u0438\u0430\u043b\u043e\u0433.");

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[var(--voice-overlay-backdrop)] px-4 py-6 backdrop-blur-md sm:px-6">
      <div
        className="relative w-full max-w-[560px] overflow-hidden rounded-[36px] border border-[var(--voice-chip-border)] px-6 py-6 text-[var(--voice-overlay-text-primary)] shadow-[var(--voice-overlay-shadow)] sm:px-8 sm:py-8"
        style={{ background: "var(--voice-overlay-card)" }}
      >
        <div className="pointer-events-none absolute inset-0 opacity-80">
          <div className="absolute left-[-40px] top-[-48px] h-44 w-44 rounded-full bg-[var(--voice-overlay-glow-1)] blur-3xl" />
          <div className="absolute bottom-[-58px] right-[-32px] h-48 w-48 rounded-full bg-[var(--voice-overlay-glow-2)] blur-3xl" />
        </div>

        <div className="relative">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--voice-chip-border)] bg-[var(--voice-chip-bg)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--voice-chip-text)]">
              <SparklesIcon className="h-3.5 w-3.5" />
              {"\u0413\u043e\u043b\u043e\u0441\u043e\u0432\u043e\u0439 \u0440\u0435\u0436\u0438\u043c"}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-[var(--voice-chip-border)] bg-[var(--voice-chip-bg)] px-3 py-1.5 text-sm font-medium text-[var(--voice-overlay-text-secondary)]">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-[var(--voice-badge-dot)] shadow-[0_0_18px_var(--voice-badge-dot-glow)]" />
              {badge}
            </span>
          </div>

          <div className="mt-8 grid gap-6 sm:grid-cols-[1.05fr_0.95fr] sm:items-center">
            <div className="rounded-[30px] border border-[var(--voice-chip-border)] bg-[var(--voice-panel-bg)] p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
              <div className="flex items-center gap-4">
                <div
                  className="relative flex h-20 w-20 items-center justify-center rounded-[28px] border border-[var(--voice-mic-border)] bg-[var(--voice-mic-bg)] shadow-[0_18px_42px_-26px_var(--voice-bar-glow)] transition duration-150"
                  style={{
                    transform: `scale(${1 + Math.min(0.18, Number(voiceLevel || 0) * 2.2)})`,
                  }}
                >
                  <div className="absolute inset-[10px] rounded-[22px] border border-[var(--voice-chip-border)]" />
                  <MicrophoneIcon className="relative z-10 h-8 w-8 text-[var(--voice-mic-icon)]" />
                </div>

                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--voice-overlay-text-tertiary)]">
                    {"\u0421\u0435\u0441\u0441\u0438\u044f"}
                  </div>
                  <div className="mt-2 text-2xl font-semibold tracking-[-0.04em] text-[var(--voice-overlay-text-primary)]">{title}</div>
                  <div className="mt-2 text-sm text-[var(--voice-overlay-text-secondary)]">
                    {startedAt ? `${formatCompactDuration(elapsedMs)} \u0432 \u044d\u0444\u0438\u0440\u0435` : "\u041f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u043a\u0430"}
                  </div>
                </div>
              </div>

              <div className="mt-6 rounded-[24px] border border-[var(--voice-chip-border)] bg-[var(--voice-panel-muted)] px-4 py-4">
                <ActivityBars voiceState={voiceState} voiceLevel={voiceLevel} />
              </div>
            </div>

            <div className="rounded-[30px] border border-[var(--voice-chip-border)] bg-[var(--voice-panel-soft)] px-5 py-5">
              <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--voice-overlay-text-tertiary)]">
                {"\u0427\u0442\u043e \u043f\u0440\u043e\u0438\u0441\u0445\u043e\u0434\u0438\u0442"}
              </div>
              <div className="mt-3 text-sm leading-7 text-[var(--voice-overlay-text-secondary)]">{helperText}</div>
              <div className="mt-5 rounded-[22px] border border-[var(--voice-chip-border)] bg-[var(--voice-panel-muted)] px-4 py-3 text-sm leading-7 text-[var(--voice-overlay-text-secondary)]">
                {"\u041f\u043e\u043b\u044c\u0437\u043e\u0432\u0430\u0442\u0435\u043b\u044c\u0441\u043a\u0430\u044f \u0440\u0435\u043f\u043b\u0438\u043a\u0430 \u0438 \u0442\u0435\u043a\u0441\u0442 \u043e\u0442\u0432\u0435\u0442\u0430 \u0441\u043a\u0440\u044b\u0442\u044b. \u0412 \u0438\u0441\u0442\u043e\u0440\u0438\u0438 \u043e\u0441\u0442\u0430\u043d\u0435\u0442\u0441\u044f \u0442\u043e\u043b\u044c\u043a\u043e \u043a\u043e\u043c\u043f\u0430\u043a\u0442\u043d\u0430\u044f \u043a\u0430\u0440\u0442\u043e\u0447\u043a\u0430 \u0440\u0430\u0437\u0433\u043e\u0432\u043e\u0440\u0430."}
              </div>

              {actionLabel ? (
                <button
                  type="button"
                  onClick={canStopRecording ? onStopRecording : onStopPlayback}
                  className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-[18px] border border-[var(--voice-chip-border)] bg-[var(--voice-cta-bg)] px-4 text-sm font-semibold text-[var(--voice-overlay-text-primary)] transition duration-200 hover:-translate-y-0.5 hover:bg-[var(--voice-cta-hover)] active:translate-y-0"
                >
                  <StopCircleIcon className="h-[18px] w-[18px]" />
                  {actionLabel}
                </button>
              ) : (
                <div className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-[18px] border border-[var(--voice-chip-border)] bg-[var(--voice-panel-bg)] px-4 text-sm font-medium text-[var(--voice-overlay-text-tertiary)]">
                  {"\u041e\u0436\u0438\u0434\u0430\u0439\u0442\u0435 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u0438\u044f \u0433\u043e\u043b\u043e\u0441\u043e\u0432\u043e\u0433\u043e \u0446\u0438\u043a\u043b\u0430"}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
