"use client";

import { useState } from "react";
import {
  Plus,
  Users,
  Trash2,
  Power,
  Edit3,
  Check,
  X,
  Search,
  Eye,
} from "lucide-react";
import { formatISTDateTime } from "@/lib/time";
import type { Room, Team } from "@/lib/types";

export function AdminTeamsManager({
  teams,
  onUpdated,
}: {
  teams: Team[];
  rooms?: (Room & { team_count?: number; active_team_count?: number })[];
  mode?: "teams" | "rooms" | "both";
  onUpdated: () => void;
}) {
  // Team registration state
  const [teamName, setTeamName] = useState("");
  const [leaderName, setLeaderName] = useState("");
  const [leaderEmail, setLeaderEmail] = useState("");
  const [leaderPhone, setLeaderPhone] = useState("");
  const [teamPassword, setTeamPassword] = useState("");
  const [membersText, setMembersText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Search & Team detail modal
  const [search, setSearch] = useState("");
  const [detailTeam, setDetailTeam] = useState<Team | null>(null);

  // Edit team inline
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editTeamName, setEditTeamName] = useState<string>("");
  const [editLeader, setEditLeader] = useState<string>("");
  const [editEmail, setEditEmail] = useState<string>("");
  const [editPassword, setEditPassword] = useState<string>("");

  const registerTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const members = membersText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch("/api/admin/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        team_name: teamName,
        leader_name: leaderName,
        leader_email: leaderEmail,
        leader_phone: leaderPhone,
        password: teamPassword || undefined,
        auto_generate_key: false,
        members,
      }),
    });

    const j = await res.json();
    if (res.ok) {
      setTeamName("");
      setLeaderName("");
      setLeaderEmail("");
      setLeaderPhone("");
      setTeamPassword("");
      setMembersText("");
      setNotice(
        `Registered team "${j.team.team_name}" (${j.team.registration_number || j.team.team_code})`
      );
      onUpdated();
    } else {
      setError(j.error || "Failed to register team");
    }
  };

  const toggleTeamActive = async (team: Team) => {
    await fetch(`/api/admin/teams/${team.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        is_active: !team.is_active,
        registration_status: !team.is_active ? "verified" : "suspended",
      }),
    });
    onUpdated();
  };

  const saveTeamEdit = async (teamId: string) => {
    setError(null);
    const res = await fetch(`/api/admin/teams/${teamId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        team_name: editTeamName,
        leader_name: editLeader,
        leader_email: editEmail,
        password: editPassword.length >= 8 ? editPassword : undefined,
      }),
    });
    if (!res.ok) {
      const j = await res.json();
      setError(j.error || "Could not update team");
      return;
    }
    setEditingTeamId(null);
    setEditPassword("");
    setNotice("Team details saved to database.");
    onUpdated();
  };

  const deleteTeam = async (teamId: string) => {
    await fetch(`/api/admin/teams/${teamId}`, { method: "DELETE" });
    if (detailTeam?.id === teamId) setDetailTeam(null);
    onUpdated();
  };

  const filteredTeams = teams.filter((t) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.team_name.toLowerCase().includes(q) ||
      t.leader_name.toLowerCase().includes(q) ||
      (t.leader_email || "").toLowerCase().includes(q) ||
      (t.team_code || "").toLowerCase().includes(q) ||
      (t.registration_number || "").toLowerCase().includes(q) ||
      (t.participants || []).some((p) => p.full_name.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/50 p-3 text-xs font-mono-tech text-emerald-200">
          {notice}
        </div>
      )}

      {/* Add Participant Team */}
      <form
        onSubmit={registerTeam}
        className="glass-card rounded-3xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-cyan-400" />
          <h3 className="text-lg font-bold text-white">
            Add Registered Team
          </h3>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <input
            type="text"
            required
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            placeholder="Team Name *"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            required
            value={leaderName}
            onChange={(e) => setLeaderName(e.target.value)}
            placeholder="Team Leader Name *"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          />
          <input
            type="email"
            required
            value={leaderEmail}
            onChange={(e) => setLeaderEmail(e.target.value)}
            placeholder="Team Email ID *"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          />
          <input
            type="password"
            minLength={8}
            value={teamPassword}
            onChange={(e) => setTeamPassword(e.target.value)}
            placeholder="Team Login Password (min 8 chars)"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            value={leaderPhone}
            onChange={(e) => setLeaderPhone(e.target.value)}
            placeholder="Leader Contact Number (optional)"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          />
          <input
            type="text"
            value={membersText}
            onChange={(e) => setMembersText(e.target.value)}
            placeholder="Additional Members (comma separated)"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-2.5 text-xs font-bold text-white hover:brightness-110"
        >
          <Plus className="h-4 w-4" /> Register Team
        </button>
      </form>

      {/* Searchable Registered Teams Table */}
      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-white">
            Registered Teams ({filteredTeams.length})
          </h3>
          <div className="relative">
            <Search className="absolute left-3 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team, leader, email..."
              className="w-64 rounded-xl border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Reg ID</th>
                <th className="px-4 py-3">Team Name & Leader</th>
                <th className="px-4 py-3">Team Email ID</th>
                <th className="px-4 py-3">Members</th>
                <th className="px-4 py-3">Registered (IST)</th>
                <th className="px-4 py-3">Account Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filteredTeams.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No registered teams found.
                  </td>
                </tr>
              ) : (
                filteredTeams.map((t) => {
                  const isEditing = editingTeamId === t.id;
                  return (
                    <tr key={t.id} className="hover:bg-purple-500/5">
                      <td className="px-4 py-3 font-mono-tech">
                        <span className="font-bold text-cyan-300 block">
                          {t.registration_number || t.team_code}
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {t.team_code}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="space-y-1">
                            <input
                              value={editTeamName}
                              onChange={(e) => setEditTeamName(e.target.value)}
                              placeholder="Team Name"
                              className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                            />
                            <input
                              value={editLeader}
                              onChange={(e) => setEditLeader(e.target.value)}
                              placeholder="Leader Name"
                              className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                            />
                          </div>
                        ) : (
                          <>
                            <span className="font-semibold text-white block">
                              {t.team_name}
                            </span>
                            <span className="text-slate-400 block">
                              {t.leader_name}
                            </span>
                          </>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isEditing ? (
                          <div className="space-y-1">
                            <input
                              type="email"
                              value={editEmail}
                              onChange={(e) => setEditEmail(e.target.value)}
                              placeholder="Team Email ID"
                              className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                            />
                            <input
                              type="password"
                              value={editPassword}
                              onChange={(e) => setEditPassword(e.target.value)}
                              placeholder="New password (optional)"
                              className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                            />
                          </div>
                        ) : (
                          <span className="text-cyan-300">
                            {t.leader_email || "—"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-[180px] text-slate-300 truncate">
                        {(t.participants || []).map((p) => p.full_name).join(", ") || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                        {formatISTDateTime(t.created_at)}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            t.is_active
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {t.is_active ? "Active" : "Disabled"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        <button
                          type="button"
                          onClick={() => setDetailTeam(t)}
                          className="rounded-lg border border-cyan-500/30 p-1.5 text-cyan-300 hover:bg-cyan-950/40"
                          title="View Team Details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleTeamActive(t)}
                          className={`rounded-lg border p-1.5 ${
                            t.is_active
                              ? "border-emerald-500/30 text-emerald-300"
                              : "border-rose-500/30 text-rose-300"
                          }`}
                          title={
                            t.is_active
                              ? "Deactivate Team Account"
                              : "Activate Team Account"
                          }
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        {isEditing ? (
                          <>
                            <button
                              type="button"
                              onClick={() => saveTeamEdit(t.id)}
                              className="rounded-lg bg-emerald-600 p-1.5 text-white"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTeamId(null);
                                setEditPassword("");
                              }}
                              className="rounded-lg bg-slate-700 p-1.5 text-white"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTeamId(t.id);
                              setEditTeamName(t.team_name);
                              setEditLeader(t.leader_name);
                              setEditEmail(t.leader_email || "");
                              setEditPassword("");
                            }}
                            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:border-cyan-400"
                            title="Edit Team"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => deleteTeam(t.id)}
                          className="rounded-lg border border-slate-700 p-1.5 text-rose-400 hover:border-rose-500"
                          title="Delete Team"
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

      {/* Individual Team Details Modal */}
      {detailTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-xl rounded-3xl border border-purple-500/40 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-lg font-bold text-white">
                  {detailTeam.team_name}
                </h4>
                <p className="font-mono-tech text-xs text-cyan-300">
                  {detailTeam.registration_number || detailTeam.team_code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailTeam(null)}
                className="rounded-lg bg-slate-800 p-1.5 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-950/70 p-3">
                <span className="text-slate-400 block">Leader</span>
                <span className="font-semibold text-white">
                  {detailTeam.leader_name}
                </span>
                {detailTeam.leader_email && (
                  <span className="block text-cyan-300">
                    {detailTeam.leader_email}
                  </span>
                )}
                {detailTeam.leader_phone && (
                  <span className="block text-slate-400">
                    {detailTeam.leader_phone}
                  </span>
                )}
              </div>
              <div className="rounded-xl bg-slate-950/70 p-3">
                <span className="text-slate-400 block">Account & Login</span>
                <span className="font-semibold text-emerald-300 uppercase">
                  {detailTeam.is_active ? "Active" : "Disabled"}
                </span>
                <span className="block text-slate-400 mt-1">
                  Created: {formatISTDateTime(detailTeam.created_at)}
                </span>
                <span className="block text-slate-400">
                  Last Login: {formatISTDateTime(detailTeam.last_login_at)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Registered Members
              </p>
              <div className="flex flex-wrap gap-1.5">
                {(detailTeam.participants || []).map((p) => (
                  <span
                    key={p.id}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-200"
                  >
                    {p.full_name} {p.is_leader ? "(Leader)" : ""}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
