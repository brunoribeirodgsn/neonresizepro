"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Sparkles, User, Mail, Lock, CheckCircle2, Loader2 } from "lucide-react";

export default function RegisterPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    if (password.length < 6) {
      setError("A senha precisa ter pelo menos 6 caracteres.");
      setLoading(false);
      return;
    }

    try {
      const supabase = createClient();
      const { error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });

      if (signUpError) {
        setError(signUpError.message);
        setLoading(false);
        return;
      }

      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao conectar ao servidor de autenticação.");
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleRegister() {
    setGoogleLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
        },
      });
      if (oauthError) {
        setError(oauthError.message);
        setGoogleLoading(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao iniciar login com Google.");
      setGoogleLoading(false);
    }
  }

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[radial-gradient(circle_at_top,_rgba(0,212,255,0.14),_transparent_50%)]">
        <div className="w-full max-w-md neon-card rounded-2xl p-8 text-center">
          <CheckCircle2 className="w-12 h-12 text-[#00d4ff] mx-auto mb-4" />
          <h1 className="text-xl font-bold text-white">Ative sua conta!</h1>
          <p className="text-sm text-[#8aa4c2] mt-3 leading-relaxed">
            Enviamos um link de ativação para <strong className="text-white">{email}</strong>.
            Clique no link do e-mail para confirmar seu cadastro e liberar seu Token do NeonResize Pro.
          </p>
          <Link
            href="/auth/login"
            className="inline-block mt-6 neon-btn rounded-xl py-3 px-6 text-sm"
          >
            Ir para Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[radial-gradient(circle_at_top,_rgba(0,212,255,0.14),_transparent_50%)]">
      <div className="w-full max-w-md neon-card rounded-2xl p-8">
        <div className="text-center mb-7">
          <Link href="/" className="inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight">
            <Sparkles className="w-6 h-6 text-[#00d4ff]" />
            <span>
              NeonResize <span className="neon-text">Pro</span>
            </span>
          </Link>
          <p className="text-sm text-[#8aa4c2] mt-2">
            Crie sua conta para gerar seu Token exclusivo do Photoshop.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogleRegister}
          disabled={googleLoading}
          className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-[#00d4ff]/25 text-sm font-semibold transition cursor-pointer disabled:opacity-50"
        >
          {googleLoading ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#00d4ff]" />
          ) : (
            <span className="font-bold text-[#00d4ff]">G</span>
          )}
          Cadastrar com Google
        </button>

        <div className="flex items-center gap-3 my-5">
          <div className="h-px flex-1 bg-[#00d4ff]/15" />
          <span className="text-xs text-[#8aa4c2] uppercase tracking-wider">ou</span>
          <div className="h-px flex-1 bg-[#00d4ff]/15" />
        </div>

        <form onSubmit={handleRegister} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#8aa4c2] mb-1.5">Nome completo</label>
            <div className="relative">
              <User className="w-4 h-4 text-[#00d4ff]/70 absolute left-3.5 top-3.5" />
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Seu nome"
                className="w-full neon-input rounded-xl py-3 pl-10 pr-4 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#8aa4c2] mb-1.5">E-mail</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#00d4ff]/70 absolute left-3.5 top-3.5" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seu@email.com"
                className="w-full neon-input rounded-xl py-3 pl-10 pr-4 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#8aa4c2] mb-1.5">Senha</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#00d4ff]/70 absolute left-3.5 top-3.5" />
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full neon-input rounded-xl py-3 pl-10 pr-4 text-sm"
              />
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full neon-btn rounded-xl py-3 px-4 text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Criar conta e gerar Token"}
          </button>
        </form>

        <p className="text-center text-xs text-[#8aa4c2] mt-6">
          Já possui conta?{" "}
          <Link href="/auth/login" className="text-[#00d4ff] font-semibold hover:underline">
            Fazer login
          </Link>
        </p>
      </div>
    </div>
  );
}
