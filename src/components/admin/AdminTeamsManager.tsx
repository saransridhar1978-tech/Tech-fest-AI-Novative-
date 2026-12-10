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
  Search,
  Eye,
  KeyRound,
} from "lucide-react";
import { formatISTDateTime } from "@/lib/time";
import type { Room, Team } from "@/lib/types";

export function AdminTeamsManager({
  teams,
  rooms,
  mode = "both",
  onUpdated,
}: {
  teams: Team[];
  rooms: (Room & { team_count?: number; active_team_count?: number })[];
  mode?: "teams" | "rooms" | "both";
  onUpdated: () => void;
}) {
  // Room creation & editing state
  const [roomNumber, setRoomNumber] = useState("");
  const [roomName, setRoomName] = useState("");
  const [roomBuilding, setRoomBuilding] = useState("AI Innovation Block");
  const [roomCapacity, setRoomCapacity] = useState("30");
  const [roomAssignedRound, setRoomAssignedRound] = useState("1");

  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editRmNumber, setEditRmNumber] = useState("");
  const [editRmName, setEditRmName] = useState("");
  const [editRmRound, setEditRmRound] = useState("1");
  const [editRmCap, setEditRmCap] = useState("30");

  // Team registration state
  const [teamName, setTeamName] = useState("");
  const [leaderName, setLeaderName] = useState("");
  const [leaderEmail, setLeaderEmail] = useState("");
  const [leaderPhone, setLeaderPhone] = useState("");
  const [regNumber, setRegNumber] = useState("");
  const [roomId, setRoomId] = useState(rooms[0]?.id || "");
  const [membersText, setMembersText] = useState("");
  const [autoIssueKey, setAutoIssueKey] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Search & Team detail modal
  const [search, setSearch] = useState("");
  const [detailTeam, setDetailTeam] = useState<Team | null>(null);

  // Edit team inline
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editRoomId, setEditRoomId] = useState<string>("");
  const [editLeader, setEditLeader] = useState<string>("");
  const [editTeamName, setEditTeamName] = useState<string>("");
  const [editRegStatus, setEditRegStatus] = useState<string>("registered");

  const createRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const res = await fetch("/api/admin/rooms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room_number: roomNumber,
        name: roomName,
        building: roomBuilding,
        capacity: Number(roomCapacity || 30),
        assigned_round_number: Number(roomAssignedRound || 1),
        is_active: true,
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

  const toggleRoomActive = async (rm: Room) => {
    setError(null);
    const res = await fetch("/api/admin/rooms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rm.id, is_active: !rm.is_active }),
    });
    if (res.ok) onUpdated();
  };

  const saveRoomEdit = async (rmId: string) => {
    setError(null);
    const res = await fetch("/api/admin/rooms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: rmId,
        room_number: editRmNumber,
        name: editRmName,
        assigned_round_number: Number(editRmRound || 1),
        capacity: Number(editRmCap || 30),
      }),
    });
    if (!res.ok) {
      const j = await res.json();
      setError(j.error || "Could not update Room ID");
      return;
    }
    setEditingRoomId(null);
    onUpdated();
  };

  const deleteRoom = async (id: string) => {
    await fetch(`/api/admin/rooms?id=${id}`, { method: "DELETE" });
    onUpdated();
  };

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
        registration_number: regNumber || undefined,
        room_id: roomId || null,
        auto_generate_key: autoIssueKey,
        members,
      }),
    });

    const j = await res.json();
    if (res.ok) {
      setTeamName("");
      setLeaderName("");
      setLeaderEmail("");
      setLeaderPhone("");
      setRegNumber("");
      setMembersText("");
      setNotice(
        j.event_key?.key_code
          ? `Registered ${j.team.team_name} (${j.team.registration_number}) • Round ${j.event_key.round_number} Key: ${j.event_key.key_code}`
          : `Registered ${j.team.team_name} (${j.team.registration_number})`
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
        room_id: editRoomId || null,
        registration_status: editRegStatus,
      }),
    });
    if (!res.ok) {
      const j = await res.json();
      setError(j.error || "Could not update team");
      return;
    }
    setEditingTeamId(null);
    onUpdated();
  };

  const quickReassignRoom = async (teamId: string, nextRoomId: string) => {
    setError(null);
    const res = await fetch(`/api/admin/teams/${teamId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_id: nextRoomId || null }),
    });
    if (!res.ok) {
      const j = await res.json();
      setError(j.error || "Room capacity reached or invalid room");
      return;
    }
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
      (t.team_code || "").toLowerCase().includes(q) ||
      (t.registration_number || "").toLowerCase().includes(q) ||
      (t.room_number || "").toLowerCase().includes(q) ||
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

      {(mode === "rooms" || mode === "both") && (
        <div className="glass-card rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <DoorOpen className="h-5 w-5 text-purple-400" />
              <h3 className="text-lg font-bold text-white">
                Room Allocation & Capacity Guard
              </h3>
            </div>
            <span className="text-xs text-slate-400">
              Prevents accidental over-capacity team assignments
            </span>
          </div>

          <form onSubmit={createRoom} className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              required
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="Room ID (e.g. R1-LAB1)"
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs font-mono-tech uppercase text-white"
            />
            <input
              type="text"
              required
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Room / Lab Name"
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
            />
            <select
              value={roomAssignedRound}
              onChange={(e) => setRoomAssignedRound(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
            >
              {[1, 2, 3, 4].map((rn) => (
                <option key={rn} value={String(rn)}>
                  Assigned to Round {rn}
                </option>
              ))}
            </select>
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
                min={1}
                value={roomCapacity}
                onChange={(e) => setRoomCapacity(e.target.value)}
                placeholder="Cap"
                title="Max teams allowed in this room"
                className="w-20 rounded-xl border border-slate-700 bg-slate-950/80 px-2.5 py-2 text-xs text-white"
              />
              <button
                type="submit"
                className="flex-1 rounded-xl bg-purple-600 px-3 py-2 text-xs font-bold text-white hover:bg-purple-500"
              >
                Create Room ID
              </button>
            </div>
          </form>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((rm) => {
              const used = rm.team_count ?? 0;
              const full = used >= rm.capacity;
              const isEdit = editingRoomId === rm.id;
              return (
                <div
                  key={rm.id}
                  className={`rounded-2xl border p-4 space-y-2.5 ${
                    !rm.is_active
                      ? "border-rose-500/35 bg-rose-950/15 opacity-80"
                      : full
                      ? "border-amber-500/40 bg-amber-950/20"
                      : "border-slate-800 bg-slate-950/60"
                  }`}
                >
                  {isEdit ? (
                    <div className="space-y-2">
                      <input
                        value={editRmNumber}
                        onChange={(e) => setEditRmNumber(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-mono-tech uppercase text-white"
                        placeholder="Room ID"
                      />
                      <input
                        value={editRmName}
                        onChange={(e) => setEditRmName(e.target.value)}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-white"
                        placeholder="Room Name"
                      />
                      <div className="flex gap-2">
                        <select
                          value={editRmRound}
                          onChange={(e) => setEditRmRound(e.target.value)}
                          className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                        >
                          {[1, 2, 3, 4].map((rn) => (
                            <option key={rn} value={String(rn)}>
                              Round {rn}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={editRmCap}
                          onChange={(e) => setEditRmCap(e.target.value)}
                          className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                        />
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => saveRoomEdit(rm.id)}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRoomId(null)}
                          className="rounded-lg bg-slate-700 px-2.5 py-1 text-xs text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono-tech font-bold text-cyan-300">
                              {rm.room_number}
                            </span>
                            <span className="rounded-full border border-purple-500/35 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                              Round {rm.assigned_round_number ?? 1}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                rm.is_active
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-rose-500/20 text-rose-300"
                              }`}
                            >
                              {rm.is_active ? "Active" : "Inactive"}
                            </span>
                          </div>
                          <span className="mt-1 block text-xs font-semibold text-white">
                            {rm.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleRoomActive(rm)}
                            title={rm.is_active ? "Deactivate Room ID" : "Activate Room ID"}
                            className={`rounded-lg border p-1 ${
                              rm.is_active
                                ? "border-emerald-500/30 text-emerald-300"
                                : "border-rose-500/30 text-rose-300"
                            }`}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRoomId(rm.id);
                              setEditRmNumber(rm.room_number);
                              setEditRmName(rm.name);
                              setEditRmRound(String(rm.assigned_round_number ?? 1));
                              setEditRmCap(String(rm.capacity ?? 30));
                            }}
                            title="Change Room ID / Round"
                            className="rounded-lg border border-slate-700 p-1 text-slate-300 hover:border-cyan-400"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteRoom(rm.id)}
                            className="text-rose-400 hover:text-rose-300 p-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-300">
                        <span>{rm.building}</span>
                        <span
                          className={`font-mono-tech font-bold ${
                            full ? "text-amber-300" : "text-emerald-300"
                          }`}
                        >
                          {used} / {rm.capacity} teams
                        </span>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {mode === "rooms" && teams.length > 0 && (
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <h4 className="text-sm font-bold text-white">
                Quick Team Room Reassignment
              </h4>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {teams.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{t.team_name}</p>
                      <p className="font-mono-tech text-[10px] text-slate-400">{t.team_code}</p>
                    </div>
                    <select
                      value={t.room_id || ""}
                      onChange={(e) => quickReassignRoom(t.id, e.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                    >
                      <option value="">Unassigned</option>
                      {rooms.map((rm) => (
                        <option key={rm.id} value={rm.id}>
                          {rm.room_number} ({rm.team_count ?? 0}/{rm.capacity})
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {(mode === "teams" || mode === "both") && (
        <>
          {/* Register New Team */}
          <form
            onSubmit={registerTeam}
            className="glass-card rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-cyan-400" />
              <h3 className="text-lg font-bold text-white">
                Register New Team & Issue Round Event Key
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
                placeholder="Team Leader Full Name *"
                className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
              />
              <input
                type="email"
                value={leaderEmail}
                onChange={(e) => setLeaderEmail(e.target.value)}
                placeholder="Leader Email"
                className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                value={leaderPhone}
                onChange={(e) => setLeaderPhone(e.target.value)}
                placeholder="Leader Contact Number"
                className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
              />
              <input
                type="text"
                value={regNumber}
                onChange={(e) => setRegNumber(e.target.value)}
                placeholder="Registration No (blank = Auto REG-2026-XXX)"
                className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm font-mono-tech uppercase text-white"
              />
              <select
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
              >
                <option value="">Select Assigned Room</option>
                {rooms.map((rm) => (
                  <option key={rm.id} value={rm.id}>
                    {rm.room_number} — {rm.name} ({rm.team_count ?? 0}/{rm.capacity})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 items-center">
              <input
                type="text"
                value={membersText}
                onChange={(e) => setMembersText(e.target.value)}
                placeholder="Additional Participant Names (comma separated)"
                className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
              />
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={autoIssueKey}
                  onChange={(e) => setAutoIssueKey(e.target.checked)}
                  className="rounded border-slate-600"
                />
                Automatically generate active Round Event Key on registration
              </label>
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
                  placeholder="Search team, leader, reg no, member..."
                  className="w-64 rounded-xl border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-white"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-950/60 uppercase tracking-wider text-slate-400">
                    <th className="px-4 py-3">Reg No / Team ID</th>
                    <th className="px-4 py-3">Team & Leader</th>
                    <th className="px-4 py-3">Participants</th>
                    <th className="px-4 py-3">Room</th>
                    <th className="px-4 py-3">Round</th>
                    <th className="px-4 py-3">Event Key Status</th>
                    <th className="px-4 py-3">Registered (IST)</th>
                    <th className="px-4 py-3">Login Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredTeams.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-8 text-center text-slate-400">
                        No teams registered matching this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTeams.map((t) => {
                      const isEditing = editingTeamId === t.id;
                      const keys = t.event_keys || [];
                      const activeKeysCount = keys.filter((k) => k.is_active).length;

                      return (
                        <tr key={t.id} className="hover:bg-purple-500/5">
                          <td className="px-4 py-3 font-mono-tech">
                            <span className="font-bold text-cyan-300 block">
                              {t.registration_number || t.team_code}
                            </span>
                            <span className="text-[10px] text-slate-400">{t.team_code}</span>
                          </td>
                          <td className="px-4 py-3">
                            {isEditing ? (
                              <div className="space-y-1">
                                <input
                                  value={editTeamName}
                                  onChange={(e) => setEditTeamName(e.target.value)}
                                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                                />
                                <input
                                  value={editLeader}
                                  onChange={(e) => setEditLeader(e.target.value)}
                                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                                />
                              </div>
                            ) : (
                              <>
                                <span className="font-semibold text-white block">{t.team_name}</span>
                                <span className="text-slate-400 block">{t.leader_name}</span>
                                {t.leader_email && (
                                  <span className="text-[10px] text-cyan-300/90 block">{t.leader_email}</span>
                                )}
                              </>
                            )}
                          </td>
                          <td className="px-4 py-3 max-w-[180px] text-slate-300 truncate">
                            {(t.participants || []).map((p) => p.full_name).join(", ") || "—"}
                          </td>
                          <td className="px-4 py-3">
                            {isEditing ? (
                              <select
                                value={editRoomId}
                                onChange={(e) => setEditRoomId(e.target.value)}
                                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                              >
                                <option value="">Unassigned</option>
                                {rooms.map((rm) => (
                                  <option key={rm.id} value={rm.id}>
                                    {rm.room_number}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="rounded-lg bg-slate-800 px-2 py-1 font-mono-tech text-purple-200">
                                {t.room_number || "Unassigned"}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono-tech font-bold text-purple-300">
                            R{t.current_round_number}
                          </td>
                          <td className="px-4 py-3">
                            {keys.length > 0 ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300">
                                <KeyRound className="h-3 w-3" />
                                {activeKeysCount} active / {keys.length} issued
                              </span>
                            ) : (
                              <span className="text-slate-500">No Keys</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-400 whitespace-nowrap">
                            {formatISTDateTime(t.created_at)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`block rounded-full w-fit px-2 py-0.5 text-[10px] font-bold uppercase ${
                                t.last_login_at
                                  ? "bg-emerald-500/15 text-emerald-300"
                                  : "bg-slate-800 text-slate-400"
                              }`}
                            >
                              {t.last_login_at ? "Logged In" : "Not Logged In"}
                            </span>
                            {t.last_login_at && (
                              <span className="text-[10px] text-slate-400 block mt-0.5">
                                {formatISTDateTime(t.last_login_at)}
                              </span>
                            )}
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
                              title={t.is_active ? "Disable Team Access" : "Enable Team Access"}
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
                                  setEditRegStatus(t.registration_status || "registered");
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
        </>
      )}

      {/* Individual Team Details Modal */}
      {detailTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="glass-card w-full max-w-xl rounded-3xl border border-purple-500/40 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h4 className="text-lg font-bold text-white">{detailTeam.team_name}</h4>
                <p className="font-mono-tech text-xs text-cyan-300">
                  {detailTeam.registration_number || detailTeam.team_code} • Room{" "}
                  {detailTeam.room_number || "TBA"}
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
                <span className="font-semibold text-white">{detailTeam.leader_name}</span>
                {detailTeam.leader_email && (
                  <span className="block text-slate-400">{detailTeam.leader_email}</span>
                )}
                {detailTeam.leader_phone && (
                  <span className="block text-slate-400">{detailTeam.leader_phone}</span>
                )}
              </div>
              <div className="rounded-xl bg-slate-950/70 p-3">
                <span className="text-slate-400 block">Registration & Login</span>
                <span className="font-semibold text-emerald-300 uppercase">
                  {detailTeam.registration_status}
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

            <div className="space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Assigned Round Event Keys
              </p>
              {(detailTeam.event_keys || []).length === 0 ? (
                <p className="text-xs text-slate-500">No keys issued yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {(detailTeam.event_keys || []).map((ek) => (
                    <div
                      key={ek.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                    >
                      <span className="font-bold text-purple-300">R{ek.round_number}</span>
                      <span className="font-mono-tech font-bold text-cyan-300">
                        {ek.key_code}
                      </span>
                      <span className={ek.is_active ? "text-emerald-300" : "text-rose-300"}>
                        {ek.is_active ? "Active" : "Inactive"} ({ek.usage_count}x)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
