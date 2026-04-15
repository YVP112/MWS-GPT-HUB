import React, { useEffect } from "react";
import { CloseIcon } from "./icons";

export function ImageLightbox({ open, src, alt = "", onClose }) {
  useEffect(() => {
    if (!open) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose?.();
      }
    }

    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || !src) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(6,12,24,0.42)] px-4 py-6 backdrop-blur-md sm:px-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-[var(--border-soft)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] shadow-[0_18px_40px_-30px_var(--shadow-color)] transition duration-200 hover:border-[var(--border-strong)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] sm:right-6 sm:top-6"
        aria-label="Close image preview"
      >
        <CloseIcon className="h-4 w-4" />
      </button>

      <div className="relative w-full max-w-[min(100vw,1120px)]" onClick={(event) => event.stopPropagation()}>
        <div className="overflow-hidden rounded-[32px] border border-[var(--border-soft)] bg-[var(--surface-elevated)] p-3 shadow-[0_36px_100px_-48px_var(--shadow-color)] sm:p-4">
          <img
            src={src}
            alt={alt || "Preview"}
            className="mx-auto block max-h-[calc(100vh-120px)] w-auto max-w-full rounded-[24px] object-contain"
          />
        </div>
      </div>
    </div>
  );
}
