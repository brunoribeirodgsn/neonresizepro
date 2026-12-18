-- ============================================================================
-- NeonResize Pro — Schema Completo para Supabase (PostgreSQL)
-- Execute este arquivo no SQL Editor do seu projeto Supabase:
-- https://supabase.com/dashboard/project/enioblzpzwfjkploouqb/sql/new
-- ============================================================================

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. TABELA DE PERFIS (profiles)
-- ============================================================================
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null default '',
  avatar_url text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_email on public.profiles (email);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and is_admin = (select p.is_admin from public.profiles p where p.id = (select auth.uid()))
  );

-- ============================================================================
-- 2. TABELA DE LICENÇAS / TOKENS (licenses)
-- 1 máquina por licença + cooldown de 7 dias para reset pelo usuário
-- ============================================================================
create table if not exists public.licenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  token text not null unique,
  status text not null default 'active' check (status in ('active', 'suspended', 'revoked')),
  machine_id text,
  machine_name text,
  bound_at timestamptz,
  last_seen_at timestamptz,
  last_user_reset_at timestamptz,
  plugin_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_licenses_user_id on public.licenses (user_id);
create index if not exists idx_licenses_token on public.licenses (token);
create index if not exists idx_licenses_status on public.licenses (status);

alter table public.licenses enable row level security;

drop policy if exists "licenses_select_own" on public.licenses;
create policy "licenses_select_own"
  on public.licenses
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Alterações em licenses (reset, bind de máquina, suspensão) são feitas via API server-side (service_role)

