-- Vendas separadas da colheita, contas a pagar, fotos de comprovante, mais de uma ocorrência por vistoria
-- e um resumo por tabela para o app baixar só o que mudou.
create table public.vendas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fazenda_id uuid not null,
  safra_id uuid not null,
  data date not null,
  situacao text not null default 'entregue' check (situacao in ('contrato', 'entregue')),
  sacas numeric(12, 2) not null check (sacas > 0),
  preco_saca numeric(10, 2) not null check (preco_saca > 0),
  comprador public.texto_curto,
  observacoes public.texto_longo,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (fazenda_id, user_id) references public.fazendas (id, user_id),
  foreign key (safra_id, user_id) references public.safras (id, user_id)
);
create index on public.vendas (fazenda_id);
create index on public.vendas (safra_id);
create index on public.vendas (user_id);
alter table public.vendas enable row level security;
create policy dono on public.vendas for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.perfis where id = (select auth.uid()) and termos_aceitos_em is not null));
create trigger carimbar before update on public.vendas for each row execute function privado.carimbar_atualizacao();
revoke all on public.vendas from anon, authenticated;
grant select, insert, update, delete on public.vendas to authenticated;
grant all on public.vendas to service_role;

alter table public.despesas
  add column fotos text[] not null default '{}' check (cardinality(fotos) <= 6),
  add column pago boolean not null default true,
  add column vencimento date,
  add column sacas numeric(12, 2) check (sacas > 0); -- preenchido = combinada em sacas de milho
alter table public.colheitas
  add column fotos text[] not null default '{}' check (cardinality(fotos) <= 6);
alter table public.acompanhamentos
  add column outras_ocorrencias text[] not null default '{}' check (
    cardinality(outras_ocorrencias) <= 8
    and outras_ocorrencias <@ array['praga', 'doenca', 'daninhas', 'falta_chuva', 'excesso_chuva', 'vento', 'granizo', 'geada', 'outra']
  );

-- O RLS vale aqui dentro (security invoker): cada conta só soma as próprias linhas.
create function public.carimbos() returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  t text;
  carimbo text;
  todos jsonb := '{}';
begin
  foreach t in array array['perfis', 'fazendas', 'talhoes', 'safras', 'plantios', 'insumos', 'diario', 'despesas', 'acompanhamentos', 'colheitas', 'vendas'] loop
    execute format('select concat_ws(''|'', count(*), max(atualizado_em), sum(extract(epoch from atualizado_em))) from public.%I', t) into carimbo;
    todos := todos || jsonb_build_object(t, carimbo);
  end loop;
  return todos;
end $$;
revoke all on function public.carimbos() from public, anon;
grant execute on function public.carimbos() to authenticated;
