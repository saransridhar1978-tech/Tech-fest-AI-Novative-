"use client";

import { useState } from "react";
import {
  LayoutGrid,
  Megaphone,
  Plus,
  Save,
  Trash2,
  Eye,
  EyeOff,
  CheckCircle2,
  Layers,
} from "lucide-react";
import type { EventSettings, PortalConfig, PortalCustomSection, Round } from "@/lib/types";

const DEFAULT_PORTAL_CONFIG: PortalConfig = {
  show_banner: true,
  banner_title: "AI NOVATIVE Live Control",
  banner_message:
    "Welcome to AI NOVATIVE! Access your enabled competition rounds below and submit before the admin deadline.",
  show_team_card: true,
  show_progress_strip: true,
  show_instructions: true,
  show_reference_assets: true,
  show_submissions_history: true,
  allow_submissions: true,
  custom_sections: [],
};

export function AdminPortalControl({
  settings,
  rounds,
  onUpdated,
}: {
  settings: EventSettings;
  rounds: Round[];
  onUpdated: () => void;
}) {
  const initialCfg: PortalConfig = {
    ...DEFAULT_PORTAL_CONFIG,
    ...(settings.portal_config || {}),
    custom_sections: settings.portal_config?.custom_sections || [],
  };

  const [config, setConfig] = useState<PortalConfig>(initialCfg);
  const [resultsPublished, setResultsPublished] = useState(
    Boolean(settings.results_published)
  );
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [newSectionContent, setNewSectionContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const savePortalConfig = async (
    nextCfg: PortalConfig = config,
    nextResultsPublished: boolean = resultsPublished
  ) => {
    setSaving(true);
    setSavedMsg(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portal_config: nextCfg,
          results_published: nextResultsPublished,
        }),
      });
      if (res.ok) {
        setSavedMsg("Participant Portal changes saved and pushed live!");
        onUpdated();
      }
    } finally {
      setSaving(false);
    }
  };

  const addCustomSection = () => {
    if (!newSectionTitle.trim() && !newSectionContent.trim()) return;
    const item: PortalCustomSection = {
      id: `sec-${Date.now()}`,
      title: newSectionTitle.trim() || "Announcement",
      content: newSectionContent.trim(),
      visible: true,
    };
    const nextCfg = {
      ...config,
      custom_sections: [...config.custom_sections, item],
    };
    setConfig(nextCfg);
    setNewSectionTitle("");
    setNewSectionContent("");
    void savePortalConfig(nextCfg);
  };

  const updateSection = (id: string, patch: Partial<PortalCustomSection>) => {
    setConfig((prev) => ({
      ...prev,
      custom_sections: prev.custom_sections.map((s) =>
        s.id === id ? { ...s, ...patch } : s
      ),
    }));
  };

  const removeSection = (id: string) => {
    const nextCfg = {
      ...config,
      custom_sections: config.custom_sections.filter((s) => s.id !== id),
    };
    setConfig(nextCfg);
    void savePortalConfig(nextCfg);
  };

  const toggleRoundField = async (
    roundId: string,
    patch: Record<string, boolean>
  ) => {
    await fetch(`/api/admin/rounds/${roundId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
    onUpdated();
  };

  const toggleCards: Array<{
    key: keyof Omit<
      PortalConfig,
      "banner_title" | "banner_message" | "custom_sections"
    >;
    label: string;
    desc: string;
  }> = [
    {
      key: "show_banner",
      label: "Top Announcement Banner",
      desc: "Show/hide live notice banner across Participant Portal",
    },
    {
      key: "show_team_card",
      label: "Team Identity & Leader Card",
      desc: "Display team name, leader email & registration ID summary",
    },
    {
      key: "show_progress_strip",
      label: "Round Progress Strip",
      desc: "Show quick-switch pills for enabled rounds",
    },
    {
      key: "show_instructions",
      label: "Round Instructions Panel",
      desc: "Show step-by-step round instructions to participants",
    },
    {
      key: "show_reference_assets",
      label: "Reference Images & Media",
      desc: "Display reference assets inside submission rounds",
    },
    {
      key: "show_submissions_history",
      label: "Submissions & Results Tab",
      desc: "Control whether teams see their Submission History tab",
    },
    {
      key: "allow_submissions",
      label: "Global Participant Submissions",
      desc: "Master toggle to accept or pause all uploads portal-wide",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="glass-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2.5">
            <LayoutGrid className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-lg font-bold text-white">
                Participant Portal Sections & Feature Controls
              </h3>
              <p className="text-xs text-slate-400">
                Show, hide, or customize tabs, announcements, and content sections visible to participants.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {savedMsg && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                {savedMsg}
              </span>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => savePortalConfig()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 px-5 py-2.5 text-xs font-bold text-white shadow-lg disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save & Sync Portal"}
            </button>
          </div>
        </div>

        {/* Portal Banner Content */}
        <div className="rounded-2xl border border-cyan-500/25 bg-slate-950/60 p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-300">
            <Megaphone className="h-4 w-4" />
            Participant Portal Banner Content
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <input
              type="text"
              value={config.banner_title}
              onChange={(e) =>
                setConfig({ ...config, banner_title: e.target.value })
              }
              placeholder="Banner Heading"
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            />
            <input
              type="text"
              value={config.banner_message}
              onChange={(e) =>
                setConfig({ ...config, banner_message: e.target.value })
              }
              placeholder="Banner Message for Participants"
              className="rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-sm text-white"
            />
          </div>
        </div>

        {/* Section & Tab Visibility Toggles */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {toggleCards.map((item) => {
            const enabled = Boolean(config[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() =>
                  setConfig({ ...config, [item.key]: !enabled })
                }
                className={`rounded-2xl border p-3.5 text-left transition ${
                  enabled
                    ? "border-emerald-500/40 bg-emerald-950/25"
                    : "border-slate-800 bg-slate-950/60 opacity-80"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    {item.label}
                  </span>
                  {enabled ? (
                    <Eye className="h-4 w-4 text-emerald-400 shrink-0" />
                  ) : (
                    <EyeOff className="h-4 w-4 text-slate-500 shrink-0" />
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-400">{item.desc}</p>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setResultsPublished(!resultsPublished)}
            className={`rounded-2xl border p-3.5 text-left transition ${
              resultsPublished
                ? "border-purple-500/50 bg-purple-950/30"
                : "border-slate-800 bg-slate-950/60 opacity-80"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">
                Leaderboard Tab Visible
              </span>
              {resultsPublished ? (
                <Eye className="h-4 w-4 text-purple-300 shrink-0" />
              ) : (
                <EyeOff className="h-4 w-4 text-slate-500 shrink-0" />
              )}
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Show live Leaderboard tab in Participant Portal
            </p>
          </button>
        </div>
      </div>

      {/* Round Access Quick Matrix */}
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-purple-400" />
          <h3 className="text-base font-bold text-white">
            Round Access Control (Instant Participant Visibility)
          </h3>
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {rounds.map((r) => (
            <div
              key={r.id}
              className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3"
            >
              <div>
                <span className="text-[11px] font-bold uppercase text-cyan-300">
                  Round {r.round_number}
                </span>
                <p className="text-sm font-bold text-white truncate">{r.title}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    toggleRoundField(r.id, { is_enabled: !r.is_enabled })
                  }
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                    r.is_enabled
                      ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                      : "border-slate-700 bg-slate-900 text-slate-400"
                  }`}
                >
                  {r.is_enabled ? "Visible" : "Hidden"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    toggleRoundField(r.id, {
                      submissions_open: !r.submissions_open,
                    })
                  }
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                    r.submissions_open
                      ? "border-cyan-500/40 bg-cyan-500/20 text-cyan-200"
                      : "border-rose-500/30 bg-rose-950/40 text-rose-300"
                  }`}
                >
                  {r.submissions_open ? "Uploads Open" : "Locked"}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Custom Content Sections for Participant Portal */}
      <div className="glass-card rounded-3xl p-6 space-y-4">
        <h3 className="text-base font-bold text-white">
          Custom Participant Portal Content Blocks
        </h3>

        <div className="grid gap-3 md:grid-cols-12 items-start">
          <input
            type="text"
            value={newSectionTitle}
            onChange={(e) => setNewSectionTitle(e.target.value)}
            placeholder="Section Title (e.g. Wi-Fi & Submission Rules)"
            className="md:col-span-4 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-white"
          />
          <textarea
            rows={2}
            value={newSectionContent}
            onChange={(e) => setNewSectionContent(e.target.value)}
            placeholder="Content visible on Participant Portal..."
            className="md:col-span-6 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs text-white"
          />
          <button
            type="button"
            onClick={addCustomSection}
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-cyan-500"
          >
            <Plus className="h-4 w-4" /> Add Block
          </button>
        </div>

        {config.custom_sections.length === 0 ? (
          <p className="text-xs text-slate-400">
            No custom content blocks added yet. Add announcements, schedules, or guidelines above.
          </p>
        ) : (
          <div className="space-y-3">
            {config.custom_sections.map((sec) => (
              <div
                key={sec.id}
                className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <input
                    type="text"
                    value={sec.title}
                    onChange={(e) =>
                      updateSection(sec.id, { title: e.target.value })
                    }
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
                  />
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateSection(sec.id, { visible: !sec.visible })
                      }
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                        sec.visible !== false
                          ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                          : "border-slate-700 bg-slate-900 text-slate-400"
                      }`}
                    >
                      {sec.visible !== false ? "Visible" : "Hidden"}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSection(sec.id)}
                      className="rounded-lg border border-rose-500/30 p-1.5 text-rose-400 hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={sec.content}
                  onChange={(e) =>
                    updateSection(sec.id, { content: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
