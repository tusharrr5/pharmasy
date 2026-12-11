"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";

type Labels = { file: string; upload: string; uploading: string; processing: string; cancel: string };

/** Uploads with XMLHttpRequest so that real upload progress can be shown. */
export function ImportUploader({ labels }: { labels: Labels }) {
  const router = useRouter();
  const [progress, setProgress] = useState<number | null>(null);
  const [stage, setStage] = useState<"idle" | "uploading" | "processing">("idle");
  const [error, setError] = useState<string | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) {
      setError(labels.file);
      return;
    }
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", "/admin/import/upload");
    xhr.responseType = "json";
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) setProgress(Math.round((ev.loaded / ev.total) * 100));
    };
    xhr.upload.onload = () => setStage("processing");
    xhr.onload = () => {
      xhrRef.current = null;
      const body = xhr.response as { jobId?: string; error?: string } | null;
      if (xhr.status === 200 && body?.jobId) {
        router.push(`/admin/import/${body.jobId}`);
        return;
      }
      setStage("idle");
      setProgress(null);
      setError(body?.error ?? `Upload failed (${xhr.status})`);
    };
    xhr.onerror = () => {
      xhrRef.current = null;
      setStage("idle");
      setProgress(null);
      setError("Network error. Please try again.");
    };
    setStage("uploading");
    setProgress(0);
    xhr.send(fd);
  }

  function cancel() {
    xhrRef.current?.abort();
    xhrRef.current = null;
    setStage("idle");
    setProgress(null);
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3" data-testid="import-upload-form">
      {error ? <Alert variant="danger"><span data-testid="upload-error">{error}</span></Alert> : null}
      <div className="space-y-1">
        <Label htmlFor="file">{labels.file}</Label>
        <Input id="file" name="file" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required disabled={stage !== "idle"} />
      </div>
      {stage !== "idle" ? (
        <div className="space-y-1" aria-live="polite">
          <p className="text-sm font-medium">{stage === "uploading" ? `${labels.uploading} ${progress ?? 0}%` : labels.processing}</p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ?? 0}>
            <div className="h-full bg-brand transition-all" style={{ width: `${stage === "processing" ? 100 : (progress ?? 0)}%` }} />
          </div>
        </div>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={stage !== "idle"} data-testid="upload-button">{labels.upload}</Button>
        {stage === "uploading" ? <Button type="button" variant="outline" onClick={cancel}>{labels.cancel}</Button> : null}
      </div>
    </form>
  );
}
