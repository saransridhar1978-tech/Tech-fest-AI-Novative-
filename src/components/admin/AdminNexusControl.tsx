"use client";

import { useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Lock,
  RefreshCw,
  Save,
  Shield,
  Sparkles,
  Unlock,
} from "lucide-react";
import type { SecurityKeySlug, Team } from "@/lib/types";

export interface AdminNexusPayload {
  vault_config: {
    vault_title: string;
    master_password_hint: string;
    key_sequence: SecurityKeySlug[];
    key_clues: Record<string, { symbol: string; label: string; clue: string }>;
    is_finale_enabled: boolean;
  };
  team_keys: Array<{
    id: string;
    team_id: string;
    round_number: 1 | 2 | 3 | 4 | 5;
    key_slug: SecurityKeySlug;
    key_name: string;
    key_token: string;
    awarded_reason: string;
    awarded_at: string;
    revoked: boolean;
    team_name: string;
    team_code: string;
  }>;
  blacksite_progress: Array<{
    team_id: string;
    team_name: string;
    team_code: string;
    started_at: string | null;
    deadline_at: string | null;
    current_level: number;
    completed_levels: number[];
    wrong_attempts: number;
    score_points: number;
    is_completed: boolean;
    timed_out: boolean;
    completed_at: string | null;
  }>;
  vault_unlocks: Array<{
    team_id: string;
    team_name: string;
    team_code: string;
    sequence_verified: boolean;
    attempts: number;
    vault_status: "locked" | "sequence_ready" | "unlocked";
    unlocked_at: string | null;
  }>;
}

const KEY_LABELS: Record<SecurityKeySlug, { rn: number; name: string }> = {
  creativity_key: { rn: 1, name: "Creativity Key" },
  vision_key: { rn: 2, name: "Vision Key" },
  intelligence_key: { rn: 3, name: "Intelligence Key" },
  cipher_key: { rn: 4, name: "Cipher Key" },
  mastermind_key: { rn: 5, name: "Mastermind Key" },
};

const ORDERED_SLUGS: SecurityKeySlug[] = [
  "creativity_key",
  "vision_key",
  "intelligence_key",
  "cipher_key",
  "mastermind_key",
];

