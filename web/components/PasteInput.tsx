"use client";

import { useEffect, useRef, useState } from "react";

import DetectionMeter from "@/components/DetectionMeter";
import { PLATFORM_CONFIGS } from "@/lib/platform-configs";
import { PLATFORMS, type DetectorResult, type Platform } from "@/types/humanize";

interface Props {
  text: string;
  platform: Platform;
  loading: boolean;
  onTextChange: (v: string) => void;
  onPlatformChange: (v: Platform) => void;
  onSubmit: () => void;
}

export default function PasteInput({
  text,
  platform,
  loading,
  onTextChange,
  onPlatformChange,
  onSubmit,
}: Props) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // Preview pass-state from the live meter — drives the button label only.
  const [previewPassing, setPreviewPassing] = useState(false);

  // Auto-resize: grow with content, never below ~200px.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, 200)}px`;
  }, [text]);

  const handlePreview = (r: DetectorResult | null) =>
    setPreviewPassing(!!r && r.score >= r.threshold);

  const buttonLabel = loading
    ? "Humanizing…"
    : previewPassing
      ? "Already passing — humanize anyway"
      : "Humanize";

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-4 shadow-sm">
      <label className="mb-1 block text-sm font-medium text-neutral-700">
        Draft
      </label>
      <textarea
        ref={ref}
        value={text}
        disabled={loading}
        onChange={(e) => onTextChange(e.target.value)}
        placeholder="Paste the message you want to humanize…"
        className="min-h-[200px] w-full resize-none rounded-md border border-neutral-300 p-3 text-sm leading-relaxed outline-none focus:border-neutral-500 disabled:bg-neutral-50 disabled:text-neutral-500"
      />

      <div className="mt-3">
        <label className="flex items-center gap-2 text-sm text-neutral-700">
          <span className="font-medium">Platform</span>
          <select
            value={platform}
            disabled={loading}
            onChange={(e) => onPlatformChange(e.target.value as Platform)}
            className="rounded-md border border-neutral-300 px-2 py-1.5 text-sm outline-none focus:border-neutral-500 disabled:bg-neutral-50"
          >
            {PLATFORMS.map((p) => (
              <option key={p} value={p}>
                {PLATFORM_CONFIGS[p].label} · pass ≥ {PLATFORM_CONFIGS[p].threshold}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Live detection meter — preview only, between the dropdown and the button. */}
      <div className="mt-3">
        <DetectionMeter text={text} platform={platform} onResult={handlePreview} />
      </div>

      <div className="mt-3 flex justify-end">
        <button
          type="button"
          onClick={onSubmit}
          disabled={loading || text.trim().length === 0}
          className="inline-flex items-center gap-2 rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
        >
          {loading && (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
          )}
          {buttonLabel}
        </button>
      </div>
    </div>
  );
}
