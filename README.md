# NeonResize Pro — Ecossistema Completo (Web + Admin + Plugin Photoshop UXP)

Plugin profissional para **Adobe Photoshop** com tema **Preto & Azul Neon**, redimensionamento **100% não-destrutivo** (sem rasterizar nenhuma camada), suporte a **IA BYOK** (ChatGPT, Claude ou Gemini), sistema de **licenciamento por Token (1 máquina por licença + cooldown de 7 dias para reset)**, **Painel Admin** com avisos in-app, versionamento/changelog e disparador de e-mails.

---

## Estrutura do Projeto

- `supabase/schema.sql` — Schema completo do banco PostgreSQL (tabelas, índices, RLS, trigger de perfil/licença e buckets de Storage).
- `web/` — Site + Painel do Usuário + Painel Admin + APIs (Next.js App Router pronto para **Vercel**).
- `plugin/` — Plugin UXP nativo do Photoshop (Manifest v5) + script `package-ccx.ps1` para gerar o instalador `.ccx`.

---

## Passo 1: Configurar o Supabase

1. Acesse o SQL Editor do seu projeto Supabase:  
   `https://supabase.com/dashboard/project/enioblzpzwfjkploouqb/sql/new`
2. Copie todo o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Para ativar o **Login com Google**:
   - No Supabase, vá em **Authentication → Providers → Google**, ative e insira seu Client ID / Secret do Google Cloud Console.
   - Em **Authentication → URL Configuration**, adicione sua URL local (`http://localhost:3000/auth/callback`) e depois sua URL da Vercel (`https://SEU-APP.vercel.app/auth/callback`).
4. Para ativar a **Confirmação/Ativação de conta por e-mail**:
   - Em **Authentication → Providers → Email**, mantenha **Confirm email** ativado.

---

## Passo 2: Rodar o Site localmente e subir na Vercel

### Localmente
```powershell
cd web
npm.cmd run dev
```
Abra `http://localhost:3000`, crie sua conta com o e-mail de administrador (`lobaoslipknot@gmail.com`) e você já terá acesso automático ao **Painel Admin** (`/admin`) e ao **Painel do Usuário** (`/dashboard`).

### Deploy na Vercel
1. Suba o repositório no GitHub (o `.env.local` já está protegido pelo `.gitignore`).
2. Importe na **Vercel** apontando o **Root Directory** para `web`.
3. Configure as variáveis de ambiente na Vercel (use `web/.env.example` como referência):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_URL`
   - `ADMIN_EMAIL=lobaoslipknot@gmail.com`
   - `RESEND_API_KEY` *(opcional: crie em [resend.com](https://resend.com) para disparos reais de e-mail)*
   - `RESEND_FROM_EMAIL`

---

## Passo 3: Instalar o Plugin no Photoshop

### Forma 1 — Instalador `.ccx` (para você e seus clientes)
O arquivo `plugin/dist/NeonResizePro-v1.0.0.ccx` já está pronto!
- Basta dar **2 cliques** no arquivo `.ccx` e a Adobe Creative Cloud instala automaticamente na pasta correta do Photoshop.
- Sempre que você editar o plugin e quiser gerar uma nova versão, atualize `"version"` em `plugin/manifest.json` e `PLUGIN_VERSION` em `plugin/main.js`, e rode:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\plugin\package-ccx.ps1
  ```
- Suba o `.ccx` gerado no bucket `releases` do Supabase Storage e publique a nova versão na aba **Atualizações** do Painel Admin (`/admin`).

### Forma 2 — Modo Desenvolvedor (UXP Developer Tool)
1. Abra o **Adobe UXP Developer Tool** e o **Adobe Photoshop**.
2. Clique em **Add Plugin** e selecione `plugin/manifest.json`.
3. Clique em **Load** para abrir o painel **NeonResize Pro** dentro do Photoshop.
4. Cole seu Token (copiado de `/dashboard`) e pronto!
