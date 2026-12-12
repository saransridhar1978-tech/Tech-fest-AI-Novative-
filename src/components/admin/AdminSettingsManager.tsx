"use client";

import { useState } from "react";
import { Save, UserPlus, Shield, CheckCircle2, KeyRound, Crown } from "lucide-react";
import type { AdminUser, EventSettings, Room } from "@/lib/types";
import { OwnerReauthModal } from "./OwnerReauthModal";

const MAX_ADDITIONAL_ADMINS = 5;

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
  const isSuperAdmin = currentAdminRole === "super_admin";

  const [introText, setIntroText] = useState(settings.intro_text);
  const [rulesText, setRulesText] = useState(settings.rules.join("\n"));
  const [contact, setContact] = useState(settings.contact_info);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [settingsErr, setSettingsErr] = useState<string | null>(null);

  // New Admin user form (Super Admin / Owner ONLY)
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newConfirmPassword, setNewConfirmPassword] = useState("");
  const [newRole, setNewRole] = useState<"admin" | "evaluator">("admin");
  const [newRoomId, setNewRoomId] = useState("");
  const [userError, setUserError] = useState<string | null>(null);
  const [userSuccess, setUserSuccess] = useState<string | null>(null);
  const [creatingUser, setCreatingUser] = useState(false);

  // Self Password Update (all authenticated admins)
  const [currentPassword, setCurrentPassword] = useState("");
  const [nextPassword, setNextPassword] = useState("");
  const [confirmNextPassword, setConfirmNextPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [updatingPw, setUpdatingPw] = useState(false);

  const [reauthModal, setReauthModal] = useState<{
    open: boolean;
    label: string;
    retry: (() => Promise<void>) | null;
  }>({ open: false, label: "", retry: null });

  const additionalAdmins = adminUsers.filter((au) => au.role !== "super_admin");
  const capReached = additionalAdmins.length >= MAX_ADDITIONAL_ADMINS;

  const submitSettingsRequest = async () => {
    setSavedMsg(null);
    setSettingsErr(null);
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
    const j = await res.json();
    if (res.ok) {
      setSavedMsg("Event information updated!");
      onUpdated();
    } else if (j.code === "OWNER_REAUTH_REQUIRED") {
      setReauthModal({
        open: true,
        label: "Save Owner Event Configuration",
        retry: submitSettingsRequest,
      });
    } else {
      setSettingsErr(j.error || "Failed to update settings.");
    }
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitSettingsRequest();
  };

  const submitCreateAdmin = async () => {
    if (creatingUser || !isSuperAdmin) return;
    setUserError(null);
    setUserSuccess(null);

    if (capReached) {
      setUserError(`Maximum limit of ${MAX_ADDITIONAL_ADMINS} additional admins reached.`);
      return;
    }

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
      } else if (j.code === "OWNER_REAUTH_REQUIRED") {
        setReauthModal({
          open: true,
          label: "Create Administrator Account",
          retry: submitCreateAdmin,
        });
      } else {
        setUserError(j.error || "Failed to create administrator account");
      }
    } catch {
      setUserError("Network error while creating administrator account.");
    } finally {
      setCreatingUser(false);
    }
  };

  const createAdminUser = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCreateAdmin();
  };

  const toggleAdminActive = async (au: AdminUser) => {
    if (!isSuperAdmin) return;
    setUserError(null);
    setUserSuccess(null);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ admin_id: au.id, is_active: !au.is_active }),
    });
    const j = await res.json();
    if (j.code === "OWNER_REAUTH_REQUIRED") {
      setReauthModal({
        open: true,
        label: `Update ${au.email} Status`,
        retry: () => toggleAdminActive(au),
      });
      return;
    }
    if (!res.ok) {
      setUserError(j.error || "Could not update administrator status.");
      return;
    }
    setUserSuccess(`Updated ${au.email} status.`);
    onUpdated();
  };

  const deleteAdminUser = async (au: AdminUser) => {
    if (!isSuperAdmin) return;
    setUserError(null);
    setUserSuccess(null);
    const res = await fetch(`/api/admin/settings?adminId=${au.id}`, {
      method: "DELETE",
    });
    const j = await res.json();
    if (j.code === "OWNER_REAUTH_REQUIRED") {
      setReauthModal({
        open: true,
        label: `Remove Administrator ${au.email}`,
        retry: () => deleteAdminUser(au),
      });
      return;
    }
    if (!res.ok) {
      setUserError(j.error || "Could not delete administrator account.");
      return;
    }
    setUserSuccess(`Removed administrator ${au.email}.`);
    onUpdated();
  };

  const handleSelfPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (updatingPw) return;
    setPwError(null);
    setPwSuccess(null);

    if (nextPassword !== confirmNextPassword) {
      setPwError("New password and confirmation do not match.");
      return;
    }

    setUpdatingPw(true);
    try {
      const res = await fetch("/api/auth/admin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: nextPassword,
          confirm_password: confirmNextPassword,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setPwError(j.error || "Could not update password.");
        return;
      }
      setCurrentPassword("");
      setNextPassword("");
      setConfirmNextPassword("");
      setPwSuccess(j.message || "Password updated securely.");
    } catch {
      setPwError("Network error while updating password.");
    } finally {
      setUpdatingPw(false);
    }
  };

  return (
    <div className="space-y-6">
      {isSuperAdmin && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={saveSettings}
            className="lg:col-span-7 glass-card rounded-3xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crown className="h-5 w-5 text-amber-400" />
                <h3 className="text-lg font-bold text-white">
                  Owner Event Info, Rules & Contacts
                </h3>
              </div>
              {savedMsg && (
                <span className="text-xs font-semibold text-emerald-300">
                  {savedMsg}
                </span>
              )}
              {settingsErr && (
                <span className="text-xs font-semibold text-rose-300">
                  {settingsErr}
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
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-purple-400" />
                <h3 className="text-lg font-bold text-white">
                  Administrator Accounts
                </h3>
              </div>
              <span className="rounded-full border border-purple-400/35 bg-purple-500/15 px-2.5 py-0.5 text-[11px] font-bold text-purple-200">
                {additionalAdmins.length} / {MAX_ADDITIONAL_ADMINS} Additional
              </span>
            </div>

            <p className="text-[11px] text-slate-400">
              Exclusive Owner: <span className="font-semibold text-amber-300">saransridhar1978@gmail.com</span>. Up to {MAX_ADDITIONAL_ADMINS} additional admins permitted with owner reauthentication.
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
                disabled={capReached}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Administrator Full Name"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white disabled:opacity-50"
              />
              <input
                type="email"
                required
                disabled={capReached}
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Email Address"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white disabled:opacity-50"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="password"
                  required
                  minLength={8}
                  disabled={capReached}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Password (min 8 chars)"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white disabled:opacity-50"
                />
                <input
                  type="password"
                  required
                  minLength={8}
                  disabled={capReached}
                  value={newConfirmPassword}
                  onChange={(e) => setNewConfirmPassword(e.target.value)}
                  placeholder="Confirm Password"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white disabled:opacity-50"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  disabled={capReached}
                  value={newRole}
                  onChange={(e) =>
                    setNewRole(e.target.value as "admin" | "evaluator")
                  }
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white disabled:opacity-50"
                >
                  <option value="admin">Administrator</option>
                  <option value="evaluator">Evaluator / Moderator</option>
                </select>
                <select
                  disabled={capReached}
                  value={newRoomId}
                  onChange={(e) => setNewRoomId(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white disabled:opacity-50"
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
                disabled={creatingUser || capReached}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white hover:bg-purple-500 disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" />{" "}
                {capReached
                  ? "5 / 5 Additional Admin Cap Reached"
                  : creatingUser
                  ? "Creating..."
                  : "Create Administrator"}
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
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        au.role === "super_admin"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-purple-500/20 text-purple-200"
                      }`}
                    >
                      {au.role === "super_admin" ? "Owner" : au.role}
                    </span>
                    {au.role !== "super_admin" && (
                      <>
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
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Authenticated Self-Password Change */}
      <form
        onSubmit={handleSelfPasswordChange}
        className="glass-card rounded-3xl p-6 space-y-4 max-w-xl"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-cyan-400" />
          <h3 className="text-lg font-bold text-white">
            Account Security — Change My Password
          </h3>
        </div>
        <p className="text-xs text-slate-400">
          Update the password for your own signed-in administrator account.
        </p>

        {pwError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-2.5 text-xs text-rose-200">
            {pwError}
          </div>
        )}
        {pwSuccess && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/50 p-2.5 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{pwSuccess}</span>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current Password"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <input
            type="password"
            required
            minLength={8}
            value={nextPassword}
            onChange={(e) => setNextPassword(e.target.value)}
            placeholder="New Password (8+)"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
          <input
            type="password"
            required
            minLength={8}
            value={confirmNextPassword}
            onChange={(e) => setConfirmNextPassword(e.target.value)}
            placeholder="Confirm New Password"
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          />
        </div>

        <button
          type="submit"
          disabled={updatingPw}
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-5 py-2.5 text-xs font-bold text-white disabled:opacity-50"
        >
          <KeyRound className="h-3.5 w-3.5" />
          {updatingPw ? "Updating..." : "Update My Password"}
        </button>
      </form>

      <OwnerReauthModal
        open={reauthModal.open}
        actionLabel={reauthModal.label}
        onClose={() => setReauthModal({ open: false, label: "", retry: null })}
        onVerified={async () => {
          if (reauthModal.retry) await reauthModal.retry();
        }}
      />
    </div>
  );
}
