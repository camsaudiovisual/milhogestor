-- Entrar com o Google: a conta nasce sem passar pelo formulário de cadastro.

-- O Google manda o nome em full_name e name, e não manda o aceite dos termos.
create or replace function privado.ao_criar_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  dados jsonb := coalesce(new.raw_user_meta_data, '{}');
  versao text := left(nullif(btrim(dados ->> 'termos_versao'), ''), 200);
begin
  insert into public.perfis (id, nome, telefone, termos_versao, termos_aceitos_em)
  values (
    new.id,
    left(coalesce(nullif(btrim(dados ->> 'nome'), ''), nullif(btrim(dados ->> 'full_name'), ''), nullif(btrim(dados ->> 'name'), ''), 'Produtor'), 200),
    left(nullif(btrim(dados ->> 'telefone'), ''), 200),
    versao,
    case when versao is not null then now() end
  );
  insert into public.assinaturas (id) values (new.id);
  return new;
end $$;

-- Quem ainda não aceitou grava o aceite uma vez, com a data do servidor. Depois disso ele não muda mais.
create or replace function privado.proteger_aceite() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.termos_aceitos_em is null and nullif(btrim(new.termos_versao), '') is not null then
    new.termos_aceitos_em := now();
  else
    new.termos_versao := old.termos_versao;
    new.termos_aceitos_em := old.termos_aceitos_em;
  end if;
  new.criado_em := old.criado_em;
  return new;
end $$;

-- Conta do Google já nasce com acesso. Até o aceite, ela não grava registros nem fotos, mesmo fora do app.
do $$
declare
  t text;
begin
  foreach t in array array['fazendas', 'talhoes', 'safras', 'plantios', 'insumos', 'diario', 'despesas', 'acompanhamentos', 'colheitas'] loop
    execute format('alter policy dono on public.%I with check (user_id = (select auth.uid())
      and exists (select 1 from public.perfis where id = (select auth.uid()) and termos_aceitos_em is not null))', t);
  end loop;
end $$;

alter policy fotos_do_dono on storage.objects
  with check (bucket_id = 'fotos' and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.jpg$')
    and exists (select 1 from public.perfis where id = (select auth.uid()) and termos_aceitos_em is not null));
