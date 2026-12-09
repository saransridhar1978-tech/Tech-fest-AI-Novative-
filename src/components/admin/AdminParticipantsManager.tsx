"use client";

import { useState } from "react";
import { UserPlus, Search, Edit3, Trash2, Check, X } from "lucide-react";
import { formatISTDateTime } from "@/lib/time";
import type { Participant, Team } from "@/lib/types";

export function AdminParticipantsManager({
  participants,
  teams,
  onUpdated,
}: {
  participants: Participant[];
  teams: Team[];
  onUpdated: () => void;
}) {
  const [search, setSearch] = useState("");
  const [teamFilter, setTeamFilter] = useState("all");

  // Add member form
  const [teamId, setTeamId] = useState(teams[0]?.id || "");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [department, setDepartment] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Edit inline state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editDept, setEditDept] = useState("");

  const teamMap = new Map(teams.map((t) => [t.id, t]));

  const filtered = participants.filter((p) => {
    if (teamFilter !== "all" && p.team_id !== teamFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const tm = teamMap.get(p.team_id);
      return (
        p.full_name.toLowerCase().includes(q) ||
        (p.email || "").toLowerCase().includes(q) ||
        (p.phone || "").toLowerCase().includes(q) ||
        (tm?.team_name || "").toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/participants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        team_id: teamId,
        full_name: fullName,
        email,
        phone,
        department,
      }),
    });
    if (res.ok) {
      setFullName("");
      setEmail("");
      setPhone("");
      setDepartment("");
      onUpdated();
    } else {
      const j = await res.json();
      setError(j.error || "Failed to add participant");
    }
  };

  const saveEdit = async (id: string) => {
    await fetch("/api/admin/participants", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        full_name: editName,
        email: editEmail,
        phone: editPhone,
        department: editDept,
      }),
    });
    setEditingId(null);
    onUpdated();
  };

  const deleteMember = async (id: string) => {
    const res = await fetch(`/api/admin/participants?id=${id}`, { method: "DELETE" });
    if (!res.ok) {
      const j = await res.json();
      setError(j.error || "Could not remove participant");
    } else {
      onUpdated();
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <form onSubmit={handleAdd} className="glass-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <UserPlus className="h-5 w-5 text-cyan-400" />
          <h3 className="text-lg font-bold text-white">Add Individual Participant</h3>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            required
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          >
            <option value="">Select Team...</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.team_code} — {t.team_name}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Full Name *"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email Address"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Contact Number"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="Dept / Year"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              disabled={!teamId}
              className="rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </div>
      </form>

      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-white">
            All Registered Participants ({filtered.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, phone..."
                className="rounded-xl border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-white"
              />
            </div>
            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
            >
              <option value="all">All Teams</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.team_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Participant Name</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Team & Room</th>
                <th className="px-4 py-3">Email & Contact</th>
                <th className="px-4 py-3">Dept</th>
                <th className="px-4 py-3">Registered (IST)</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No participants match the current filters.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const tm = teamMap.get(p.team_id);
                  const isEdit = editingId === p.id;
                  return (
                    <tr key={p.id} className="hover:bg-purple-500/5">
                      <td className="px-4 py-3 font-semibold text-white">
                        {isEdit ? (
                          <input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="rounded border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-white"
                          />
                        ) : (
                          p.full_name
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            p.is_leader
                              ? "bg-purple-500/20 text-purple-200"
                              : "bg-slate-800 text-slate-300"
                          }`}
                        >
                          {p.is_leader ? "Leader" : "Member"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        <span className="font-semibold text-white">
                          {tm?.team_name || "—"}
                        </span>
                        <span className="block font-mono-tech text-[11px] text-cyan-300">
                          {tm?.team_code} • Room {tm?.room_number || "TBA"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {isEdit ? (
                          <div className="space-y-1">
                            <input
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              placeholder="Email"
                              className="block rounded border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-white"
                            />
                            <input
                              value={editPhone}
                              onChange={(e) => setEditPhone(e.target.value)}
                              placeholder="Phone"
                              className="block rounded border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-white"
                            />
                          </div>
                        ) : (
                          <>
                            <span>{p.email || "—"}</span>
                            {p.phone && (
                              <span className="block text-slate-400">{p.phone}</span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-300">
                        {isEdit ? (
                          <input
                            value={editDept}
                            onChange={(e) => setEditDept(e.target.value)}
                            className="w-24 rounded border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-white"
                          />
                        ) : (
                          p.department || "—"
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-400">
                        {formatISTDateTime(p.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right space-x-1">
                        {isEdit ? (
                          <>
                            <button
                              type="button"
                              onClick={() => saveEdit(p.id)}
                              className="rounded-lg bg-emerald-600 p-1.5 text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="rounded-lg bg-slate-700 p-1.5 text-white"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(p.id);
                                setEditName(p.full_name);
                                setEditEmail(p.email || "");
                                setEditPhone(p.phone || "");
                                setEditDept(p.department || "");
                              }}
                              className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:border-cyan-400"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                            {!p.is_leader && (
                              <button
                                type="button"
                                onClick={() => deleteMember(p.id)}
                                className="rounded-lg border border-rose-500/30 p-1.5 text-rose-300 hover:bg-rose-950/50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </>
                        )}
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
