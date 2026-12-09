"use client";

import { useState } from "react";
import {
  Plus,
  Users,
  DoorOpen,
  Trash2,
  Power,
  Edit3,
  Check,
  X,
} from "lucide-react";
import type { Room, Team } from "@/lib/types";

export function AdminTeamsManager({
  teams,
  rooms,
  onUpdated,
}: {
  teams: Team[];
  rooms: Room[];
  onUpdated: () => void;
}) {
  // Room creation state
  const [roomNumber, setRoomNumber] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomBuilding, setRoomBuilding] = useState("AI Innovation Block");
  const [roomCapacity, setRoomCapacity] = useState("36");

  // Team registration state
  const [teamName, setTeamName] = useState("");
  const [leaderName, setLeaderName] = useState("");
  const [leaderEmail, setLeaderEmail] = useState("");
  const [teamCode, setTeamCode] = useState("");
  const [roomId, setRoomId] = useState(rooms[0]?.id || "");
  const [membersText, setMembersText] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Edit team inline
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editRoomId, setEditRoomId] = useState<string>("");
  const [editLeader, setEditLeader] = useState<string>("");
  const [editTeamName, setEditTeamName] = useState<string>("");

  const createRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/admin/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_number: roomNumber,
        name: roomName,
        building: roomBuilding,
        capacity: Number(roomCapacity || 30),
      }),
    });
    if (res.ok) {
      setRoomNumber("");
      setRoomName("");
      onUpdated();
    } else {
      const j = await res.json();
      setError(j.error || "Could not create room");
    }
  };

  const deleteRoom = async (id: string) => {
    await fetch(`/api/admin/rooms?id=${id}`, { method: "DELETE" });
    onUpdated();
  };

  const registerTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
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
        team_code: teamCode || undefined,
        room_id: roomId || null,
        members,
      }),
    });

    if (res.ok) {
      setTeamName("");
      setLeaderName("");
      setLeaderEmail("");
      setTeamCode("");
      setMembersText("");
      onUpdated();
    } else {
      const j = await res.json();
      setError(j.error || "Failed to register team");
    }
  };

  const toggleTeamActive = async (team: Team) => {
    await fetch(`/api/admin/teams/${team.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !team.is_active }),
    });
    onUpdated();
  };

  const saveTeamEdit = async (teamId: string) => {
    await fetch(`/api/admin/teams/${teamId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        team_name: editTeamName,
        leader_name: editLeader,
        room_id: editRoomId || null,
      }),
    });
    setEditingTeamId(null);
    onUpdated();
  };

  const deleteTeam = async (teamId: string) => {
    await fetch(`/api/admin/teams/${teamId}`, { method: "DELETE" });
    onUpdated();
  };

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Register New Team */}
        <form
          onSubmit={registerTeam}
          className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-cyan-400" />
            <h3 className="text-lg font-bold text-white">
              Register Team & Generate Team ID
            </h3>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="Team Name (e.g. NeuroCoders)"
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              required
              value={leaderName}
              onChange={(e) => setLeaderName(e.target.value)}
              placeholder="Team Leader Full Name"
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            />
            <input
              type="email"
              value={leaderEmail}
              onChange={(e) => setLeaderEmail(e.target.value)}
              placeholder="Leader Email (optional)"
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            />
            <input
              type="text"
              value={teamCode}
              onChange={(e) => setTeamCode(e.target.value)}
              placeholder="Custom Team ID (blank = Auto AIA-XXX)"
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm font-mono-tech uppercase text-white"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <select
              value={roomId}
              onChange={(e) => setRoomId(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
            >
              <option value="">Select Assigned Room</option>
              {rooms.map((rm) => (
                <option key={rm.id} value={rm.id}>
                  {rm.room_number} — {rm.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={membersText}
              onChange={(e) => setMembersText(e.target.value)}
              placeholder="Team Members (comma separated)"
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

        {/* Manage Rooms */}
        <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <DoorOpen className="h-5 w-5 text-purple-400" />
            <h3 className="text-lg font-bold text-white">Arena Rooms & Labs</h3>
          </div>

          <form onSubmit={createRoom} className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="Room # (LAB-103)"
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs font-mono-tech uppercase text-white"
            />
            <input
              type="text"
              required
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Lab Name"
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
            />
            <input
              type="text"
              value={roomBuilding}
              onChange={(e) => setRoomBuilding(e.target.value)}
              placeholder="Building"
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
            />
            <div className="flex gap-2">
              <input
                type="number"
                value={roomCapacity}
                onChange={(e) => setRoomCapacity(e.target.value)}
                placeholder="Cap"
                className="w-20 rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-white"
              />
              <button
                type="submit"
                className="flex-1 rounded-xl bg-purple-600 px-3 py-2 text-xs font-bold text-white hover:bg-purple-500"
              >
                Add Room
              </button>
            </div>
          </form>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {rooms.map((rm) => (
              <div
                key={rm.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono-tech font-bold text-cyan-300">
                    {rm.room_number}
                  </span>{" "}
                  <span className="text-white">{rm.name}</span>
                  <span className="ml-2 text-slate-400">
                    ({(rm as Room & { team_count?: number }).team_count ?? 0} teams)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => deleteRoom(rm.id)}
                  className="text-rose-400 hover:text-rose-300 p-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Registered Teams Directory */}
      <div className="glass-card rounded-3xl overflow-hidden">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">
            Registered Teams ({teams.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3">Team ID</th>
                <th className="px-4 py-3">Team Name</th>
                <th className="px-4 py-3">Leader & Members</th>
                <th className="px-4 py-3">Assigned Room</th>
                <th className="px-4 py-3">Access</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {teams.map((t) => {
                const isEditing = editingTeamId === t.id;
                return (
                  <tr key={t.id} className="hover:bg-purple-500/5">
                    <td className="px-4 py-3 font-mono-tech font-bold text-cyan-300">
                      {t.team_code}
                    </td>
                    <td className="px-4 py-3 font-semibold text-white">
                      {isEditing ? (
                        <input
                          value={editTeamName}
                          onChange={(e) => setEditTeamName(e.target.value)}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                        />
                      ) : (
                        t.team_name
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <input
                          value={editLeader}
                          onChange={(e) => setEditLeader(e.target.value)}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                        />
                      ) : (
                        <div>
                          <p className="text-white text-xs font-medium">
                            Leader: {t.leader_name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {(t.participants || []).map((p) => p.full_name).join(", ")}
                          </p>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {isEditing ? (
                        <select
                          value={editRoomId}
                          onChange={(e) => setEditRoomId(e.target.value)}
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                        >
                          <option value="">Unassigned</option>
                          {rooms.map((rm) => (
                            <option key={rm.id} value={rm.id}>
                              {rm.room_number}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="rounded-lg bg-slate-800 px-2.5 py-1 font-mono-tech text-xs text-purple-200">
                          {t.room_number || "Unassigned"}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleTeamActive(t)}
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                          t.is_active
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-rose-500/15 text-rose-300"
                        }`}
                      >
                        <Power className="h-3 w-3" />
                        {t.is_active ? "Enabled" : "Disabled"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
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
                              onClick={() => setEditingTeamId(null)}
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
                              setEditRoomId(t.room_id || "");
                            }}
                            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:border-cyan-400"
                            title="Reassign Room / Edit"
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
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
