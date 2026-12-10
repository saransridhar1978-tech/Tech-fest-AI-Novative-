"use client";

import { useState } from "react";
import { Save, UserPlus, Shield, KeyRound, Copy, Check, Trash2 } from "lucide-react";
import type { AdminInvite, AdminUser, EventSettings, Room } from "@/lib/types";

export function AdminSettingsManager({
  settings,
  adminUsers,
  adminInvites = [],
  currentAdminRole,
  rooms,
  onUpdated,
}: {
  settings: EventSettings;
  adminUsers: (AdminUser & { assigned_room_number?: string | null })[];
  adminInvites?: AdminInvite[];
  currentAdminRole: string;
  rooms: Room[];
  onUpdated: () => void;
}) {
  const [introText, setIntroText] = useState(settings.intro_text);
  const [rulesText, setRulesText] = useState(settings.rules.join("\n"));
  const [contact, setContact] = useState(settings.contact_info);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // New Admin user form
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "evaluator">("evaluator");
  const [newRoomId, setNewRoomId] = useState("");
  const [userError, setUserError] = useState<string | null>(null);
  const [inviteRole, setInviteRole] = useState<"admin" | "evaluator">("admin");
  const [copiedInvite, setCopiedInvite] = useState<string | null>(null);

  const createInvite = async () => {
    const res = await fetch("/api/admin/invites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: inviteRole, expires_hours: 48 }),
    });
    if (res.ok) onUpdated();
  };

  const revokeInvite = async (id: string) => {
    await fetch(`/api/admin/invites?id=${id}`, { method: "DELETE" });
    onUpdated();
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        intro_text: introText,
        rules: rulesText
          .split("\n")
          .map((r) => r.trim())
          .filter(Boolean),
        contact_info: contact,
      }),
    });
    if (res.ok) {
      setSavedMsg("Event information updated!");
      onUpdated();
    }
  };

  const createAdminUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError(null);
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newName,
        email: newEmail,
        password: newPassword,
        role: newRole,
        assigned_room_id: newRoomId || null,
      }),
    });
    if (res.ok) {
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      onUpdated();
    } else {
      const j = await res.json();
      setUserError(j.error || "Failed to create admin user");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form
        onSubmit={saveSettings}
        className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-white">
            Event Landing Info, Rules & Contacts
          </h3>
          {savedMsg && (
            <span className="text-xs font-semibold text-emerald-300">
              {savedMsg}
            </span>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Event Introduction
          </label>
          <textarea
            rows={3}
            value={introText}
            onChange={(e) => setIntroText(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            Rules & Regulations (one rule per line)
          </label>
          <textarea
            rows={5}
            value={rulesText}
            onChange={(e) => setRulesText(e.target.value)}
            className="w-full rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            value={contact.coordinator_name || ""}
            onChange={(e) =>
              setContact({ ...contact, coordinator_name: e.target.value })
            }
            placeholder="Coordinator Name"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            type="email"
            value={contact.email || ""}
            onChange={(e) => setContact({ ...contact, email: e.target.value })}
            placeholder="Contact Email"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={contact.phone || ""}
            onChange={(e) => setContact({ ...contact, phone: e.target.value })}
            placeholder="Phone"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={contact.venue || ""}
            onChange={(e) => setContact({ ...contact, venue: e.target.value })}
            placeholder="Venue"
            className="rounded-xl border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-2.5 text-xs font-bold text-white"
        >
          <Save className="h-4 w-4" /> Save Event Settings
        </button>
      </form>

      <div className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-5 w-5 text-purple-400" />
          <h3 className="text-lg font-bold text-white">
            Role-Based Admin Accounts
          </h3>
        </div>

        {currentAdminRole !== "super_admin" ? (
          <p className="text-xs text-slate-400">
            Signed in as <span className="text-cyan-300 font-semibold">{currentAdminRole}</span>. Only Super Admins can provision new coordinator or evaluator accounts.
          </p>
        ) : (
          <>
            {userError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-2.5 text-xs text-rose-200">
                {userError}
              </div>
            )}

            <form onSubmit={createAdminUser} className="space-y-2.5">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Full Name"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Password (min 8 chars)"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newRole}
                  onChange={(e) =>
                    setNewRole(e.target.value as "admin" | "evaluator")
                  }
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  <option value="evaluator">Evaluator / Moderator</option>
                  <option value="admin">Admin Coordinator</option>
                </select>
                <select
                  value={newRoomId}
                  onChange={(e) => setNewRoomId(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  <option value="">All Rooms</option>
                  {rooms.map((rm) => (
                    <option key={rm.id} value={rm.id}>
                      {rm.room_number}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500"
              >
                <UserPlus className="h-3.5 w-3.5" /> Add Admin / Evaluator
              </button>
            </form>

            <div className="space-y-2 pt-2">
              {adminUsers.map((au) => (
                <div
                  key={au.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-white">{au.name}</p>
                    <p className="text-[11px] text-slate-400">{au.email}</p>
                  </div>
                  <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-purple-200">
                    {au.role}
                  </span>
                </div>
              ))}
            </div>

            {/* Invitation Codes for Secure Admin Registration */}
            <div className="pt-4 border-t border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
                  <KeyRound className="h-3.5 w-3.5" />
                  Admin Invitation Codes
                </span>
                <div className="flex items-center gap-1.5">
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as "admin" | "evaluator")}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white"
                  >
                    <option value="admin">Admin</option>
                    <option value="evaluator">Evaluator</option>
                  </select>
                  <button
                    type="button"
                    onClick={createInvite}
                    className="rounded-lg bg-cyan-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-cyan-500"
                  >
                    + Issue Code
                  </button>
                </div>
              </div>

              {adminInvites.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No invite codes issued yet. Public Admin registration stays blocked without an invite code.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {adminInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-1.5 text-[11px]"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tech font-bold text-cyan-200">
                          {inv.invite_code}
                        </span>
                        <span className="uppercase text-[10px] text-purple-300">
                          {inv.role}
                        </span>
                        <span className={inv.used_by ? "text-slate-500" : "text-emerald-300"}>
                          {inv.used_by ? "Used" : "Ready"}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        {!inv.used_by && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(inv.invite_code).catch(() => {});
                              setCopiedInvite(inv.id);
                              setTimeout(() => setCopiedInvite(null), 1500);
                            }}
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            {copiedInvite === inv.id ? (
                              <Check className="h-3 w-3 text-emerald-400" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => revokeInvite(inv.id)}
                          className="p-1 text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
