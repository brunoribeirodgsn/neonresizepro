"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Sparkles,
  Users,
  Bell,
  Rocket,
  Mail,
  MessageSquare,
  RefreshCw,
  Ban,
  CheckCircle2,
  Trash2,
  ArrowLeft,
  Loader2,
  Send,
  Search,
} from "lucide-react";

type Tab = "users" | "announcements" | "releases" | "emails" | "support";

interface AdminUserRow {
  id: string;
  email: string;
  full_name: string;
  is_admin: boolean;
  created_at: string;
  licenses: Array<{
    id: string;
    token: string;
    status: string;
    machine_id: string | null;
    machine_name: string | null;
    plugin_version: string | null;
    last_seen_at: string | null;
  }>;
}

interface AnnouncementRow {
  id: string;
  title: string;
  message: string;
  type: string;
  cta_label: string | null;
  cta_url: string | null;
  is_active: boolean;
  created_at: string;
}

interface ReleaseRow {
  id: string;
  version: string;
  title: string;
  changelog: string;
  download_url: string;
  is_mandatory: boolean;
  created_at: string;
}

interface EmailCampaignRow {
  id: string;
  subject: string;
  headline: string;
  category: string;
  recipients_count: number;
  status: string;
  created_at: string;
}

interface SupportRow {
  id: string;
  subject: string;
  message: string;
  status: string;
  admin_reply: string | null;
  created_at: string;
  profiles?: { full_name: string; email: string } | null;
}

