"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  Sparkles,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  Download,
  User,
  Lock,
  MessageSquare,
  LogOut,
  Shield,
  Monitor,
  Bell,
  Loader2,
  Upload,
} from "lucide-react";

interface DashboardData {
  profile: {
    id: string;
    email: string;
    full_name: string;
    avatar_url: string | null;
    is_admin: boolean;
  };
  license: {
    id: string;
    token: string;
    status: string;
    machine_id: string | null;
    machine_name: string | null;
    bound_at: string | null;
    last_seen_at: string | null;
    last_user_reset_at: string | null;
    plugin_version: string | null;
  };
  cooldown: {
    canReset: boolean;
    nextResetAt: string | null;
    remainingDays: number;
    remainingHours: number;
  };
  latestRelease: {
    version: string;
    title: string;
    changelog: string;
    download_url: string;
    created_at: string;
  } | null;
  announcements: Array<{
    id: string;
    title: string;
    message: string;
    type: string;
    created_at: string;
  }>;
  supportMessages: Array<{
    id: string;
    subject: string;
    message: string;
    status: string;
    admin_reply: string | null;
    created_at: string;
  }>;
}

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Perfil
  const [fullName, setFullName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Senha
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Suporte
  const [supportSubject, setSupportSubject] = useState("");
  const [supportBody, setSupportBody] = useState("");
  const [sendingSupport, setSendingSupport] = useState(false);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 5000);
  }

  async function loadData() {
    const res = await fetch("/api/user/profile", { cache: "no-store" });
    if (res.status === 401) {
      router.push("/auth/login");
      return;
    }
    const json = await res.json();
    setData(json);
    setFullName(json.profile?.full_name || "");
    setAvatarUrl(json.profile?.avatar_url || "");
    setLoading(false);
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCopyToken() {
    if (!data?.license.token) return;
    await navigator.clipboard.writeText(data.license.token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleResetToken() {
    if (
      !confirm(
        "Deseja gerar um novo Token? O plugin na máquina atual será bloqueado até você inserir o novo token (você poderá resetar novamente após 7 dias)."
      )
    ) {
      return;
    }
    setResetting(true);
    const res = await fetch("/api/user/reset-token", { method: "POST" });
    const json = await res.json();
    setResetting(false);
    if (!res.ok) {
      showToast(json.error || "Erro ao resetar token.");
      return;
    }
    showToast(json.message);
    await loadData();
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    const res = await fetch("/api/user/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ full_name: fullName, avatar_url: avatarUrl }),
    });
    setSavingProfile(false);
    if (res.ok) {
      showToast("Perfil atualizado com sucesso!");
      await loadData();
    } else {
      showToast("Erro ao salvar perfil.");
    }
  }

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !data) return;
    setUploadingAvatar(true);

    const supabase = createClient();
    const ext = file.name.split(".").pop() || "png";
    const filePath = `${data.profile.id}/avatar.${ext}`;

    const { error } = await supabase.storage
      .from("avatars")
      .upload(filePath, file, { upsert: true });

    if (error) {
      showToast("Erro ao enviar imagem: " + error.message);
      setUploadingAvatar(false);
      return;
    }

    const { data: urlData } = supabase.storage.from("avatars").getPublicUrl(filePath);
    const freshUrl = `${urlData.publicUrl}?t=${Date.now()}`;
    setAvatarUrl(freshUrl);

    await fetch("/api/user/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ avatar_url: freshUrl }),
    });

    setUploadingAvatar(false);
    showToast("Foto de perfil atualizada!");
    await loadData();
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast("A nova senha precisa ter no mínimo 6 caracteres.");
      return;
    }
    setSavingPassword(true);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setSavingPassword(false);
    if (error) {
      showToast("Erro ao trocar senha: " + error.message);
    } else {
      setNewPassword("");
      showToast("Senha alterada com sucesso!");
    }
  }

  async function handleSendSupport(e: React.FormEvent) {
    e.preventDefault();
    setSendingSupport(true);
    const res = await fetch("/api/user/support", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subject: supportSubject, message: supportBody }),
    });
    setSendingSupport(false);
    if (res.ok) {
      setSupportSubject("");
      setSupportBody("");
      showToast("Mensagem enviada ao suporte!");
      await loadData();
    } else {
      showToast("Erro ao enviar mensagem.");
    }
  }

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/auth/login");
  }

  if (loading || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#05080f]">
        <Loader2 className="w-8 h-8 animate-spin text-[#00d4ff]" />
      </div>
    );
  }

  const initials = (data.profile.full_name || data.profile.email || "U")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-[#05080f] text-[#ecf6ff] pb-16">
      {/* Topbar */}
      <header className="border-b border-[#00d4ff]/15 bg-[#070d19]/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-extrabold text-lg">
            <Sparkles className="w-5 h-5 text-[#00d4ff]" />
            <span>
              NeonResize <span className="neon-text">Pro</span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            {data.profile.is_admin && (
              <Link
                href="/admin"
                className="flex items-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-lg bg-[#00d4ff]/15 border border-[#00d4ff]/40 text-[#00d4ff] hover:bg-[#00d4ff]/25 transition"
              >
                <Shield className="w-3.5 h-3.5" />
                Painel Admin
              </Link>
            )}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-xs text-[#8aa4c2] hover:text-white px-3 py-2 rounded-lg hover:bg-white/5 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Sair
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 pt-8 space-y-6">
        {toast && (
          <div className="p-4 rounded-xl bg-[#00d4ff]/15 border border-[#00d4ff]/40 text-sm text-[#ecf6ff]">
            {toast}
          </div>
        )}

        {/* Avisos ativos */}
        {data.announcements.length > 0 && (
          <div className="neon-card rounded-2xl p-5 border-[#00d4ff]/35">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#00d4ff] mb-2">
              <Bell className="w-4 h-4" /> Aviso Oficial
            </div>
            <h3 className="font-bold text-white">{data.announcements[0].title}</h3>
            <p className="text-sm text-[#b8d0e8] mt-1 whitespace-pre-line">
              {data.announcements[0].message}
            </p>
          </div>
        )}

        {/* Grid Principal: Token + Download */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Token Card */}
          <div className="lg:col-span-2 neon-card rounded-2xl p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-[#00d4ff]" />
                <h2 className="text-lg font-bold">Seu Token do Photoshop</h2>
              </div>
              <span
                className={`text-xs font-bold px-3 py-1 rounded-full ${
                  data.license.status === "active"
                    ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                    : "bg-red-500/15 text-red-300 border border-red-500/30"
                }`}
              >
                {data.license.status === "active" ? "LICENÇA ATIVA" : "SUSPENSA"}
              </span>
            </div>

            <p className="text-xs text-[#8aa4c2] mb-4">
              Cole este token na primeira vez que abrir o NeonResize Pro dentro do Photoshop. Válido
              para <strong>1 máquina</strong>.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 bg-[#05080f] border border-[#00d4ff]/35 rounded-xl px-4 py-3.5 font-mono text-base tracking-widest text-[#00d4ff] select-all">
                {data.license.token}
              </div>
              <button
                onClick={handleCopyToken}
                className="neon-btn px-5 py-3.5 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? "Copiado!" : "Copiar Token"}
              </button>
            </div>

            <div className="mt-5 pt-5 border-t border-[#00d4ff]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-[#8aa4c2] space-y-1">
                <div className="flex items-center gap-2">
                  <Monitor className="w-4 h-4 text-[#00d4ff]" />
                  <span>
                    Máquina vinculada:{" "}
                    <strong className="text-white">
                      {data.license.machine_name || "Nenhuma (aguardando 1º acesso no Photoshop)"}
                    </strong>
                  </span>
                </div>
                {!data.cooldown.canReset && !data.profile.is_admin && (
                  <div className="text-amber-300">
                    Próximo reset disponível em {data.cooldown.remainingDays}d{" "}
                    {data.cooldown.remainingHours}h.
                  </div>
                )}
              </div>

              <button
                onClick={handleResetToken}
                disabled={resetting || (!data.cooldown.canReset && !data.profile.is_admin)}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-[#00d4ff]/30 hover:bg-[#00d4ff]/10 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {resetting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5 text-[#00d4ff]" />
                )}
                Resetar Token (cooldown 7 dias)
              </button>
            </div>
          </div>

          {/* Download / Atualização Card */}
          <div className="neon-card rounded-2xl p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2.5 mb-3">
                <Download className="w-5 h-5 text-[#00d4ff]" />
                <h2 className="text-lg font-bold">Instalar / Atualizar</h2>
              </div>
              {data.latestRelease ? (
                <>
                  <div className="inline-block text-xs font-bold px-2.5 py-1 rounded-md bg-[#00d4ff]/15 text-[#00d4ff] mb-3">
                    Versão {data.latestRelease.version}
                  </div>
                  <p className="text-xs text-[#8aa4c2] whitespace-pre-line leading-relaxed max-h-36 overflow-y-auto">
                    {data.latestRelease.changelog}
                  </p>
                </>
              ) : (
                <p className="text-xs text-[#8aa4c2]">Nenhuma versão publicada ainda.</p>
              )}
            </div>

            {data.latestRelease && (
              <a
                href={data.latestRelease.download_url}
                target="_blank"
                rel="noreferrer"
                className="mt-5 neon-btn w-full py-3 px-4 rounded-xl text-sm flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Baixar Plugin (.ccx)
              </a>
            )}
          </div>
        </div>

        {/* Grid Secundário: Perfil + Senha + Suporte */}
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Perfil & Foto */}
          <div className="neon-card rounded-2xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <User className="w-5 h-5 text-[#00d4ff]" />
              <h2 className="text-base font-bold">Meu Perfil</h2>
            </div>

            <div className="flex items-center gap-4 mb-5">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt="Avatar"
                  className="w-16 h-16 rounded-full object-cover border-2 border-[#00d4ff]"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-[#00d4ff]/15 border-2 border-[#00d4ff] flex items-center justify-center font-bold text-[#00d4ff] text-lg">
                  {initials}
                </div>
              )}

              <label className="text-xs font-semibold px-3.5 py-2 rounded-lg border border-[#00d4ff]/30 hover:bg-[#00d4ff]/10 cursor-pointer flex items-center gap-1.5">
                {uploadingAvatar ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#00d4ff]" />
                )}
                Trocar foto
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleAvatarUpload}
                />
              </label>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div>
                <label className="block text-xs text-[#8aa4c2] mb-1">Nome exibido no plugin</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-[#8aa4c2] mb-1">E-mail</label>
                <input
                  type="email"
                  disabled
                  value={data.profile.email}
                  className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm opacity-60"
                />
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="w-full neon-btn rounded-xl py-2.5 text-sm cursor-pointer"
              >
                {savingProfile ? "Salvando..." : "Salvar perfil"}
              </button>
            </form>
          </div>

          {/* Trocar Senha */}
          <div className="neon-card rounded-2xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <Lock className="w-5 h-5 text-[#00d4ff]" />
              <h2 className="text-base font-bold">Segurança & Senha</h2>
            </div>
            <p className="text-xs text-[#8aa4c2] mb-4">
              Defina ou altere sua senha de acesso ao site.
            </p>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <div>
                <label className="block text-xs text-[#8aa4c2] mb-1">Nova senha</label>
                <input
                  type="password"
                  minLength={6}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="w-full py-2.5 rounded-xl text-sm font-semibold border border-[#00d4ff]/35 hover:bg-[#00d4ff]/15 transition cursor-pointer"
              >
                {savingPassword ? "Atualizando..." : "Atualizar senha"}
              </button>
            </form>
          </div>

          {/* Contato / Suporte */}
          <div className="neon-card rounded-2xl p-6">
            <div className="flex items-center gap-2 mb-4">
              <MessageSquare className="w-5 h-5 text-[#00d4ff]" />
              <h2 className="text-base font-bold">Entrar em Contato</h2>
            </div>
            <form onSubmit={handleSendSupport} className="space-y-3">
              <input
                type="text"
                required
                value={supportSubject}
                onChange={(e) => setSupportSubject(e.target.value)}
                placeholder="Assunto"
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm"
              />
              <textarea
                rows={3}
                required
                value={supportBody}
                onChange={(e) => setSupportBody(e.target.value)}
                placeholder="Como podemos te ajudar?"
                className="w-full neon-input rounded-xl px-3.5 py-2.5 text-sm resize-none"
              />
              <button
                type="submit"
                disabled={sendingSupport}
                className="w-full neon-btn rounded-xl py-2.5 text-sm cursor-pointer"
              >
                {sendingSupport ? "Enviando..." : "Enviar mensagem"}
              </button>
            </form>

            {data.supportMessages.length > 0 && (
              <div className="mt-4 pt-4 border-t border-[#00d4ff]/15 space-y-2 max-h-40 overflow-y-auto">
                {data.supportMessages.map((m) => (
                  <div key={m.id} className="text-xs bg-white/5 rounded-lg p-2.5">
                    <div className="font-semibold text-white">{m.subject}</div>
                    {m.admin_reply && (
                      <div className="text-[#00d4ff] mt-1">Resposta: {m.admin_reply}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
