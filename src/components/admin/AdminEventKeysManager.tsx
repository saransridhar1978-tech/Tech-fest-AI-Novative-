"use client";

import { useState } from "react";
import {
  KeyRound,
  RefreshCw,
  Power,
  Plus,
  Trash2,
  Sparkles,
  Copy,
  Check,
  Clock,
} from "lucide-react";
import { formatISTDateTime } from "@/lib/time";
import type { EventKey, Round, Team } from "@/lib/types";

export function AdminEventKeysManager({
  eventKeys,
  teams,
  rounds,
  onUpdated,
}: {
  eventKeys: EventKey[];
  teams: Team[];
  rounds: Round[];
  onUpdated: () => void;
}) {
  const [roundFilter, setRoundFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [bulkRound, setBulkRound] = useState<number>(
    rounds.find((r) => r.is_active)?.round_number ?? 1
  );
  const [overwriteBulk, setOverwriteBulk] = useState(false);

  // Single key assignment state
  const [singleTeamId, setSingleTeamId] = useState<string>(teams[0]?.id || "");
  const [singleRound, setSingleRound] = useState<number>(1);
  const [manualCode, setManualCode] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filteredKeys = eventKeys.filter((k) => {
    if (roundFilter !== "all" && String(k.round_number) !== roundFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        k.key_code.toLowerCase().includes(q) ||
        (k.team_name || "").toLowerCase().includes(q) ||
        (k.team_code || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleBulkGenerate = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/event-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_bulk_round",
          round_number: bulkRound,
          overwrite: overwriteBulk,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setMsg(`Generated/updated ${json.generated_count} Event Keys for Round ${bulkRound}.`);
        onUpdated();
      } else {
        setMsg(json.error || "Bulk generation failed");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleTeamId) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/event-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_single",
          team_id: singleTeamId,
          round_number: singleRound,
          key_code: manualCode || undefined,
          expires_at: expiresAt || undefined,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setManualCode("");
        setExpiresAt("");
        setMsg(`Issued key ${json.event_key?.key_code} for Round ${singleRound}.`);
        onUpdated();
      } else {
        setMsg(json.error || "Could not issue Event Key");
      }
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (key: EventKey) => {
    await fetch("/api/admin/event-keys", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: key.id, is_active: !key.is_active }),
    });
    onUpdated();
  };

  const regenerateKey = async (key: EventKey) => {
    await fetch("/api/admin/event-keys", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: key.id, regenerate: true }),
    });
    onUpdated();
  };

  const deleteKey = async (id: string) => {
    await fetch(`/api/admin/event-keys?id=${id}`, { method: "DELETE" });
    onUpdated();
  };

  const copyCode = async (key: EventKey) => {
    await navigator.clipboard.writeText(key.key_code).catch(() => {});
    setCopiedId(key.id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div className="rounded-xl border border-cyan-500/40 bg-cyan-950/40 p-3 text-xs text-cyan-200">
          {msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Bulk Round Generator */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-purple-400" />
            <h3 className="text-lg font-bold text-white">
              Bulk Round Key Generator
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Generate unique team-specific cryptographic Event Keys for all active registered teams in one click.
          </p>

          <div className="space-y-3">
            <select
              value={bulkRound}
              onChange={(e) => setBulkRound(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            >
              {rounds.map((r) => (
                <option key={r.id} value={r.round_number}>
                  Round {r.round_number}: {r.title}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={overwriteBulk}
                onChange={(e) => setOverwriteBulk(e.target.checked)}
                className="rounded border-slate-600"
              />
              Overwrite & regenerate existing keys for this round
            </label>

            <button
              type="button"
              disabled={busy || teams.length === 0}
              onClick={handleBulkGenerate}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-4 py-2.5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4" />
              Generate Keys for Round {bulkRound} ({teams.filter((t) => t.is_active).length} active teams)
            </button>
          </div>
        </div>

        {/* Single Team / Manual Key Issuance */}
        <form
          onSubmit={handleCreateSingle}
          className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Plus className="h-5 w-5 text-cyan-400" />
            <h3 className="text-lg font-bold text-white">
              Assign or Manually Create Team Event Key
            </h3>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <select
              required
              value={singleTeamId}
              onChange={(e) => setSingleTeamId(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            >
              <option value="">Select Team...</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.team_code} — {t.team_name}
                </option>
              ))}
            </select>

            <select
              value={singleRound}
              onChange={(e) => setSingleRound(Number(e.target.value))}
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            >
              {rounds.map((r) => (
                <option key={r.id} value={r.round_number}>
                  Round {r.round_number}: {r.title}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder={`Manual Key (blank = Auto KEY-R${singleRound}-XXXXXXXX)`}
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm font-mono-tech uppercase text-white"
            />

            <input
              type="datetime-local"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              title="Optional Expiration Time"
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={busy || !singleTeamId}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            <KeyRound className="h-4 w-4" /> Issue / Assign Key
          </button>
        </form>
      </div>

      {/* Keys Table */}
      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-white">
            Active & Historical Event Keys ({filteredKeys.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search key, team..."
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
            />
            <select
              value={roundFilter}
              onChange={(e) => setRoundFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
            >
              <option value="all">All Rounds</option>
              {[1, 2, 3, 4].map((rn) => (
                <option key={rn} value={String(rn)}>
                  Round {rn}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Round</th>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3">Event Key</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Usage & Last Used (IST)</th>
                <th className="px-4 py-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredKeys.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                    No Event Keys issued yet. Use the generator above to create round keys.
                  </td>
                </tr>
              ) : (
                filteredKeys.map((k) => {
                  const expired = k.expires_at && new Date(k.expires_at).getTime() <= Date.now();
                  return (
                    <tr key={k.id} className="hover:bg-purple-500/5">
                      <td className="px-4 py-3 font-bold text-purple-300">
                        Round {k.round_number}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-white">{k.team_name}</span>
                        <span className="block font-mono-tech text-[11px] text-slate-400">
                          {k.team_code}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-slate-950 px-2.5 py-1 font-mono-tech font-bold text-cyan-200">
                          <span>{k.key_code}</span>
                          <button
                            type="button"
                            onClick={() => copyCode(k)}
                            title="Copy key"
                            className="text-slate-400 hover:text-white"
                          >
                            {copiedId === k.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                            expired
                              ? "bg-amber-500/20 text-amber-300"
                              : k.is_active
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-rose-500/20 text-rose-300"
                          }`}
                        >
                          {expired ? "Expired" : k.is_active ? "Active" : "Inactive"}
                        </span>
                        {k.expires_at && (
                          <span className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                            <Clock className="h-3 w-3" /> {formatISTDateTime(k.expires_at)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <span className="font-semibold">
                          {k.usage_count > 0 ? `Used (${k.usage_count}x)` : "Unused"}
                        </span>
                        {k.last_used_at && (
                          <span className="block text-[10px] text-slate-400">
                            {formatISTDateTime(k.last_used_at)} • {k.last_used_by}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => regenerateKey(k)}
                          title="Regenerate key"
                          className="rounded-lg border border-cyan-500/30 p-1.5 text-cyan-300 hover:bg-cyan-950/50"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleActive(k)}
                          title={k.is_active ? "Deactivate" : "Activate"}
                          className={`rounded-lg border p-1.5 ${
                            k.is_active
                              ? "border-amber-500/30 text-amber-300 hover:bg-amber-950/50"
                              : "border-emerald-500/30 text-emerald-300 hover:bg-emerald-950/50"
                          }`}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteKey(k.id)}
                          title="Delete key"
                          className="rounded-lg border border-rose-500/30 p-1.5 text-rose-300 hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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
    </div>
  );
}
