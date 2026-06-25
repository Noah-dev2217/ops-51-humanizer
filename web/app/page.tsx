"use client";

import { useCallback, useRef, useState } from "react";

import PasteInput from "@/components/PasteInput";
import AttemptStream from "@/components/AttemptStream";
import ResultCard from "@/components/ResultCard";
import AttemptHistory from "@/components/AttemptHistory";
import {
  type Attempt,
  type HumanizeEvent,
  type Platform,
  type SessionStatus,
} from "@/types/humanize";

type RunStatus = "idle" | "running" | "done" | "error";

export default function Home() {
  const [text, setText] = useState("");
  const [platform, setPlatform] = useState<Platform>("reddit");

  const [status, setStatus] = useState<RunStatus>("idle");
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [maxAttempts, setMaxAttempts] = useState(5);
  const [final, setFinal] = useState<Attempt | null>(null);
  const [sessionStatus, setSessionStatus] = useState<SessionStatus | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // The original text for the run, frozen at submit (so the Original↔Final
  // toggle stays correct even if the user edits the box afterward).
  const originalRef = useRef("");

  const handleEvent = useCallback((event: HumanizeEvent) => {
    switch (event.type) {
      case "attempt":
        setMaxAttempts(event.data.maxAttempts);
        setAttempts((prev) => [...prev, event.data.attempt]);
        break;
      case "complete":
        setAttempts(event.data.attempts);
        setFinal(event.data.final);
        setSessionStatus(event.data.status);
        setStatus("done");
        break;
      case "error":
        setAttempts(event.data.attempts);
        setFinal(event.data.best);
        setSessionStatus("error");
        setErrorMessage(event.data.message);
        setStatus("error");
        break;
    }
  }, []);

  const run = useCallback(async () => {
    if (!text.trim() || status === "running") return;

    originalRef.current = text;
    setStatus("running");
    setAttempts([]);
    setFinal(null);
    setSessionStatus(null);
    setErrorMessage(null);

    let res: Response;
    try {
      res = await fetch("/api/humanize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, platform }),
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Network error.");
      setStatus("error");
      return;
    }

    if (!res.ok || !res.body) {
      let msg = `Request failed (${res.status}).`;
      try {
        const j = await res.json();
        if (j?.error) msg = j.error;
      } catch {
        /* ignore */
      }
      setErrorMessage(msg);
      setStatus("error");
      return;
    }

    // Read the SSE stream: accumulate bytes, split on blank lines, parse frames.
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let sep: number;
        while ((sep = buffer.indexOf("\n\n")) !== -1) {
          const frame = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          const line = frame.split("\n").find((l) => l.startsWith("data:"));
          if (!line) continue;
          try {
            handleEvent(JSON.parse(line.slice(5).trim()) as HumanizeEvent);
          } catch {
            /* skip malformed frame */
          }
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Stream interrupted.");
      setStatus("error");
    }
  }, [text, platform, status, handleEvent]);

  const running = status === "running";

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">
          OPS-51 — Humanizer
        </h1>
        <p className="mt-1 text-sm text-neutral-500">
          Paste a draft, pick a platform, and loop it past the AI detector until
          it passes (or 5 rewrites in).
        </p>
      </header>

      <PasteInput
        text={text}
        platform={platform}
        loading={running}
        onTextChange={setText}
        onPlatformChange={setPlatform}
        onSubmit={run}
      />

      {(running || attempts.length > 0) && (
        <section className="mt-6">
          <AttemptStream
            attempts={attempts}
            maxAttempts={maxAttempts}
            running={running}
          />
        </section>
      )}

      {errorMessage && (
        <div className="mt-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="font-medium">Error:</span> {errorMessage}
          {final && (
            <span className="mt-1 block text-red-600">
              Showing the best result reached before the failure.
            </span>
          )}
        </div>
      )}

      {final && (status === "done" || status === "error") && (
        <section className="mt-6">
          <ResultCard
            final={final}
            sessionStatus={sessionStatus}
            original={originalRef.current}
          />
        </section>
      )}

      {attempts.length > 0 && !running && (
        <section className="mt-6">
          <AttemptHistory attempts={attempts} maxAttempts={maxAttempts} />
        </section>
      )}
    </main>
  );
}