export function AdminNexusControl({
  teams,
  nexusAdmin,
  onUpdated,
}: {
  teams: Team[];
  nexusAdmin?: AdminNexusPayload;
  onUpdated: () => void;
}) {
  const cfg = nexusAdmin?.vault_config;
  const [vaultTitle, setVaultTitle] = useState(
    cfg?.vault_title || "THE FINAL OVERRIDE – DEFEAT NEXUS"
  );
  const [hint, setHint] = useState(cfg?.master_password_hint || "");
  const [newPassword, setNewPassword] = useState("");
  const [isFinaleEnabled, setIsFinaleEnabled] = useState(
    cfg?.is_finale_enabled ?? true
  );
  const [keyClues, setKeyClues] = useState<
    Record<string, { symbol: string; label: string; clue: string }>
  >(cfg?.key_clues || {});
  const [savingConfig, setSavingConfig] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const saveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/nexus", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vault_title: vaultTitle,
          master_password_hint: hint,
          new_master_password: newPassword || undefined,
          key_sequence: cfg?.key_sequence || ORDERED_SLUGS,
          key_clues: keyClues,
          is_finale_enabled: isFinaleEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.error || "Failed to update Vault settings.");
        return;
      }
      setNewPassword("");
      setNotice("Nexus Final Vault settings updated cleanly!");
      onUpdated();
    } finally {
      setSavingConfig(false);
    }
  };

  const runTeamAction = async (
    action: "award_key" | "revoke_key" | "reset_blacksite" | "reset_vault",
    teamId: string,
    roundNumber?: number
  ) => {
    const tag = `${action}:${teamId}:${roundNumber || ""}`;
    setBusyAction(tag);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/nexus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, teamId, roundNumber }),
      });
      if (res.ok) {
        setNotice(`Action (${action}) applied successfully.`);
        onUpdated();
      }
    } finally {
      setBusyAction(null);
    }
  };

  const teamKeys = nexusAdmin?.team_keys || [];
  const blacksiteRows = nexusAdmin?.blacksite_progress || [];
  const vaultUnlocks = nexusAdmin?.vault_unlocks || [];

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-2xl border border-cyan-500/40 bg-cyan-950/40 px-4 py-3 text-xs font-semibold text-cyan-200">
          {notice}
        </div>
      )}

      {/* Team 5-Key Matrix + Blacksite + Final Vault Status */}
      <div className="glass-card rounded-3xl overflow-hidden border border-purple-500/30">
        <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-cyan-300" />
            <h3 className="text-lg font-bold text-white">
              Guardian 5-Key Matrix, Blacksite Progress & Final Vault Unlocks
            </h3>
          </div>
          <span className="text-xs text-slate-400">
            {vaultUnlocks.filter((v) => v.vault_status === "unlocked").length}{" "}
            team(s) defeated NEXUS
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Team</th>
                <th className="px-3 py-3 text-center">R1 Creativity</th>
                <th className="px-3 py-3 text-center">R2 Vision</th>
                <th className="px-3 py-3 text-center">R3 Intel</th>
                <th className="px-3 py-3 text-center">R4 Cipher</th>
                <th className="px-3 py-3 text-center">R5 Master</th>
                <th className="px-3 py-3">R4 Blacksite</th>
                <th className="px-3 py-3">Final Vault</th>
                <th className="px-4 py-3 text-right">Reset Tools</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {teams.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                    No registered teams yet.
                  </td>
                </tr>
              ) : (
                teams.map((t) => {
                  const bs = blacksiteRows.find((b) => b.team_id === t.id);
                  const vu = vaultUnlocks.find((v) => v.team_id === t.id);

                  return (
                    <tr key={t.id} className="hover:bg-purple-500/5">
                      <td className="px-4 py-3">
                        <p className="font-bold text-white">{t.team_name}</p>
                        <p className="font-mono-tech text-[11px] text-cyan-300">
                          {t.team_code}
                        </p>
                      </td>

                      {ORDERED_SLUGS.map((slug) => {
                        const meta = KEY_LABELS[slug];
                        const row = teamKeys.find(
                          (k) =>
                            k.team_id === t.id &&
                            k.key_slug === slug &&
                            !k.revoked
                        );
                        return (
                          <td key={slug} className="px-3 py-3 text-center">
                            <button
                              type="button"
                              disabled={busyAction !== null}
                              onClick={() =>
                                runTeamAction(
                                  row ? "revoke_key" : "award_key",
                                  t.id,
                                  meta.rn
                                )
                              }
                              title={
                                row
                                  ? `Click to revoke ${meta.name}`
                                  : `Click to award ${meta.name}`
                              }
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold border transition ${
                                row
                                  ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-rose-500/20 hover:border-rose-400"
                                  : "border-slate-700 bg-slate-900 text-slate-400 hover:border-cyan-400 hover:text-cyan-200"
                              }`}
                            >
                              {row ? (
                                <>
                                  <CheckCircle2 className="h-3 w-3" /> Earned
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3 w-3" /> Grant
                                </>
                              )}
                            </button>
                          </td>
                        );
                      })}

                      <td className="px-3 py-3">
                        {bs ? (
                          <div>
                            <span
                              className={`font-mono-tech font-bold ${
                                bs.is_completed
                                  ? "text-emerald-300"
                                  : bs.timed_out
                                  ? "text-rose-300"
                                  : "text-cyan-300"
                              }`}
                            >
                              {Array.isArray(bs.completed_levels)
                                ? bs.completed_levels.length
                                : 0}
                              /5 Locks • {Number(bs.score_points)}/40
                            </span>
                            <p className="text-[10px] text-slate-400">
                              {bs.is_completed
                                ? "Conquered"
                                : bs.timed_out
                                ? "Timed Out"
                                : `On Lock ${bs.current_level}`}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-500">Not entered</span>
                        )}
                      </td>

                      <td className="px-3 py-3">
                        {vu?.vault_status === "unlocked" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            <Unlock className="h-3 w-3" /> HQ UNLOCKED
                          </span>
                        ) : vu?.sequence_verified ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-400/50 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                            <Sparkles className="h-3 w-3" /> Seq Ready
                          </span>
                        ) : (
                          <span className="text-slate-500">Locked</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => runTeamAction("reset_blacksite", t.id)}
                          className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:border-amber-400 hover:text-amber-200"
                        >
                          <RefreshCw className="inline h-3 w-3 mr-1" />
                          R4
                        </button>
                        <button
                          type="button"
                          onClick={() => runTeamAction("reset_vault", t.id)}
                          className="rounded-lg border border-slate-700 px-2.5 py-1 text-[11px] text-slate-300 hover:border-rose-400 hover:text-rose-200"
                        >
                          Vault
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Vault Master Password, Finale Toggle & Key Clue Configuration */}
      <form
        onSubmit={saveConfig}
        className="glass-card rounded-3xl border border-purple-500/30 p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-amber-300" />
            <h3 className="text-lg font-bold text-white">
              ORBIT AI Final Override Vault Settings
            </h3>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={isFinaleEnabled}
              onChange={(e) => setIsFinaleEnabled(e.target.checked)}
              className="rounded border-slate-700 bg-slate-900"
            />
            Final Override Vault Active for Teams
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Vault Title
            </label>
            <input
              type="text"
              value={vaultTitle}
              onChange={(e) => setVaultTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              Rotate Master Override Password (leave blank to keep current)
            </label>
            <input
              type="text"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="e.g. ORBIT"
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm font-mono-tech text-white uppercase"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Decoded Sequence Hint (only shown to teams after placing all 5 keys)
          </label>
          <input
            type="text"
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-5">
          {ORDERED_SLUGS.map((slug, i) => {
            const c = keyClues[slug] || { symbol: "", label: "", clue: "" };
            return (
              <div
                key={slug}
                className="rounded-2xl border border-slate-800 bg-slate-950/60 p-3 space-y-2"
              >
                <p className="text-[11px] font-bold text-cyan-300">
                  Slot {i + 1}: {KEY_LABELS[slug].name}
                </p>
                <input
                  type="text"
                  maxLength={6}
                  value={c.symbol}
                  onChange={(e) =>
                    setKeyClues((prev) => ({
                      ...prev,
                      [slug]: { ...c, symbol: e.target.value },
                    }))
                  }
                  placeholder="Symbol"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-center font-orbitron text-sm font-black text-amber-300"
                />
                <input
                  type="text"
                  value={c.clue}
                  onChange={(e) =>
                    setKeyClues((prev) => ({
                      ...prev,
                      [slug]: { ...c, clue: e.target.value },
                    }))
                  }
                  placeholder="Clue text"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                />
              </div>
            );
          })}
        </div>

        <button
          type="submit"
          disabled={savingConfig}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          {savingConfig ? "Saving..." : "Save Final Vault Configuration"}
        </button>
      </form>
    </div>
  );
}
