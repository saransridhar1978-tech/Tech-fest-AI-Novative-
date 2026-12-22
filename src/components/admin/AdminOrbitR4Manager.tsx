"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Edit3,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  Shield,
  Trash2,
  Trophy,
} from "lucide-react";
import type {
  OrbitR4QuestionAdmin,
  OrbitR4SubroundRow,
} from "@/lib/orbit-r4-service";
import type { Team } from "@/lib/types";

export interface AdminOrbitR4Payload {
  subrounds: OrbitR4SubroundRow[];
  questions: OrbitR4QuestionAdmin[];
  team_states: Array<{
    team_id: string;
    team_name: string;
    team_code: string;
    story_started: boolean;
    current_subround: number;
    completed_subrounds: number[];
    earned_keys: Record<string, { token: string; key_name: string }>;
    question_score: number;
    total_score: number;
    master_key_submitted: string | null;
    master_unlocked: boolean;
    master_unlocked_at: string | null;
  }>;
  master_config: {
    vault_title: string;
    master_hint: string;
  };
}

export function AdminOrbitR4Manager({
  orbitAdmin,
  teams,
  onUpdated,
}: {
  orbitAdmin?: AdminOrbitR4Payload;
  teams: Team[];
  onUpdated: () => void;
}) {
  const [activeSr, setActiveSr] = useState<number>(1);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Selected subround config fields
  const currentSr = orbitAdmin?.subrounds.find(
    (s) => s.subround_number === activeSr
  );
  const [srTitle, setSrTitle] = useState(currentSr?.title || "");
  const [srDesc, setSrDesc] = useState(currentSr?.description || "");
  const [srDialogue, setSrDialogue] = useState(currentSr?.intro_dialogue || "");
  const [srKeyName, setSrKeyName] = useState(currentSr?.key_name || "");
  const [srKeyFragment, setSrKeyFragment] = useState(
    currentSr?.key_fragment || ""
  );
  const [srActive, setSrActive] = useState(currentSr?.is_active ?? false);

  // Add/Edit Question Modal Form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [qOrder, setQOrder] = useState("1");
  const [qTitle, setQTitle] = useState("");
  const [qPrompt, setQPrompt] = useState("");
  const [qClue, setQClue] = useState("");
  const [qAnswer, setQAnswer] = useState("");
  const [qAliases, setQAliases] = useState("");
  const [qExplanation, setQExplanation] = useState("");
  const [qPoints, setQPoints] = useState("2");

  // Master Vault Config
  const [vaultTitle, setVaultTitle] = useState(
    orbitAdmin?.master_config?.vault_title || "ORBIT AI MASTER KEY VAULT"
  );
  const [masterHint, setMasterHint] = useState(
    orbitAdmin?.master_config?.master_hint || ""
  );
  const [newMasterAnswer, setNewMasterAnswer] = useState("");

  const selectSubroundTab = (num: number) => {
    setActiveSr(num);
    const found = orbitAdmin?.subrounds.find((s) => s.subround_number === num);
    if (found) {
      setSrTitle(found.title);
      setSrDesc(found.description);
      setSrDialogue(found.intro_dialogue);
      setSrKeyName(found.key_name);
      setSrKeyFragment(found.key_fragment);
      setSrActive(found.is_active);
    }
    const existingQs = (orbitAdmin?.questions || []).filter(
      (q) => q.subround_number === num
    );
    setEditingId(null);
    setQOrder(String(existingQs.length + 1));
    setQTitle("");
    setQPrompt("");
    setQClue("");
    setQAnswer("");
    setQAliases("");
    setQExplanation("");
    setQPoints("2");
  };

  const loadQuestionIntoForm = (q: OrbitR4QuestionAdmin) => {
    setEditingId(q.id);
    setQOrder(String(q.question_order));
    setQTitle(q.title);
    setQPrompt(q.prompt);
    setQClue(q.clue_text || "");
    setQAnswer(q.correct_answer);
    setQAliases((q.accepted_aliases || []).join(", "));
    setQExplanation(q.explanation || "");
    setQPoints(String(q.points));
  };

  const postAction = async (payload: Record<string, unknown>, okMsg: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/orbit-r4", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice(json.error || "Operation failed.");
        return false;
      }
      setNotice(okMsg);
      onUpdated();
      return true;
    } finally {
      setBusy(false);
    }
  };

  const srQuestions = (orbitAdmin?.questions || []).filter(
    (q) => q.subround_number === activeSr
  );

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-2xl border border-[#F38C2B]/40 bg-[#121B36] px-4 py-3 text-xs font-semibold text-[#E7D7BA]">
          {notice}
        </div>
      )}

      {/* Sub-Round Selector Tabs (1..4 including Reserved Configurable Sub-Round 4) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(orbitAdmin?.subrounds || []).map((sr) => (
          <button
            key={sr.subround_number}
            type="button"
            onClick={() => selectSubroundTab(sr.subround_number)}
            className={`rounded-2xl border p-3.5 text-left transition ${
              activeSr === sr.subround_number
                ? "border-[#F38C2B] bg-[#1B274A]/90"
                : "border-[#E7D7BA]/25 bg-[#121B36] hover:border-[#F38C2B]/40"
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-mono-tech font-bold">
              <span className="text-[#E7D7BA]">SUB-ROUND {sr.subround_number}</span>
              <span
                className={
                  sr.is_active ? "text-emerald-300" : "text-amber-300"
                }
              >
                {sr.is_active ? "ACTIVE" : "RESERVED"}
              </span>
            </div>
            <p className="text-xs font-bold text-white truncate mt-1">
              {sr.title}
            </p>
            <p className="text-[11px] text-slate-400 truncate">
              Key: {sr.key_name}
            </p>
          </button>
        ))}
      </div>

      {/* Sub-Round & Key Configurator */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void postAction(
            {
              action: "save_subround",
              subround_number: activeSr,
              title: srTitle,
              description: srDesc,
              intro_dialogue: srDialogue,
              key_name: srKeyName,
              key_fragment: srKeyFragment,
              is_active: srActive,
            },
            `Sub-Round ${activeSr} configuration saved!`
          );
        }}
        className="glass-card rounded-3xl border border-[#F38C2B]/40 p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#F38C2B]" />
            Configure Sub-Round {activeSr} & Barrier Key
          </h3>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-white">
            <input
              type="checkbox"
              checked={srActive}
              onChange={(e) => setSrActive(e.target.checked)}
              className="rounded border-[#E7D7BA]/25"
            />
            Sub-Round Active for Participants
          </label>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={srTitle}
            onChange={(e) => setSrTitle(e.target.value)}
            placeholder="Sub-round title"
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={srKeyName}
            onChange={(e) => setSrKeyName(e.target.value)}
            placeholder="Key Name"
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={srKeyFragment}
            onChange={(e) => setSrKeyFragment(e.target.value)}
            placeholder="Key Fragment (e.g. O)"
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs font-mono-tech text-amber-300"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={srDesc}
            onChange={(e) => setSrDesc(e.target.value)}
            placeholder="Barrier Description"
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={srDialogue}
            onChange={(e) => setSrDialogue(e.target.value)}
            placeholder="NEXUS Intro Clip Dialogue"
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F38C2B] to-[#F38C2B] px-4 py-2 text-xs font-bold text-white"
        >
          <Save className="h-3.5 w-3.5" /> Save Sub-Round {activeSr} Settings
        </button>
      </form>

      {/* Admin Questions Bank (Correct Answers & Explanations Strictly Admin-Only!) */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 glass-card rounded-3xl p-5 space-y-3">
          <h3 className="text-base font-bold text-white">
            Sub-Round {activeSr} Questions ({srQuestions.length})
          </h3>
          {srQuestions.length === 0 ? (
            <p className="text-xs text-amber-300">
              No questions added yet for Sub-Round {activeSr}. Use the form on the
              right when you are ready to add questions.
            </p>
          ) : (
            <div className="space-y-2.5">
              {srQuestions.map((q) => (
                <div
                  key={q.id}
                  className="rounded-2xl border border-[#E7D7BA]/25 bg-[#121B36] p-3.5 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">
                      #{q.question_order} — {q.title} ({q.points} pts)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => loadQuestionIntoForm(q)}
                        className="rounded-lg border border-[#E7D7BA]/25 p-1 text-slate-300 hover:border-[#F38C2B]/40"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void postAction(
                            { action: "delete_question", id: q.id },
                            "Question deleted."
                          )
                        }
                        className="rounded-lg border border-[#E7D7BA]/25 p-1 text-rose-300 hover:border-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="text-slate-300">{q.prompt}</p>
                  <p className="text-emerald-300 font-mono-tech">
                    Answer: {q.correct_answer}
                    {q.accepted_aliases?.length
                      ? ` (aliases: ${q.accepted_aliases.join(", ")})`
                      : ""}
                  </p>
                  {q.explanation && (
                    <p className="text-slate-400 italic">
                      Explanation: {q.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await postAction(
              {
                action: "save_question",
                id: editingId,
                subround_number: activeSr,
                question_order: Number(qOrder || 1),
                title: qTitle,
                prompt: qPrompt,
                clue_text: qClue,
                correct_answer: qAnswer,
                accepted_aliases: qAliases,
                explanation: qExplanation,
                points: Number(qPoints || 2),
              },
              editingId ? "Question updated!" : "Question added!"
            );
            if (ok) selectSubroundTab(activeSr);
          }}
          className="lg:col-span-5 glass-card rounded-3xl p-5 space-y-3"
        >
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Plus className="h-4 w-4 text-[#F38C2B]" />
            {editingId ? "Edit Question" : `Add Question to Sub-Round ${activeSr}`}
          </h3>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={1}
              value={qOrder}
              onChange={(e) => setQOrder(e.target.value)}
              placeholder="Order"
              className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
            />
            <input
              type="number"
              min={0}
              value={qPoints}
              onChange={(e) => setQPoints(e.target.value)}
              placeholder="Points"
              className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
            />
          </div>

          <input
            type="text"
            required
            value={qTitle}
            onChange={(e) => setQTitle(e.target.value)}
            placeholder="Question Title"
            className="w-full rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
          />
          <textarea
            rows={2}
            required
            value={qPrompt}
            onChange={(e) => setQPrompt(e.target.value)}
            placeholder="Question Prompt"
            className="w-full rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={qClue}
            onChange={(e) => setQClue(e.target.value)}
            placeholder="Participant Clue (optional)"
            className="w-full rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            required
            value={qAnswer}
            onChange={(e) => setQAnswer(e.target.value)}
            placeholder="Exact Correct Answer (Admin-Only)"
            className="w-full rounded-xl border border-emerald-500/40 bg-[#121B36] px-3 py-2 text-xs font-mono-tech text-emerald-200"
          />
          <input
            type="text"
            value={qAliases}
            onChange={(e) => setQAliases(e.target.value)}
            placeholder="Accepted aliases (comma separated)"
            className="w-full rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={qExplanation}
            onChange={(e) => setQExplanation(e.target.value)}
            placeholder="Admin-Only Answer Explanation"
            className="w-full rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
          />

          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-gradient-to-r from-[#F38C2B] to-[#F38C2B] py-2.5 text-xs font-bold text-white"
          >
            {editingId ? "Update Question" : "Save Question"}
          </button>
        </form>
      </div>

      {/* Live Participant Round 4 Progress & Master Key Submissions Table */}
      <div className="glass-card rounded-3xl overflow-hidden border border-[#F38C2B]/40">
        <div className="p-5 border-b border-[#E7D7BA]/25 flex items-center justify-between">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-300" />
            Live Round 4 Progress, Keys & Master Key Submissions
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E7D7BA]/25 bg-[#121B36] uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Barriers Cleared</th>
                <th className="px-4 py-3">Keys Earned</th>
                <th className="px-4 py-3">R4 Score</th>
                <th className="px-4 py-3">Master Key</th>
                <th className="px-4 py-3 text-right">Reset</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {teams.map((t) => {
                const st = (orbitAdmin?.team_states || []).find(
                  (x) => x.team_id === t.id
                );
                const doneCount = Array.isArray(st?.completed_subrounds)
                  ? st!.completed_subrounds.length
                  : 0;
                const keyCount = st?.earned_keys
                  ? Object.keys(st.earned_keys).length
                  : 0;
                return (
                  <tr key={t.id} className="hover:bg-[#F38C2B]/5">
                    <td className="px-4 py-3">
                      <p className="font-bold text-white">{t.team_name}</p>
                      <p className="font-mono-tech text-[11px] text-[#F38C2B]">
                        {t.team_code}
                      </p>
                    </td>
                    <td className="px-4 py-3 font-mono-tech text-slate-200">
                      {st?.story_started ? `${doneCount} cleared` : "Not started"}
                    </td>
                    <td className="px-4 py-3 font-mono-tech text-emerald-300">
                      {keyCount} Key(s)
                    </td>
                    <td className="px-4 py-3 font-mono-tech font-bold text-[#F38C2B]">
                      {Number(st?.total_score ?? 0)} / 40
                    </td>
                    <td className="px-4 py-3">
                      {st?.master_unlocked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" /> RESTORED (
                          {st.master_key_submitted})
                        </span>
                      ) : (
                        <span className="text-slate-500">Locked</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          void postAction(
                            { action: "reset_team", teamId: t.id },
                            `Reset Round 4 state for ${t.team_name}.`
                          )
                        }
                        className="rounded-lg border border-[#E7D7BA]/25 px-2.5 py-1 text-[11px] text-slate-300 hover:border-rose-400 hover:text-rose-200"
                      >
                        <RefreshCw className="inline h-3 w-3 mr-1" /> Reset R4
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Master Key Vault Config */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void postAction(
            {
              action: "save_master_config",
              vault_title: vaultTitle,
              master_hint: masterHint,
              new_master_answer: newMasterAnswer || undefined,
            },
            "Master Key Vault settings updated!"
          );
          setNewMasterAnswer("");
        }}
        className="glass-card rounded-3xl p-5 space-y-3"
      >
        <h3 className="text-base font-bold text-white flex items-center gap-2">
          <Shield className="h-4 w-4 text-amber-300" />
          Round 4 Master Key Vault Settings
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={vaultTitle}
            onChange={(e) => setVaultTitle(e.target.value)}
            placeholder="Vault Title"
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={newMasterAnswer}
            onChange={(e) => setNewMasterAnswer(e.target.value)}
            placeholder="Set New Master Answer (leave blank to keep)"
            className="rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs font-mono-tech text-white uppercase"
          />
        </div>
        <input
          type="text"
          value={masterHint}
          onChange={(e) => setMasterHint(e.target.value)}
          placeholder="Master Key Hint"
          className="w-full rounded-xl border border-[#E7D7BA]/25 bg-[#121B36] px-3 py-2 text-xs text-white"
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
        >
          Save Master Vault Configuration
        </button>
      </form>
    </div>
  );
}
