// Banco para testes e para usar o app sem internet: Postgres de verdade (PGlite) com a mesma
// migração do Supabase. Do Supabase, imita só o que a migração e o app usam.
import { readdir, readFile } from "node:fs/promises"
import { PGlite } from "@electric-sql/pglite"

const MIGRACOES = new URL("../supabase/migrations/", import.meta.url)

const BASE_SUPABASE = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
grant usage on schema public to anon, authenticated, service_role;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  encrypted_password text not null default '',
  raw_user_meta_data jsonb,
  created_at timestamptz not null default now()
);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

create schema storage;
grant usage on schema storage to authenticated, service_role;
create table storage.buckets (
  id text primary key, name text not null, public boolean not null default false,
  file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null references storage.buckets (id),
  name text not null,
  unique (bucket_id, name)
);
alter table storage.objects enable row level security;
grant select, insert, update, delete on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as
  $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;

create table local.arquivos (nome text primary key, conteudo bytea not null);
`

/** Abre o banco. Sem pasta, ele vive só na memória. */
export async function abrirBanco(pasta) {
  const db = await PGlite.create(pasta)
  await db.exec("create schema if not exists local; create table if not exists local.migracoes (nome text primary key)")
  const { rows } = await db.query("select nome from local.migracoes")
  const feitas = new Set(rows.map((r) => r.nome))
  const arquivos = (await readdir(MIGRACOES)).filter((n) => n.endsWith(".sql")).sort()

  for (const nome of ["base", ...arquivos]) {
    if (feitas.has(nome)) continue
    const sql = nome === "base" ? BASE_SUPABASE : await readFile(new URL(nome, MIGRACOES), "utf8")
    await db.transaction(async (tx) => {
      await tx.exec(sql)
      await tx.query("insert into local.migracoes values ($1)", [nome])
    })
  }
  return db
}

/** Executa como o usuário informado, com o RLS valendo. Sem usuário, executa como visitante. */
export function comoUsuario(db, userId, acao) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""])
    await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`)
    return acao(tx)
  })
}
