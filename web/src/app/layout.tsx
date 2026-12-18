import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NeonResize Pro — Plugin Inteligente de Redimensionamento para Photoshop",
  description:
    "Redimensione PSDs em 1:1, 4:3, 4:5, 9:16 e 16:9 em nova aba mantendo 100% das camadas, textos, vetores e efeitos editáveis sem rasterizar.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className="dark">
      <body className="antialiased selection:bg-[#00d4ff]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
