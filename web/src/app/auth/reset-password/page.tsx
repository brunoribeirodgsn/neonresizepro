"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Sparkles, Mail, CheckCircle2, Loader2 } from "lucide-react";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const supabase = createClient();
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
    });

    if (resetError) {
      setError(resetError.message);
      setLoading(false);
      return;
    }

    setSent(true);
    setLoading(false);
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[radial-gradient(circle_at_top,_rgba(0,212,255,0.14),_transparent_50%)]">
      <div className="w-full max-w-md neon-card rounded-2xl p-8">
        <div className="text-center mb-6">
          <Link href="/" className="inline-flex items-center gap-2 text-2xl font-extrabold">
            <Sparkles className="w-6 h-6 text-[#00d4ff]" />
            <span>
              NeonResize <span className="neon-text">Pro</span>
            </span>
          </Link>
          <p className="text-sm text-[#8aa4c2] mt-2">Recuperação de senha</p>
        </div>

        {sent ? (
          <div className="text-center py-4">
            <CheckCircle2 className="w-10 h-10 text-[#00d4ff] mx-auto mb-3" />
            <p className="text-sm text-[#c2d7eb]">
              Enviamos um link de redefinição de senha para <strong className="text-white">{email}</strong>.
            </p>
            <Link href="/auth/login" className="inline-block mt-6 text-xs text-[#00d4ff] hover:underline">
              Voltar ao login
            </Link>
          </div>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#8aa4c2] mb-1.5">Seu e-mail cadastrado</label>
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
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Enviar link de recuperação"}
            </button>

            <div className="text-center">
              <Link href="/auth/login" className="text-xs text-[#8aa4c2] hover:text-[#00d4ff]">
                Voltar para login
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
