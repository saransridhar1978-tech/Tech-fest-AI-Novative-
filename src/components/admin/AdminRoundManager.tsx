"use client";

import { useState } from "react";
import {
  Save,
  Upload,
  Trash2,
  Plus,
  CheckCircle2,
  Eye,
  Lock,
  Unlock,
  RefreshCw,
} from "lucide-react";
import type { Round } from "@/lib/types";

export function AdminRoundManager({
  rounds,
  onUpdated,
}: {
  rounds: Round[];
  onUpdated: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(rounds[0]?.id || "");
  const current = rounds.find((r) => r.id === selectedId) ?? rounds[0];

  const [title, setTitle] = useState(current?.title || "");
  const [subtitle, setSubtitle] = useState(current?.subtitle || "");
  const [theme, setTheme] = useState(current?.theme || "");
  const [topic, setTopic] = useState(current?.topic || "");
  const [description, setDescription] = useState(current?.description || "");
  const [durationMin, setDurationMin] = useState(
    String(Math.round((current?.duration_seconds || 1800) / 60))
  );
  const [maxFileSize, setMaxFileSize] = useState(
    String(current?.max_file_size_mb || 25)
  );
  const [videoLimit, setVideoLimit] = useState(
    String(current?.video_duration_limit_sec || 60)
  );
  const [maxScore, setMaxScore] = useState(String(current?.max_score || 100));
  const [instructions, setInstructions] = useState(
    (current?.instructions || []).map((i) => ({
      title: i.title,
      content: i.content,
    }))
  );

  // Asset upload states
  const [assetTitle, setAssetTitle] = useState("");
  const [assetCaption, setAssetCaption] = useState("");
  const [assetType, setAssetType] = useState<"image" | "video" | "example_meme">(
    "image"
  );
  const [replaceActive, setReplaceActive] = useState(false);
  const [assetFile, setAssetFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // New round creation form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newRoundNumber, setNewRoundNumber] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newSubtitle, setNewSubtitle] = useState("");
  const [newType, setNewType] = useState<
    "submission_image" | "submission_video" | "escape_room"
  >("submission_image");
  const [newTheme, setNewTheme] = useState("");
  const [newDurationMin, setNewDurationMin] = useState("30");
  const [creatingRound, setCreatingRound] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectRound = (r: Round) => {
    setSelectedId(r.id);
    setTitle(r.title);
    setSubtitle(r.subtitle || "");
    setTheme(r.theme || "");
    setTopic(r.topic || "");
    setDescription(r.description || "");
    setDurationMin(String(Math.round(r.duration_seconds / 60)));
    setMaxFileSize(String(r.max_file_size_mb));
    setVideoLimit(String(r.video_duration_limit_sec || 60));
    setMaxScore(String(r.max_score));
    setInstructions(
      (r.instructions || []).map((i) => ({ title: i.title, content: i.content }))
    );
    setReplaceActive(r.round_number === 3);
    setFeedback(null);
  };

  if (!current && !showCreateForm) {
    return (
      <div className="glass-card rounded-2xl p-6 text-center space-y-3">
        <p className="text-sm text-slate-300">No competition rounds configured.</p>
        <button
          type="button"
          onClick={() => setShowCreateForm(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white"
        >
          <Plus className="h-4 w-4" /> Create Round
        </button>
      </div>
    );
  }

  const createRound = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || creatingRound) return;
    setCreatingRound(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/rounds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          round_number: newRoundNumber ? Number(newRoundNumber) : undefined,
          title: newTitle.trim(),
          subtitle: newSubtitle.trim() || null,
          round_type: newType,
          theme: newTheme.trim() || null,
          duration_seconds: Math.max(1, Number(newDurationMin || 30)) * 60,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback(json.error || "Failed to create round");
        return;
      }
      setNewTitle("");
      setNewSubtitle("");
      setNewTheme("");
      setNewRoundNumber("");
      setShowCreateForm(false);
      setFeedback(`Round ${json.round.round_number} created!`);
      if (json.round?.id) setSelectedId(json.round.id);
      onUpdated();
    } finally {
      setCreatingRound(false);
    }
  };

  const deleteRound = async (roundId: string) => {
    const res = await fetch(`/api/admin/rounds/${roundId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setConfirmDeleteId(null);
      setFeedback("Round deleted permanently.");
      onUpdated();
    }
  };

  const saveRoundDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/rounds/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          subtitle,
          theme,
          topic,
          description,
          duration_seconds: Math.max(1, Number(durationMin || 30)) * 60,
          max_file_size_mb: Math.max(1, Number(maxFileSize || 25)),
          video_duration_limit_sec:
            current.round_number === 2 ? Number(videoLimit || 60) : null,
          max_score: Number(maxScore || 100),
          instructions,
        }),
      });
      if (res.ok) {
        setFeedback("Round configuration saved & synced to participants!");
        onUpdated();
      }
    } finally {
      setSaving(false);
    }
  };

  const quickToggle = async (patch: Record<string, boolean>) => {
    await fetch(`/api/admin/rounds/${current.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    onUpdated();
  };

  const handleAssetUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetFile) return;
    setUploading(true);
    setFeedback(null);
    try {
      const prepRes = await fetch("/api/admin/reference-assets/upload-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roundId: current.id,
          fileName: assetFile.name,
          mimeType: assetFile.type,
          fileSize: assetFile.size,
        }),
      });
      const prepJson = await prepRes.json();
      if (!prepRes.ok) {
        setFeedback(prepJson.error || "Upload initialization failed");
        return;
      }

      let res: Response;
      if (prepJson.mode === "supabase_signed" && prepJson.signedUrl) {
        const putRes = await fetch(prepJson.signedUrl, {
          method: "PUT",
          headers: { "Content-Type": assetFile.type },
          body: assetFile,
        });
        if (!putRes.ok) {
          setFeedback(`Storage upload failed (${putRes.status})`);
          return;
        }
        res = await fetch("/api/admin/reference-assets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            roundId: current.id,
            title: assetTitle || assetFile.name,
            caption: assetCaption,
            assetType,
            replaceActive,
            storagePath: prepJson.storagePath,
            mimeType: assetFile.type,
            fileSize: assetFile.size,
          }),
        });
      } else {
        const fd = new FormData();
        fd.append("roundId", current.id);
        fd.append("title", assetTitle || assetFile.name);
        fd.append("caption", assetCaption);
        fd.append("assetType", assetType);
        fd.append("replaceActive", String(replaceActive));
        fd.append("file", assetFile);

        res = await fetch("/api/admin/reference-assets", {
          method: "POST",
          body: fd,
        });
      }

      if (res.ok) {
        setAssetTitle("");
        setAssetCaption("");
        setAssetFile(null);
        setFeedback("Reference asset uploaded and pushed live!");
        onUpdated();
      } else {
        const err = await res.json();
        setFeedback(err.error || "Upload failed");
      }
    } finally {
      setUploading(false);
    }
  };

  const toggleAssetActive = async (assetId: string, makeExclusive: boolean, isActive: boolean) => {
    await fetch(`/api/admin/reference-assets/${assetId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        makeExclusive ? { makeExclusiveActive: true } : { is_active: isActive }
      ),
    });
    onUpdated();
  };

  const deleteAsset = async (assetId: string) => {
    await fetch(`/api/admin/reference-assets/${assetId}`, {
      method: "DELETE",
    });
    onUpdated();
  };

  return (
    <div className="space-y-6">
      {/* Round Selector Pills & Create Round Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {rounds.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => selectRound(r)}
              className={`rounded-2xl border px-4 py-2.5 text-sm font-semibold transition ${
                current?.id === r.id
                  ? "border-cyan-400 bg-gradient-to-r from-purple-600/30 to-cyan-500/20 text-white shadow-lg"
                  : "border-slate-800 bg-slate-900/60 text-slate-300 hover:border-purple-500/40"
              }`}
            >
              Round {r.round_number}: {r.title}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setShowCreateForm(!showCreateForm)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-4 py-2.5 text-xs font-bold text-white shadow-md"
        >
          <Plus className="h-4 w-4" /> Create Round
        </button>
      </div>

      {showCreateForm && (
        <form
          onSubmit={createRound}
          className="glass-card rounded-3xl border border-cyan-500/35 p-5 grid gap-3 sm:grid-cols-6 items-end"
        >
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Round # (auto if blank)
            </label>
            <input
              type="number"
              min={1}
              value={newRoundNumber}
              onChange={(e) => setNewRoundNumber(e.target.value)}
              placeholder={String((rounds[rounds.length - 1]?.round_number || 0) + 1)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Round Title *
            </label>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. AI Agents Showdown"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Format Type
            </label>
            <select
              value={newType}
              onChange={(e) =>
                setNewType(
                  e.target.value as
                    | "submission_image"
                    | "submission_video"
                    | "escape_room"
                )
              }
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            >
              <option value="submission_image">Image Submission</option>
              <option value="submission_video">Video Submission</option>
              <option value="escape_room">Escape Room / Quiz</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-300 mb-1">
              Duration (min)
            </label>
            <input
              type="number"
              min={1}
              value={newDurationMin}
              onChange={(e) => setNewDurationMin(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            disabled={creatingRound}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {creatingRound ? "Creating..." : "Save New Round"}
          </button>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={newSubtitle}
              onChange={(e) => setNewSubtitle(e.target.value)}
              placeholder="Subtitle (optional)"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              value={newTheme}
              onChange={(e) => setNewTheme(e.target.value)}
              placeholder="Theme / Topic (optional)"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
          </div>
        </form>
      )}

      {current && (
      <>

      {/* Quick Control Bar */}
      <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => quickToggle({ is_enabled: !current.is_enabled })}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              current.is_enabled
                ? "bg-emerald-600/20 text-emerald-300 border border-emerald-500/40"
                : "bg-slate-800 text-slate-400 border border-slate-700"
            }`}
          >
            {current.is_enabled ? "Round Enabled" : "Round Disabled"}
          </button>

          <button
            type="button"
            onClick={() => quickToggle({ is_active: !current.is_active })}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              current.is_active
                ? "bg-cyan-600 text-white shadow-md shadow-cyan-500/25"
                : "bg-slate-800 text-slate-300 border border-slate-700 hover:border-cyan-400"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            {current.is_active ? "Currently Active Round" : "Set As Active Round"}
          </button>

          <button
            type="button"
            onClick={() =>
              quickToggle({ submissions_open: !current.submissions_open })
            }
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              current.submissions_open
                ? "bg-purple-600/25 text-purple-200 border border-purple-500/40"
                : "bg-rose-950/60 text-rose-300 border border-rose-500/30"
            }`}
          >
            {current.submissions_open ? (
              <>
                <Unlock className="h-3.5 w-3.5" /> Submissions Open
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5" /> Submissions Closed
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              quickToggle({ allow_resubmission: !current.allow_resubmission })
            }
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              current.allow_resubmission
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                : "bg-slate-800 text-slate-400 border border-slate-700"
            }`}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Resubmission: {current.allow_resubmission ? "Allowed" : "Locked"}
          </button>

          {confirmDeleteId === current.id ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => deleteRound(current.id)}
                className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white"
              >
                Confirm Delete Round
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-xl bg-slate-800 px-3 py-2 text-xs text-slate-300"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(current.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-950/30 px-3.5 py-2 text-xs font-bold text-rose-300 hover:bg-rose-950/60"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete Round
            </button>
          )}
        </div>

        {feedback && (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="h-4 w-4" />
            {feedback}
          </span>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Round Metadata & Instructions Form */}
        <form
          onSubmit={saveRoundDetails}
          className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-4"
        >
          <h3 className="text-lg font-bold text-white">
            Round {current.round_number} Settings & Instructions
          </h3>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Round Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Subtitle
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                {current.round_number === 1
                  ? "Meme Theme"
                  : current.round_number === 2
                  ? "Video Challenge Topic"
                  : "Theme / Challenge Focus"}
              </label>
              <input
                type="text"
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Sub-Topic / Requirements Summary
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Description
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Duration (min)
              </label>
              <input
                type="number"
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm font-mono-tech text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Max File (MB)
              </label>
              <input
                type="number"
                value={maxFileSize}
                onChange={(e) => setMaxFileSize(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm font-mono-tech text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Max Score
              </label>
              <input
                type="number"
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm font-mono-tech text-white"
              />
            </div>
            {current.round_number === 2 && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Max Video (sec)
                </label>
                <input
                  type="number"
                  value={videoLimit}
                  onChange={(e) => setVideoLimit(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm font-mono-tech text-white"
                />
              </div>
            )}
          </div>

          {/* Step-by-step Instructions */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-purple-300">
                Round Instructions
              </span>
              <button
                type="button"
                onClick={() =>
                  setInstructions([
                    ...instructions,
                    { title: `Step ${instructions.length + 1}`, content: "" },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg bg-purple-600/20 px-2.5 py-1 text-xs font-semibold text-purple-200 hover:bg-purple-600/35"
              >
                <Plus className="h-3.5 w-3.5" /> Add Step
              </button>
            </div>

            {instructions.map((inst, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={inst.title}
                    onChange={(e) => {
                      const copy = [...instructions];
                      copy[idx].title = e.target.value;
                      setInstructions(copy);
                    }}
                    placeholder="Step title"
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setInstructions(instructions.filter((_, i) => i !== idx))
                    }
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-950/60"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={inst.content}
                  onChange={(e) => {
                    const copy = [...instructions];
                    copy[idx].content = e.target.value;
                    setInstructions(copy);
                  }}
                  placeholder="Instruction details..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg transition hover:brightness-110 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save Round Changes"}
          </button>
        </form>

        {/* Reference Images / Videos / Examples Manager */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-5">
          <div>
            <h3 className="text-lg font-bold text-white">
              Reference Images & Materials
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {current.round_number === 3
                ? "Upload or replace the target challenge image. Only active images are visible to participants."
                : "Upload example memes, reference videos, or visual guides for participants."}
            </p>
          </div>

          <form onSubmit={handleAssetUpload} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
            <input
              type="text"
              value={assetTitle}
              onChange={(e) => setAssetTitle(e.target.value)}
              placeholder="Asset Title (e.g. Target Cyber City)"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={assetCaption}
              onChange={(e) => setAssetCaption(e.target.value)}
              placeholder="Caption / Hint for participants"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={assetType}
                onChange={(e) =>
                  setAssetType(
                    e.target.value as "image" | "video" | "example_meme"
                  )
                }
                className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              >
                <option value="image">Reference Image</option>
                <option value="example_meme">Example Meme</option>
                <option value="video">Reference Video</option>
              </select>
              <label className="flex items-center gap-2 text-xs text-slate-300 px-2">
                <input
                  type="checkbox"
                  checked={replaceActive}
                  onChange={(e) => setReplaceActive(e.target.checked)}
                />
                Replace existing active
              </label>
            </div>
            <input
              type="file"
              accept="image/*,video/mp4,video/webm,video/quicktime"
              onChange={(e) => setAssetFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-purple-600/30 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-purple-200"
            />
            <button
              type="submit"
              disabled={!assetFile || uploading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? "Uploading..." : "Upload Reference Asset"}
            </button>
          </form>

          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {(current.reference_assets || []).map((asset) => (
              <div
                key={asset.id}
                className={`rounded-2xl border p-3 space-y-2 ${
                  asset.is_active
                    ? "border-cyan-500/40 bg-cyan-950/15"
                    : "border-slate-800 bg-slate-950/50 opacity-70"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-white">{asset.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {asset.asset_type} • {asset.is_active ? "Visible to Teams" : "Hidden"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {current.round_number === 3 ? (
                      <button
                        type="button"
                        onClick={() => toggleAssetActive(asset.id, true, true)}
                        className="rounded-lg bg-cyan-600/25 px-2 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-600/40"
                      >
                        Set Only Active
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          toggleAssetActive(asset.id, false, !asset.is_active)
                        }
                        className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200"
                      >
                        {asset.is_active ? "Hide" : "Show"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => deleteAsset(asset.id)}
                      className="rounded-lg p-1 text-rose-400 hover:bg-rose-950/60"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {asset.mime_type.startsWith("video/") ? (
                  <video
                    src={`/api/files/${asset.storage_path}`}
                    controls
                    className="w-full max-h-40 rounded-xl bg-black"
                  />
                ) : (
                  <img
                    src={`/api/files/${asset.storage_path}`}
                    alt={asset.title}
                    className="w-full max-h-40 object-contain rounded-xl bg-slate-950"
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
