"use client";

import { useState } from "react";
import {
  Upload,
  CheckCircle2,
  Lock,
  FileImage,
  Film,
  FileText,
  KeyRound,
  Sparkles,
  AlertCircle,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { formatISTDateTime } from "@/lib/time";
import type { PortalConfig, Round, Submission } from "@/lib/types";
import { Arena3DStage } from "@/components/three/Arena3DStage";

const CHAPTER_KEY_NAME: Record<number, string> = {
  1: "CREATIVITY KEY",
  2: "VISION KEY",
  3: "INTELLIGENCE KEY",
  4: "CIPHER KEY",
  5: "MASTERMIND KEY",
};

export function SubmissionRoundPanel({
  round,
  existingSubmission,
  portalConfig,
  onSubmitted,
}: {
  round: Round;
  existingSubmission: Submission | null;
  portalConfig?: PortalConfig;
  serverNow?: string;
  onSubmitted: () => void;
}) {
  const [title, setTitle] = useState(existingSubmission?.title || "");
  const [promptText, setPromptText] = useState(
    existingSubmission?.prompt_text || ""
  );
  const [explanation, setExplanation] = useState(
    existingSubmission?.explanation || ""
  );
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canResubmit =
    !existingSubmission ||
    round.allow_resubmission ||
    existingSubmission.allow_resubmit_override;

  const isVideoRound =
    round.round_type === "submission_video" ||
    (!round.round_type && round.round_number === 2);

  const isPitchRound =
    round.round_type === "innovation_pitch" ||
    (!round.round_type && round.round_number === 5);

  const isTimerEnded = round.timer?.status === "ended";
  const portalAllowSubmissions = portalConfig?.allow_submissions !== false;

  const submissionsClosed =
    !round.is_enabled ||
    !round.submissions_open ||
    !portalAllowSubmissions ||
    isTimerEnded;

  const acceptFormats = isVideoRound
    ? ".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
    : isPitchRound
    ? ".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
    : ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";

  const chapterKeyName = CHAPTER_KEY_NAME[round.round_number] || null;

  const showInstructions = portalConfig?.show_instructions !== false;
  const showAssets = portalConfig?.show_reference_assets !== false;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!file) {
      setError("Please select a file to upload.");
      return;
    }

    setUploading(true);
    setProgress(0);

    try {
      // Check if Supabase Signed Upload is active (bypasses Vercel 4.5MB limit for large videos)
      const prepRes = await fetch("/api/participant/submissions/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundNumber: round.round_number,
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
          fileSize: file.size,
        }),
      });
      const prepJson = await prepRes.json();
      if (!prepRes.ok) {
        throw new Error(prepJson.error || "Upload pre-check failed");
      }

      if (prepJson.mode === "supabase_signed" && prepJson.signedUrl) {
        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("PUT", prepJson.signedUrl);
          xhr.setRequestHeader(
            "Content-Type",
            file.type || "application/octet-stream"
          );
          xhr.upload.onprogress = (evt) => {
            if (evt.lengthComputable) {
              setProgress(Math.round((evt.loaded / evt.total) * 100));
            }
          };
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve();
            } else {
              reject(new Error(`Storage upload failed (${xhr.status})`));
            }
          };
          xhr.onerror = () => reject(new Error("Network error during storage upload"));
          xhr.send(file);
        });

        const recordRes = await fetch("/api/participant/submissions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roundNumber: round.round_number,
            title,
            promptText,
            explanation,
            storagePath: prepJson.storagePath,
            fileName: file.name,
            mimeType: file.type || "application/octet-stream",
            fileSize: file.size,
          }),
        });
        const recordJson = await recordRes.json();
        if (!recordRes.ok) {
          throw new Error(recordJson.error || "Failed to save submission record");
        }
        setSuccess(
          recordJson.message || "Submission uploaded and recorded securely!"
        );
        setFile(null);
      } else {
        const fd = new FormData();
        fd.append("roundNumber", String(round.round_number));
        fd.append("title", title);
        fd.append("promptText", promptText);
        fd.append("explanation", explanation);
        fd.append("file", file);

        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open("POST", "/api/participant/submissions");
          xhr.upload.onprogress = (evt) => {
            if (evt.lengthComputable) {
              setProgress(Math.round((evt.loaded / evt.total) * 100));
            }
          };
          xhr.onload = () => {
            try {
              const resp = JSON.parse(xhr.responseText || "{}");
              if (xhr.status >= 200 && xhr.status < 300) {
                setSuccess(
                  resp.message || "Submission uploaded and recorded securely!"
                );
                setFile(null);
                resolve();
              } else {
                reject(new Error(resp.error || "Upload failed"));
              }
            } catch {
              reject(new Error("Upload failed"));
            }
          };
          xhr.onerror = () => reject(new Error("Network error during upload"));
          xhr.send(fd);
        });
      }

      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const sculptureVariant =
    round.round_number === 1
      ? "meme_prism"
      : isVideoRound
      ? "movie_reel"
      : "image_sculpture";

  return (
    <div className="animate-page-enter space-y-6">
      {/* Header, Unique Round 3D Sculpture & Availability */}
      <div className="grid gap-5 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 glass-card glass-card-hover rounded-3xl p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-600/20 border border-purple-500/35 px-3 py-1 text-xs font-bold uppercase tracking-wider text-purple-200">
                <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                Chapter {round.round_number}
              </span>
              {chapterKeyName && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/40 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
                  <KeyRound className="h-3 w-3 text-amber-300" />
                  Reward: {chapterKeyName}
                </span>
              )}
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                submissionsClosed
                  ? "bg-rose-500/20 text-rose-300 border border-rose-500/35"
                  : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
              }`}
            >
              {submissionsClosed ? "Submissions Closed" : "Submissions Open"}
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            {round.title}
          </h2>
          {round.theme && (
            <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/25 p-4">
              <p className="text-[11px] font-bold uppercase tracking-widest text-cyan-300">
                {round.round_number === 1
                  ? "Active Meme Theme"
                  : isVideoRound
                  ? "Video Challenge Topic"
                  : isPitchRound
                  ? "Innovation Mission Theme"
                  : "Challenge Focus"}
              </p>
              <p className="mt-1 text-base sm:text-lg font-bold text-white">
                {round.theme}
              </p>
              {round.topic && (
                <p className="mt-0.5 text-xs text-slate-300">{round.topic}</p>
              )}
            </div>
          )}
          {round.description && (
            <p className="text-sm text-slate-300">{round.description}</p>
          )}
        </div>

        <div className="lg:col-span-5 glass-card glass-card-hover rounded-3xl p-5 flex flex-col justify-between space-y-4">
          <div className="rounded-2xl border border-purple-500/30 bg-slate-950/55 p-2">
            <Arena3DStage variant={sculptureVariant} className="h-36 sm:h-40 w-full" />
          </div>
          <div className="rounded-2xl border border-cyan-500/30 bg-slate-950/80 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-cyan-300">
                <ShieldCheck className="h-4 w-4 text-purple-400" />
                Round Availability
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  submissionsClosed
                    ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                    : round.timer?.status === "paused"
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                }`}
              >
                {submissionsClosed
                  ? "Closed"
                  : round.timer?.status === "paused"
                  ? "Paused by Admin"
                  : "Open"}
              </span>
            </div>
            <p className="text-xs text-slate-300">
              {round.timer?.ends_at && round.timer.status === "running" ? (
                <>
                  Submission Window Closes:{" "}
                  <strong className="text-white font-mono-tech">
                    {formatISTDateTime(round.timer.ends_at)}
                  </strong>
                </>
              ) : submissionsClosed ? (
                "Submission window is closed. Wait for an Arena Administrator update."
              ) : (
                "Round deadline and timer are synchronized centrally by Arena Command."
              )}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <span className="text-slate-400 block">Allowed Formats</span>
              <span className="font-mono-tech font-bold text-white uppercase">
                {(round.allowed_formats || []).join(", ")}
              </span>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <span className="text-slate-400 block">Limits</span>
              <span className="font-mono-tech font-bold text-cyan-300">
                Max {round.max_file_size_mb} MB
                {isVideoRound && round.video_duration_limit_sec
                  ? ` • ${round.video_duration_limit_sec}s`
                  : ""}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Instructions & Reference Materials */}
      <div className="grid gap-6 lg:grid-cols-12">
        {(showInstructions || showAssets) && (
          <div className="lg:col-span-5 space-y-5">
            {showInstructions && (
              <div className="glass-card rounded-3xl p-6 space-y-3">
                <h3 className="text-base font-bold text-white">
                  Instructions & Rules
                </h3>
                <div className="space-y-2.5">
                  {(round.instructions || []).map((inst) => (
                    <div
                      key={inst.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"
                    >
                      <p className="text-xs font-bold text-purple-300">
                        {inst.step_order}. {inst.title}
                      </p>
                      <p className="mt-1 text-xs text-slate-300">{inst.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {showAssets && (
              <div className="glass-card rounded-3xl p-6 space-y-3">
                <h3 className="text-base font-bold text-white">
                  {round.round_number === 3
                    ? "Target Reference Image (Recreate This!)"
                    : "Reference Materials"}
                </h3>
                {(round.reference_assets || []).length === 0 ? (
                  <p className="text-xs text-slate-400">
                    No reference materials uploaded for this round yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(round.reference_assets || []).map((asset) => (
                      <div
                        key={asset.id}
                        className="rounded-2xl border border-cyan-500/25 bg-slate-950/70 p-3 space-y-2"
                      >
                        <p className="text-xs font-bold text-cyan-200">
                          {asset.title}
                        </p>
                        {asset.caption && (
                          <p className="text-[11px] text-slate-400">
                            {asset.caption}
                          </p>
                        )}
                        {asset.mime_type.startsWith("video/") ? (
                          <video
                            src={`/api/files/${asset.storage_path}`}
                            controls
                            className="w-full max-h-60 rounded-xl bg-black"
                          />
                        ) : (
                          <img
                            src={`/api/files/${asset.storage_path}`}
                            alt={asset.title}
                            className="w-full max-h-72 object-contain rounded-xl bg-slate-950"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Submission Upload Box */}
        <div
          className={`${
            showInstructions || showAssets ? "lg:col-span-7" : "lg:col-span-12"
          } glass-card rounded-3xl p-6 space-y-5`}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              {isVideoRound ? (
                <Film className="h-5 w-5 text-cyan-400" />
              ) : isPitchRound ? (
                <FileText className="h-5 w-5 text-amber-300" />
              ) : (
                <FileImage className="h-5 w-5 text-purple-400" />
              )}
              Submit Your Entry
            </h3>
            {existingSubmission && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3 py-1 text-xs font-bold text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Submitted ({existingSubmission.status})
              </span>
            )}
          </div>

          {success && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-500/40 bg-emerald-950/50 p-4 text-sm text-emerald-200">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
              <span>{success}</span>
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-rose-500/40 bg-rose-950/50 p-4 text-sm text-rose-200">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {existingSubmission && (
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>
                  Uploaded:{" "}
                  <strong className="text-white">
                    {existingSubmission.file_name}
                  </strong>
                </span>
                <span>
                  {formatISTDateTime(existingSubmission.submitted_at)}
                </span>
              </div>
              {existingSubmission.mime_type.startsWith("video/") ? (
                <video
                  src={`/api/files/${existingSubmission.file_path}`}
                  controls
                  className="w-full max-h-60 rounded-xl bg-black"
                />
              ) : existingSubmission.mime_type === "application/pdf" ||
                existingSubmission.file_name.toLowerCase().endsWith(".pdf") ? (
                <div className="flex items-center justify-between rounded-xl border border-amber-400/30 bg-amber-950/20 p-4">
                  <div className="flex items-center gap-2.5 text-xs text-amber-100">
                    <FileText className="h-6 w-6 text-amber-300 shrink-0" />
                    <span className="font-semibold truncate">
                      {existingSubmission.file_name}
                    </span>
                  </div>
                  <a
                    href={`/api/files/${existingSubmission.file_path}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-xl bg-amber-500/20 border border-amber-400/40 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/30"
                  >
                    Open Pitch Deck (PDF)
                  </a>
                </div>
              ) : (
                <img
                  src={`/api/files/${existingSubmission.file_path}`}
                  alt="Team submission"
                  className="w-full max-h-60 object-contain rounded-xl bg-black"
                />
              )}
              {existingSubmission.score !== null && (
                <div className="rounded-xl bg-emerald-950/40 border border-emerald-500/30 p-3 text-xs text-emerald-200">
                  Awarded Score:{" "}
                  <strong className="font-mono-tech text-sm">
                    {existingSubmission.score}
                  </strong>
                  {existingSubmission.evaluator_comment && (
                    <p className="mt-1 text-slate-300">
                      Evaluator Note: {existingSubmission.evaluator_comment}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {submissionsClosed ? (
            <div className="rounded-2xl border border-rose-500/30 bg-rose-950/30 p-5 text-center space-y-2">
              <Lock className="mx-auto h-7 w-7 text-rose-400" />
              <p className="text-sm font-bold text-white">
                Submissions are currently closed
              </p>
              <p className="text-xs text-slate-400">
                Wait for an Arena Administrator to open submissions or start the round timer.
              </p>
            </div>
          ) : !canResubmit ? (
            <div className="rounded-2xl border border-cyan-500/30 bg-cyan-950/20 p-5 text-center space-y-2">
              <Clock className="mx-auto h-7 w-7 text-cyan-400" />
              <p className="text-sm font-bold text-white">
                Submission Locked & Confirmed
              </p>
              <p className="text-xs text-slate-300">
                Your entry is safely stored. Resubmissions require Administrator approval.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {(isVideoRound || isPitchRound) && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                    {isPitchRound ? "AI Innovation Pitch Title *" : "Video Title *"}
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={
                      isPitchRound
                        ? "Enter your ORBIT AI innovation solution title"
                        : "Enter your AI short film title"
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                  {isPitchRound
                    ? "AI Innovation Architecture & Pitch Summary *"
                    : "Your Original AI Prompt *"}
                </label>
                <textarea
                  rows={4}
                  required
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  placeholder={
                    isPitchRound
                      ? "Explain the real-world problem, AI model/agent pipeline, impact on ORBIT AI, and deployment plan..."
                      : "Paste the exact prompt you used to generate this AI creation..."
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                  {isVideoRound
                    ? "Director Notes (Optional)"
                    : "Explanation / Caption Notes (Optional)"}
                </label>
                <textarea
                  rows={2}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  placeholder="Briefly describe your AI tools or creative concept..."
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="rounded-2xl border-2 border-dashed border-purple-500/45 bg-slate-950/55 p-5 text-center space-y-2 transition hover:border-purple-400/80 hover:bg-purple-950/20">
                <Upload className="mx-auto h-7 w-7 text-purple-400" />
                <p className="text-xs text-slate-300">
                  Select file ({(round.allowed_formats || []).join(", ").toUpperCase()}) • Max {round.max_file_size_mb} MB
                </p>
                <input
                  type="file"
                  accept={acceptFormats}
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="mx-auto block text-xs text-slate-300 file:mr-3 file:rounded-xl file:border-0 file:bg-purple-600 file:px-4 file:py-2 file:text-xs file:font-bold file:text-white hover:file:bg-purple-500"
                />
                {file && (
                  <p className="text-xs font-semibold text-cyan-300">
                    Selected: {file.name} ({(file.size / (1024 * 1024)).toFixed(2)} MB)
                  </p>
                )}
              </div>

              {uploading && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-cyan-300">
                    <span>Uploading to AI NOVATIVE Vault...</span>
                    <span className="font-mono-tech">{progress}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-purple-500 to-cyan-400 transition-all duration-150"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={uploading || !file}
                className="btn-arena-glow w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                {uploading
                  ? `Uploading (${progress}%)...`
                  : existingSubmission
                  ? "Upload Resubmission"
                  : "Submit Final Entry"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
