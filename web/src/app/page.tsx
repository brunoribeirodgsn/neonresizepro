import Link from "next/link";
import {
  Sparkles,
  Layers,
  Cpu,
  ShieldCheck,
  RefreshCw,
  ArrowRight,
  Maximize2,
} from "lucide-react";

const FORMATS = [
  { ratio: "1:1", label: "Feed Quadrado", size: "1080 × 1080" },
  { ratio: "4:5", label: "Feed Retrato", size: "1080 × 1350" },
  { ratio: "4:3", label: "Apresentação", size: "1440 × 1080" },
  { ratio: "9:16", label: "Stories / Reels", size: "1080 × 1920" },
  { ratio: "16:9", label: "YouTube / Banner", size: "1920 × 1080" },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#05080f] text-[#ecf6ff] bg-[radial-gradient(ellipse_at_top,_rgba(0,212,255,0.14),_transparent_55%)]">
      {/* Header */}
      <header className="border-b border-[#00d4ff]/15 backdrop-blur-md sticky top-0 z-30 bg-[#05080f]/80">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 font-extrabold text-xl tracking-tight">
            <Sparkles className="w-5 h-5 text-[#00d4ff]" />
            <span>
              NeonResize <span className="neon-text">Pro</span>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/auth/login"
              className="text-sm text-[#8aa4c2] hover:text-white px-4 py-2 transition"
            >
              Entrar
            </Link>
            <Link
              href="/auth/register"
              className="neon-btn text-sm px-5 py-2.5 rounded-xl flex items-center gap-1.5"
            >
              Criar Conta <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="max-w-6xl mx-auto px-6 pt-20 pb-24">
        <div className="text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#00d4ff]/30 bg-[#00d4ff]/10 text-xs font-semibold text-[#00d4ff] mb-6">
            <Maximize2 className="w-3.5 h-3.5" />
            Plugin UXP Nativo para Adobe Photoshop
          </div>

          <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-tight">
            Redimensione PSDs em segundos{" "}
            <span className="neon-text">sem rasterizar nenhuma camada</span>.
          </h1>

          <p className="text-base sm:text-lg text-[#8aa4c2] mt-6 leading-relaxed">
            Duplique sua arte em nova aba para <strong className="text-white">1:1, 4:3, 4:5, 9:16 e 16:9</strong>{" "}
            mantendo textos, Smart Objects, formas, máscaras e efeitos 100% editáveis. Conecte sua própria chave
            do ChatGPT, Claude ou Gemini para reorganização inteligente do layout.
          </p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/auth/register"
              className="neon-btn px-8 py-4 rounded-xl text-base flex items-center gap-2"
            >
              Gerar meu Token agora <ArrowRight className="w-5 h-5" />
            </Link>
            <Link
              href="/dashboard"
              className="px-7 py-4 rounded-xl text-base font-semibold border border-[#00d4ff]/30 hover:bg-[#00d4ff]/10 transition"
            >
              Acessar meu Painel
            </Link>
          </div>
        </div>

        {/* Formatos */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-16">
          {FORMATS.map((f) => (
            <div key={f.ratio} className="neon-card rounded-2xl p-4 text-center">
              <div className="text-2xl font-extrabold neon-text">{f.ratio}</div>
              <div className="text-xs font-semibold text-white mt-1">{f.label}</div>
              <div className="text-[11px] text-[#8aa4c2] mt-0.5">{f.size} px</div>
            </div>
          ))}
        </div>

        {/* Features */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 mt-12">
          <div className="neon-card rounded-2xl p-6">
            <Layers className="w-7 h-7 text-[#00d4ff] mb-4" />
            <h3 className="font-bold text-white mb-2">100% Não-Destrutivo</h3>
            <p className="text-sm text-[#8aa4c2] leading-relaxed">
              Abre o resultado em nova aba preservando fontes, efeitos, máscaras, vetores e Smart Objects intactos.
            </p>
          </div>

          <div className="neon-card rounded-2xl p-6">
            <Cpu className="w-7 h-7 text-[#00d4ff] mb-4" />
            <h3 className="font-bold text-white mb-2">IA Opcional (BYOK)</h3>
            <p className="text-sm text-[#8aa4c2] leading-relaxed">
              Use sua própria chave da OpenAI, Claude ou Gemini para reposicionar cada elemento como um diretor de arte.
            </p>
          </div>

          <div className="neon-card rounded-2xl p-6">
            <ShieldCheck className="w-7 h-7 text-[#00d4ff] mb-4" />
            <h3 className="font-bold text-white mb-2">Licença por Token</h3>
            <p className="text-sm text-[#8aa4c2] leading-relaxed">
              Vinculado a 1 máquina por licença, com opção de resetar pelo site a cada 7 dias caso troque de PC.
            </p>
          </div>

          <div className="neon-card rounded-2xl p-6">
            <RefreshCw className="w-7 h-7 text-[#00d4ff] mb-4" />
            <h3 className="font-bold text-white mb-2">Atualizações & Changelog</h3>
            <p className="text-sm text-[#8aa4c2] leading-relaxed">
              Receba avisos e notas de versão direto dentro do painel no Photoshop, com download rápido em 1 clique.
            </p>
          </div>
        </div>
      </main>

      <footer className="border-t border-[#00d4ff]/15 py-8 text-center text-xs text-[#6f8aa8]">
        © {new Date().getFullYear()} NeonResize Pro — Todos os direitos reservados.
      </footer>
    </div>
  );
}