export default function AdminPage() {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("users");
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);

  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [search, setSearch] = useState("");
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [releases, setReleases] = useState<ReleaseRow[]>([]);
  const [campaigns, setCampaigns] = useState<EmailCampaignRow[]>([]);
  const [supportList, setSupportList] = useState<SupportRow[]>([]);

  // Form Aviso
  const [annTitle, setAnnTitle] = useState("");
  const [annMsg, setAnnMsg] = useState("");
  const [annType, setAnnType] = useState("info");
  const [annImageUrl, setAnnImageUrl] = useState("");
  const [annCtaLabel, setAnnCtaLabel] = useState("");
  const [annCtaUrl, setAnnCtaUrl] = useState("");

  // Form Release
  const [relVersion, setRelVersion] = useState("");
  const [relTitle, setRelTitle] = useState("");
  const [relChangelog, setRelChangelog] = useState("");
  const [relUrl, setRelUrl] = useState("");
  const [relNotifyEmail, setRelNotifyEmail] = useState(true);
  const [relCreateAnn, setRelCreateAnn] = useState(true);

  // Form Email Marketing
  const [mailCategory, setMailCategory] = useState<"update" | "notice" | "promo">("notice");
  const [mailSubject, setMailSubject] = useState("");
  const [mailHeadline, setMailHeadline] = useState("");
  const [mailBody, setMailBody] = useState("");
  const [mailImageUrl, setMailImageUrl] = useState("");
  const [mailCtaLabel, setMailCtaLabel] = useState("");
  const [mailCtaUrl, setMailCtaUrl] = useState("");
  const [sendingMail, setSendingMail] = useState(false);

  // Reply suporte
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  }

  async function loadAll() {
    const resUsers = await fetch("/api/admin/users", { cache: "no-store" });
    if (resUsers.status === 403 || resUsers.status === 401) {
      router.push("/dashboard");
      return;
    }

    const [uJson, aJson, rJson, eJson, sJson] = await Promise.all([
      resUsers.json(),
      fetch("/api/admin/announcements", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/admin/releases", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/admin/emails", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/admin/support", { cache: "no-store" }).then((r) => r.json()),
    ]);

    setUsers(uJson.users || []);
    setAnnouncements(aJson.announcements || []);
    setReleases(rJson.releases || []);
    setCampaigns(eJson.campaigns || []);
    setSupportList(sJson.messages || []);
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleAdminResetToken(userId: string) {
    if (!confirm("Resetar token deste usuário agora (sem limite de 7 dias)?")) return;
    const res = await fetch("/api/admin/reset-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action: "reset_token" }),
    });
    const json = await res.json();
    notify(json.message || json.error || "Concluído.");
    await loadAll();
  }

  async function handleToggleStatus(userId: string, currentStatus: string) {
    const nextStatus = currentStatus === "active" ? "suspended" : "active";
    await fetch("/api/admin/reset-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, action: "toggle_status", status: nextStatus }),
    });
    notify(nextStatus === "active" ? "Licença reativada!" : "Licença suspensa!");
    await loadAll();
  }

  async function handleCreateAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: annTitle,
        message: annMsg,
        type: annType,
        image_url: annImageUrl || null,
        cta_label: annCtaLabel || null,
        cta_url: annCtaUrl || null,
      }),
    });
    if (res.ok) {
      setAnnTitle("");
      setAnnMsg("");
      setAnnImageUrl("");
      setAnnCtaLabel("");
      setAnnCtaUrl("");
      notify("Aviso publicado! Aparecerá assim que os usuários abrirem o plugin.");
      await loadAll();
    }
  }

  async function handleToggleAnnouncement(id: string, isActive: boolean) {
    await fetch("/api/admin/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, is_active: !isActive }),
    });
    await loadAll();
  }

  async function handleDeleteAnnouncement(id: string) {
    await fetch(`/api/admin/announcements?id=${id}`, { method: "DELETE" });
    await loadAll();
  }

  async function handlePublishRelease(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/releases", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        version: relVersion,
        title: relTitle,
        changelog: relChangelog,
        download_url: relUrl,
        notify_by_email: relNotifyEmail,
        create_announcement: relCreateAnn,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setRelVersion("");
      setRelTitle("");
      setRelChangelog("");
      setRelUrl("");
      notify(
        `Versão ${json.release.version} publicada! ${
          json.emailResult ? `E-mails: ${json.emailResult.status} (${json.emailResult.sentCount}).` : ""
        }`
      );
      await loadAll();
    } else {
      notify(json.error || "Erro ao publicar versão.");
    }
  }

  async function handleSendEmailCampaign(e: React.FormEvent) {
    e.preventDefault();
    setSendingMail(true);
    const res = await fetch("/api/admin/emails", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category: mailCategory,
        subject: mailSubject,
        headline: mailHeadline,
        body: mailBody,
        image_url: mailImageUrl || null,
        cta_label: mailCtaLabel || null,
        cta_url: mailCtaUrl || null,
      }),
    });
    const json = await res.json();
    setSendingMail(false);
    if (res.ok) {
      setMailSubject("");
      setMailHeadline("");
      setMailBody("");
      setMailImageUrl("");
      setMailCtaLabel("");
      setMailCtaUrl("");
      notify(
        `Campanha registrada (${json.delivery.status}) para ${json.delivery.sentCount} usuário(s). ${
          json.delivery.error || ""
        }`
      );
      await loadAll();
    } else {
      notify(json.error || "Erro ao disparar e-mails.");
    }
  }

  async function handleReplySupport(id: string) {
    const reply = replyDrafts[id];
    if (!reply?.trim()) return;
    await fetch("/api/admin/support", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, admin_reply: reply, status: "answered" }),
    });
    notify("Resposta enviada!");
    await loadAll();
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#05080f]">
        <Loader2 className="w-8 h-8 animate-spin text-[#00d4ff]" />
      </div>
    );
  }

  const filteredUsers = users.filter(
    (u) =>
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.full_name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#05080f] text-[#ecf6ff] pb-16">
      <header className="border-b border-[#00d4ff]/20 bg-[#070d19]/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Sparkles className="w-5 h-5 text-[#00d4ff]" />
            <span className="font-extrabold text-lg">
              NeonResize <span className="neon-text">Admin</span>
            </span>
          </div>
          <Link
            href="/dashboard"
            className="text-xs text-[#8aa4c2] hover:text-white flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Voltar ao Meu Painel
          </Link>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 pt-6">
        {toast && (
          <div className="mb-5 p-4 rounded-xl bg-[#00d4ff]/15 border border-[#00d4ff]/40 text-sm">
            {toast}
          </div>
        )}

        {/* Abas */}
        <div className="flex flex-wrap gap-2 mb-6">
          {[
            { id: "users", label: `Usuários & Tokens (${users.length})`, icon: Users },
            { id: "announcements", label: `Avisos no Plugin (${announcements.length})`, icon: Bell },
            { id: "releases", label: `Atualizações (${releases.length})`, icon: Rocket },
            { id: "emails", label: "Disparar E-mails", icon: Mail },
            { id: "support", label: `Suporte (${supportList.length})`, icon: MessageSquare },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as Tab)}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 transition cursor-pointer ${
                  active
                    ? "neon-btn"
                    : "bg-white/5 border border-[#00d4ff]/20 text-[#b8d0e8] hover:bg-[#00d4ff]/10"
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: USUÁRIOS */}
        {tab === "users" && (
          <div className="neon-card rounded-2xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
              <h2 className="text-lg font-bold">Usuários Cadastrados e Licenças</h2>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-[#00d4ff]/70 absolute left-3 top-3" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nome ou e-mail..."
                  className="w-full neon-input rounded-xl py-2.5 pl-9 pr-3 text-xs"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#00d4ff]/15 text-[#8aa4c2]">
                    <th className="py-3 pr-4">Usuário</th>
                    <th className="py-3 pr-4">Token</th>
                    <th className="py-3 pr-4">Máquina / Versão</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3 text-right">Ações (Admin)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#00d4ff]/10">
                  {filteredUsers.map((u) => {
                    const lic = u.licenses?.[0];
                    return (
                      <tr key={u.id}>
                        <td className="py-3.5 pr-4">
                          <div className="font-semibold text-white">{u.full_name || "Sem nome"}</div>
                          <div className="text-[#8aa4c2]">{u.email}</div>
                        </td>
                        <td className="py-3.5 pr-4 font-mono text-[#00d4ff]">
                          {lic?.token || "—"}
                        </td>
                        <td className="py-3.5 pr-4 text-[#b8d0e8]">
                          <div>{lic?.machine_name || "Não vinculada"}</div>
                          <div className="text-[11px] text-[#6f8aa8]">
                            {lic?.plugin_version ? `v${lic.plugin_version}` : "—"}
                          </div>
                        </td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${
                              lic?.status === "active"
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-red-500/15 text-red-300"
                            }`}
                          >
                            {lic?.status || "sem licença"}
                          </span>
                        </td>
                        <td className="py-3.5 text-right space-x-2 whitespace-nowrap">
                          <button
                            onClick={() => handleAdminResetToken(u.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00d4ff]/15 text-[#00d4ff] hover:bg-[#00d4ff]/25 font-semibold cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" /> Resetar Token
                          </button>
                          {lic && (
                            <button
                              onClick={() => handleToggleStatus(u.id, lic.status)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#b8d0e8] cursor-pointer"
                            >
                              {lic.status === "active" ? (
                                <>
                                  <Ban className="w-3.5 h-3.5 text-red-400" /> Suspender
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Reativar
                                </>
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: AVISOS NO PLUGIN */}
        {tab === "announcements" && (
          <div className="grid lg:grid-cols-2 gap-6">
            <form onSubmit={handleCreateAnnouncement} className="neon-card rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold">Novo Aviso ao Abrir o Plugin</h2>
              <div>
                <label className="block text-xs text-[#8aa4c2] mb-1">Tipo</label>
                <select
                  value={annType}
                  onChange={(e) => setAnnType(e.target.value)}
                  className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="info">Informativo</option>
                  <option value="update">Atualização</option>
                  <option value="promo">Promoção / Novo Plugin</option>
                  <option value="warning">Alerta Importante</option>
                </select>
              </div>
              <input
                required
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Título do aviso (ex: 🚀 Nova atualização disponível!)"
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                value={annImageUrl}
                onChange={(e) => setAnnImageUrl(e.target.value)}
                placeholder="URL da imagem/banner do aviso (opcional)"
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <textarea
                required
                rows={4}
                value={annMsg}
                onChange={(e) => setAnnMsg(e.target.value)}
                placeholder="Mensagem que aparecerá para o usuário ao abrir o plugin..."
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={annCtaLabel}
                  onChange={(e) => setAnnCtaLabel(e.target.value)}
                  placeholder="Texto do botão (opcional)"
                  className="neon-input rounded-xl px-3.5 py-2.5 text-xs"
                />
                <input
                  value={annCtaUrl}
                  onChange={(e) => setAnnCtaUrl(e.target.value)}
                  placeholder="Link do botão (opcional)"
                  className="neon-input rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>
              <button type="submit" className="w-full neon-btn rounded-xl py-3 text-sm cursor-pointer">
                Publicar Aviso no Plugin
              </button>
            </form>

            <div className="neon-card rounded-2xl p-6 space-y-3">
              <h2 className="text-lg font-bold mb-2">Avisos Publicados</h2>
              {announcements.map((a) => (
                <div key={a.id} className="p-4 rounded-xl bg-white/5 border border-[#00d4ff]/15">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-[#00d4ff]">{a.type}</span>
                      <h3 className="font-bold text-sm text-white">{a.title}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggleAnnouncement(a.id, a.is_active)}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-white/10 cursor-pointer"
                      >
                        {a.is_active ? "Ativo" : "Pausado"}
                      </button>
                      <button
                        onClick={() => handleDeleteAnnouncement(a.id)}
                        className="text-red-400 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[#b8d0e8] mt-2 whitespace-pre-line">{a.message}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3: RELEASES / ATUALIZAÇÕES */}
        {tab === "releases" && (
          <div className="grid lg:grid-cols-2 gap-6">
            <form onSubmit={handlePublishRelease} className="neon-card rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold">Lançar Nova Atualização</h2>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  value={relVersion}
                  onChange={(e) => setRelVersion(e.target.value)}
                  placeholder="Versão (ex: 1.1.0)"
                  className="neon-input rounded-xl px-3.5 py-2.5 text-sm"
                />
                <input
                  required
                  value={relTitle}
                  onChange={(e) => setRelTitle(e.target.value)}
                  placeholder="Título da atualização"
                  className="neon-input rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <input
                required
                value={relUrl}
                onChange={(e) => setRelUrl(e.target.value)}
                placeholder="URL pública do novo .ccx (ex: Supabase Storage)"
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <textarea
                required
                rows={5}
                value={relChangelog}
                onChange={(e) => setRelChangelog(e.target.value)}
                placeholder="Log do que foi atualizado (aparece no plugin após atualizar e no e-mail)..."
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <label className="flex items-center gap-2 text-xs text-[#b8d0e8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={relNotifyEmail}
                  onChange={(e) => setRelNotifyEmail(e.target.checked)}
                />
                Disparar e-mail automático para todos os usuários cadastrados avisando da atualização
              </label>
              <label className="flex items-center gap-2 text-xs text-[#b8d0e8] cursor-pointer">
                <input
                  type="checkbox"
                  checked={relCreateAnn}
                  onChange={(e) => setRelCreateAnn(e.target.checked)}
                />
                Criar aviso automático no painel do plugin no Photoshop
              </label>
              <button type="submit" className="w-full neon-btn rounded-xl py-3 text-sm cursor-pointer">
                Publicar Atualização
              </button>
            </form>

            <div className="neon-card rounded-2xl p-6 space-y-3">
              <h2 className="text-lg font-bold mb-2">Histórico de Versões</h2>
              {releases.map((r) => (
                <div key={r.id} className="p-4 rounded-xl bg-white/5 border border-[#00d4ff]/15">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#00d4ff]">v{r.version}</span>
                    <span className="text-[11px] text-[#6f8aa8]">
                      {new Date(r.created_at).toLocaleDateString("pt-BR")}
                    </span>
                  </div>
                  <div className="font-semibold text-sm text-white mt-1">{r.title}</div>
                  <p className="text-xs text-[#b8d0e8] mt-2 whitespace-pre-line">{r.changelog}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: DISPARADOR DE E-MAILS */}
        {tab === "emails" && (
          <div className="grid lg:grid-cols-2 gap-6">
            <form onSubmit={handleSendEmailCampaign} className="neon-card rounded-2xl p-6 space-y-4">
              <h2 className="text-lg font-bold">Disparar E-mail para Todos os Usuários ({users.length})</h2>
              <div>
                <label className="block text-xs text-[#8aa4c2] mb-1">Categoria</label>
                <select
                  value={mailCategory}
                  onChange={(e) => setMailCategory(e.target.value as "update" | "notice" | "promo")}
                  className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
                >
                  <option value="notice">Recado / Aviso Geral</option>
                  <option value="update">Lembrete de Atualização</option>
                  <option value="promo">Promoção / Novo Plugin ou Programa</option>
                </select>
              </div>
              <input
                required
                value={mailSubject}
                onChange={(e) => setMailSubject(e.target.value)}
                placeholder="Assunto do e-mail"
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                required
                value={mailHeadline}
                onChange={(e) => setMailHeadline(e.target.value)}
                placeholder="Título em destaque dentro do e-mail"
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <input
                value={mailImageUrl}
                onChange={(e) => setMailImageUrl(e.target.value)}
                placeholder="URL da imagem/banner (opcional)"
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <textarea
                required
                rows={5}
                value={mailBody}
                onChange={(e) => setMailBody(e.target.value)}
                placeholder="Escreva o conteúdo completo do e-mail..."
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={mailCtaLabel}
                  onChange={(e) => setMailCtaLabel(e.target.value)}
                  placeholder="Texto do botão (opcional)"
                  className="neon-input rounded-xl px-3.5 py-2.5 text-xs"
                />
                <input
                  value={mailCtaUrl}
                  onChange={(e) => setMailCtaUrl(e.target.value)}
                  placeholder="Link do botão (opcional)"
                  className="neon-input rounded-xl px-3.5 py-2.5 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={sendingMail}
                className="w-full neon-btn rounded-xl py-3 text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {sendingMail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Disparar Campanha Agora
              </button>
            </form>

            {/* Preview + Histórico */}
            <div className="space-y-6">
              <div className="neon-card rounded-2xl p-6">
                <h3 className="text-sm font-bold text-[#00d4ff] mb-3">Pré-visualização do E-mail</h3>
                <div className="rounded-xl border border-[#00d4ff]/25 bg-[#05080f] p-5">
                  <div className="text-[10px] tracking-widest uppercase text-[#00d4ff] font-bold">
                    {mailCategory === "promo"
                      ? "NOVIDADE & OFERTA"
                      : mailCategory === "update"
                      ? "NOVA ATUALIZAÇÃO"
                      : "AVISO OFICIAL"}
                  </div>
                  <div className="text-lg font-extrabold mt-1">
                    {mailHeadline || "Título do seu e-mail aparecerá aqui"}
                  </div>
                  {mailImageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={mailImageUrl}
                      alt="Preview"
                      className="w-full max-h-44 object-cover rounded-lg mt-3 border border-[#00d4ff]/25"
                    />
                  )}
                  <p className="text-xs text-[#c2d7eb] mt-3 whitespace-pre-line leading-relaxed">
                    {mailBody || "O texto personalizado do seu e-mail aparecerá aqui..."}
                  </p>
                  {mailCtaLabel && (
                    <div className="mt-4">
                      <span className="inline-block px-4 py-2 rounded-lg bg-[#00d4ff] text-[#05080f] font-bold text-xs">
                        {mailCtaLabel}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              <div className="neon-card rounded-2xl p-6 space-y-2">
                <h3 className="text-sm font-bold mb-2">Últimos Disparos</h3>
                {campaigns.length === 0 && (
                  <p className="text-xs text-[#6f8aa8]">Nenhum disparo realizado ainda.</p>
                )}
                {campaigns.map((c) => (
                  <div key={c.id} className="p-3 rounded-lg bg-white/5 text-xs flex justify-between">
                    <div>
                      <div className="font-semibold text-white">{c.subject}</div>
                      <div className="text-[#8aa4c2]">{c.recipients_count} destinatário(s)</div>
                    </div>
                    <span className="text-[#00d4ff] font-semibold uppercase text-[10px]">
                      {c.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: SUPORTE */}
        {tab === "support" && (
          <div className="neon-card rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold">Mensagens de Suporte</h2>
            {supportList.length === 0 && (
              <p className="text-xs text-[#8aa4c2]">Nenhuma mensagem de suporte até o momento.</p>
            )}
            {supportList.map((m) => (
              <div key={m.id} className="p-4 rounded-xl bg-white/5 border border-[#00d4ff]/15 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="font-bold text-white">
                    {m.subject} — <span className="text-[#00d4ff]">{m.profiles?.email}</span>
                  </span>
                  <span className="uppercase text-[10px] text-[#8aa4c2]">{m.status}</span>
                </div>
                <p className="text-xs text-[#b8d0e8]">{m.message}</p>
                {m.admin_reply ? (
                  <div className="text-xs text-emerald-300 bg-emerald-500/10 p-2.5 rounded-lg">
                    Sua resposta: {m.admin_reply}
                  </div>
                ) : (
                  <div className="flex gap-2 pt-2">
                    <input
                      value={replyDrafts[m.id] || ""}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [m.id]: e.target.value }))
                      }
                      placeholder="Escreva uma resposta..."
                      className="flex-1 neon-input rounded-lg px-3 py-2 text-xs"
                    />
                    <button
                      onClick={() => handleReplySupport(m.id)}
                      className="neon-btn px-4 py-2 rounded-lg text-xs cursor-pointer"
                    >
                      Responder
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
