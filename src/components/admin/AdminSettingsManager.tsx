"use client";

import { useState } from "react";
import { Save, UserPlus, Shield, CheckCircle2 } from "lucide-react";
import type { AdminUser, EventSettings, Room } from "@/lib/types";

export function AdminSettingsManager({
  settings,
  adminUsers,
  currentAdminRole,
  rooms,
  onUpdated,
}: {
  settings: EventSettings;
  adminUsers: (AdminUser & { assigned_room_number?: string | null })[];
  currentAdminRole: string;
  rooms: Room[];
  onUpdated: () => void;
}) {
  const [introText, setIntroText] = useState(settings.intro_text);
  const [rulesText, setRulesText] = useState(settings.rules.join("\n"));
  const [contact, setContact] = useState(settings.contact_info);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // New Admin user form (inside authenticated Admin Portal)
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newConfirmPassword, setNewConfirmPassword] = useState("");
  const [newRole, setNewRole] = useState<"super_admin" | "admin" | "evaluator">("admin");
  const [newRoomId, setNewRoomId] = useState("");
  const [userError, setUserError] = useState<string | null>(null);
  const [userSuccess, setUserSuccess] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);

  const canManageAdmins =
    currentAdminRole === "super_admin" || currentAdminRole === "admin";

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
    if (creatingUser) return;
    setUserError(null);
    setUserSuccess(null);

    if (newPassword !== newConfirmPassword) {
      setUserError("Password and Confirm Password do not match.");
      return;
    }

    setCreatingUser(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          password: newPassword,
          confirm_password: newConfirmPassword,
          role: newRole,
          assigned_room_id: newRoomId || null,
        }),
      });
      const j = await res.json();
      if (res.ok) {
        setNewName("");
        setNewEmail("");
        setNewPassword("");
        setNewConfirmPassword("");
        setUserSuccess("Administrator account created successfully.");
        onUpdated();
      } else {
        setUserError(j.error || "Failed to create administrator account");
      }
    } catch {
      setUserError("Network error while creating administrator account.");
    } finally {
      setCreatingUser(false);
    }
  };

  const toggleAdminActive = async (au: AdminUser) => {
    setUserError(null);
    setUserSuccess(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ admin_id: au.id, is_active: !au.is_active }),
    });
    const j = await res.json();
    if (!res.ok) {
      setUserError(j.error || "Could not update administrator status.");
      return;
    }
    setUserSuccess(`Updated ${au.email} status.`);
    onUpdated();
  };

  const deleteAdminUser = async (au: AdminUser) => {
    setUserError(null);
    setUserSuccess(null);
    const res = await fetch(`/api/admin/settings?adminId=${au.id}`, {
      method: "DELETE",
    });
    const j = await res.json();
    if (!res.ok) {
      setUserError(j.error || "Could not delete administrator account.");
      return;
    }
    setUserSuccess(`Removed administrator ${au.email}.`);
    onUpdated();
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
            Administrator Accounts
          </h3>
        </div>

        {!canManageAdmins ? (
          <p className="text-xs text-slate-400">
            Signed in as <span className="text-cyan-300 font-semibold">{currentAdminRole}</span>. Only Administrators can create additional administrator accounts.
          </p>
        ) : (
          <>
            <p className="text-[11px] text-slate-400">
              Public admin registration is closed once the initial admin exists. Create additional administrator accounts securely here.
            </p>

            {userError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-2.5 text-xs text-rose-200">
                {userError}
              </div>
            )}

            {userSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/50 p-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{userSuccess}</span>
              </div>
            )}

            <form onSubmit={createAdminUser} className="space-y-2.5">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Administrator Full Name"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email Address"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Password (min 8 chars)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newConfirmPassword}
                  onChange={(e) => setNewConfirmPassword(e.target.value)}
                  placeholder="Confirm Password"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newRole}
                  onChange={(e) =>
                    setNewRole(e.target.value as "super_admin" | "admin" | "evaluator")
                  }
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
                >
                  <option value="admin">Administrator</option>
                  <option value="evaluator">Evaluator / Moderator</option>
                  {currentAdminRole === "super_admin" && (
                    <option value="super_admin">Super Admin</option>
                  )}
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
                disabled={creatingUser}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500 disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />{" "}
                {creatingUser ? "Creating..." : "Create Administrator"}
              </button>
            </form>

            <div className="space-y-2 pt-2">
              {adminUsers.map((au) => (
                <div
                  key={au.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{au.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">{au.email}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded-full bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-bold uppercase text-purple-200">
                      {au.role}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleAdminActive(au)}
                      className={`rounded-lg px-2 py-0.5 text-[10px] font-bold border ${
                        au.is_active
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {au.is_active ? "Active" : "Disabled"}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteAdminUser(au)}
                      className="rounded-lg border border-rose-500/30 px-2 py-0.5 text-[10px] font-bold text-rose-300 hover:bg-rose-950/50"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
