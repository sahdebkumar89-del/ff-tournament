import React, { useEffect, useRef, useState } from "react";

/**
 * Consistent, accessible copy action used across player-facing screens.
 * Reports success only after the clipboard operation completes.
 */
export default function CopyButton({ value, label = "Copy", copiedLabel = "Copied", onCopied, className = "" }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copying, setCopying] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  async function copyValue() {
    if (value === null || value === undefined || String(value) === "" || copying) return;
    setCopying(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        await navigator.clipboard.writeText(String(value));
      } else {
        const field = document.createElement("textarea");
        field.value = String(value);
        field.setAttribute("readonly", "");
        field.style.position = "fixed";
        field.style.opacity = "0";
        document.body.appendChild(field);
        field.select();
        const copied = document.execCommand("copy");
        field.remove();
        if (!copied) throw new Error("Clipboard unavailable");
      }
      setCopied(true);
      setFailed(false);
      onCopied?.();
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setFailed(true);
      setCopied(false);
      timerRef.current = window.setTimeout(() => setFailed(false), 2400);
    } finally {
      setCopying(false);
    }
  }

  return (
    <button
      type="button"
      className={`ff-copy-button ${className}`.trim()}
      onClick={copyValue}
      disabled={copying}
      aria-busy={copying}
      aria-live="polite"
      aria-label={failed ? "Copy failed" : copied ? copiedLabel : label}
      title={failed ? "Copy failed" : copied ? copiedLabel : label}
    >
      {copied ? (
        <><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 10 4 4 8-8" /></svg><span>{copiedLabel}</span></>
      ) : failed ? (
        <><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v8m0 3v.1M4 17h12" /></svg><span>Try again</span></>
      ) : (
        <><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="9" height="10" rx="2" /><path d="M13 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2" /></svg><span>{label}</span></>
      )}
    </button>
  );
}