-- ============================================================================
-- 3. TABELA DE VERSÕES / ATUALIZAÇÕES DO PLUGIN (releases)
-- ============================================================================
create table if not exists public.releases (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  title text not null,
  changelog text not null,
  download_url text not null,
  is_mandatory boolean not null default false,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_releases_published_created
  on public.releases (is_published, created_at desc);

alter table public.releases enable row level security;

drop policy if exists "releases_select_published" on public.releases;
create policy "releases_select_published"
  on public.releases
  for select
  to authenticated, anon
  using (is_published = true);

-- ============================================================================
-- 4. TABELA DE AVISOS NO PLUGIN (announcements)
-- ============================================================================
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  type text not null default 'info' check (type in ('info', 'update', 'warning', 'promo')),
  image_url text,
  cta_label text,
  cta_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.announcements add column if not exists image_url text;

create index if not exists idx_announcements_active_created
  on public.announcements (is_active, created_at desc);

alter table public.announcements enable row level security;

drop policy if exists "announcements_select_active" on public.announcements;
create policy "announcements_select_active"
  on public.announcements
  for select
  to authenticated, anon
  using (is_active = true);

-- ============================================================================
-- 5. HISTÓRICO DE CAMPANHAS DE E-MAIL DO ADMIN (email_campaigns)
-- ============================================================================
create table if not exists public.email_campaigns (
  id uuid primary key default gen_random_uuid(),
  subject text not null,
  headline text not null,
  body text not null,
  image_url text,
  cta_label text,
  cta_url text,
  category text not null default 'notice' check (category in ('update', 'notice', 'promo')),
  recipients_count integer not null default 0,
  status text not null default 'sent' check (status in ('sent', 'partial', 'failed', 'simulated')),
  sent_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_campaigns_created
  on public.email_campaigns (created_at desc);

alter table public.email_campaigns enable row level security;
-- Sem policies para anon/authenticated: acesso exclusivo via API Admin (service_role)

-- ============================================================================
-- 6. MENSAGENS DE SUPORTE / CONTATO (support_messages)
-- ============================================================================
create table if not exists public.support_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  subject text not null,
  message text not null,
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  admin_reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_messages_user_id on public.support_messages (user_id);
create index if not exists idx_support_messages_status on public.support_messages (status, created_at desc);

alter table public.support_messages enable row level security;

drop policy if exists "support_select_own" on public.support_messages;
create policy "support_select_own"
  on public.support_messages
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "support_insert_own" on public.support_messages;
create policy "support_insert_own"
  on public.support_messages
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

-- ============================================================================
-- 7. FUNÇÕES E TRIGGERS (updated_at + criação automática de perfil e token)
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_licenses_updated_at on public.licenses;
create trigger trg_licenses_updated_at
  before update on public.licenses
  for each row execute function public.set_updated_at();

drop trigger if exists trg_support_updated_at on public.support_messages;
create trigger trg_support_updated_at
  before update on public.support_messages
  for each row execute function public.set_updated_at();

-- Gera token formatado NRP-XXXX-XXXX-XXXX-XXXX
create or replace function private_generate_license_token()
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  raw_hex text;
begin
  raw_hex := upper(encode(extensions.gen_random_bytes(8), 'hex'));
  return 'NRP-' || substr(raw_hex, 1, 4) || '-' || substr(raw_hex, 5, 4) || '-' || substr(raw_hex, 9, 4) || '-' || substr(raw_hex, 13, 4);
end;
$$;

-- Trigger ao criar usuário no Supabase Auth: cria profile + licença ativa automaticamente
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_avatar text;
  v_is_admin boolean;
begin
  v_name := coalesce(
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name',
    split_part(new.email, '@', 1)
  );
  v_avatar := coalesce(
    new.raw_user_meta_data ->> 'avatar_url',
    new.raw_user_meta_data ->> 'picture'
  );
  v_is_admin := lower(new.email) = 'lobaoslipknot@gmail.com';

  insert into public.profiles (id, email, full_name, avatar_url, is_admin)
  values (new.id, lower(new.email), v_name, v_avatar, v_is_admin)
  on conflict (id) do update set
    email = excluded.email,
    full_name = case when public.profiles.full_name = '' then excluded.full_name else public.profiles.full_name end,
    avatar_url = coalesce(public.profiles.avatar_url, excluded.avatar_url),
    is_admin = case when lower(excluded.email) = 'lobaoslipknot@gmail.com' then true else public.profiles.is_admin end;

  insert into public.licenses (user_id, token, status)
  values (new.id, public.private_generate_license_token(), 'active')
  on conflict (user_id) do nothing;

  return new;
end;
$$;

-- Revoga execução pública direta da função de trigger
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 8. STORAGE BUCKETS (avatars, email-assets, releases)
-- ============================================================================
insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', true),
  ('email-assets', 'email-assets', true),
  ('releases', 'releases', true)
on conflict (id) do nothing;

-- Avatars: qualquer pessoa pode ver; usuário autenticado faz upload/update na própria pasta (uid/*)
drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'avatars');

drop policy if exists "avatars_user_insert" on storage.objects;
create policy "avatars_user_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "avatars_user_update" on storage.objects;
create policy "avatars_user_update"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "avatars_user_delete" on storage.objects;
create policy "avatars_user_delete"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Email assets & releases: leitura pública (uploads feitos via API Admin com service_role)
drop policy if exists "email_assets_public_read" on storage.objects;
create policy "email_assets_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'email-assets');

drop policy if exists "releases_public_read" on storage.objects;
create policy "releases_public_read"
  on storage.objects for select
  to public
  using (bucket_id = 'releases');

-- ============================================================================
-- 9. DADOS INICIAIS (v1.0.0 + Aviso de Boas-Vindas)
-- ============================================================================
insert into public.releases (version, title, changelog, download_url, is_mandatory, is_published)
values (
  '1.0.0',
  'Lançamento Oficial NeonResize Pro v1.0.0',
  '- Redimensionamento não-destrutivo em nova aba (1:1, 4:3, 4:5, 9:16 e 16:9)
- Preservação total de textos, Smart Objects, formas, máscaras e efeitos sem rasterizar
- Modo Inteligente com IA (ChatGPT, Claude ou Gemini usando sua própria chave)
- Autenticação segura por Token (1 máquina por licença)
- Sistema de notificações e verificação automática de atualizações',
  'https://enioblzpzwfjkploouqb.supabase.co/storage/v1/object/public/releases/NeonResizePro-v1.0.0.ccx',
  false,
  true
)
on conflict (version) do nothing;

insert into public.announcements (title, message, type, is_active)
select
  'Bem-vindo ao NeonResize Pro!',
  'Seu plugin está ativo. Escolha qualquer proporção (1:1, 4:3, 4:5, 9:16 ou 16:9) para duplicar e redimensionar sua arte mantendo 100% das camadas editáveis.',
  'info',
  true
where not exists (select 1 from public.announcements);
