-- MilhoGestor: estrutura inicial do banco.
-- Toda linha tem dono (user_id) e o RLS só mostra a linha para o dono.
-- As chaves estrangeiras levam o user_id junto: um registro nunca aponta para dados de outra conta.

create schema if not exists privado;
revoke all on schema privado from public;

create domain public.texto_curto as text check (length(value) <= 200);
create domain public.texto_longo as text check (length(value) <= 4000);

-- Planos, assinatura e pagamentos -------------------------------------------

create table public.planos (
  id text primary key,
  nome public.texto_curto not null,
  ordem smallint not null,
  max_fazendas integer check (max_fazendas > 0), -- nulo = sem limite
  max_talhoes integer check (max_talhoes > 0),   -- nulo = sem limite
  preco_mensal numeric(10, 2) check (preco_mensal >= 0) -- nulo = preço ainda não definido
);

insert into public.planos (id, nome, ordem, max_fazendas, max_talhoes) values
  ('basico', 'Básico', 1, 1, 5),
  ('produtor', 'Produtor', 2, 3, 30),
  ('profissional', 'Profissional', 3, null, null);

create table public.assinaturas (
  id uuid primary key references auth.users (id) on delete cascade, -- mesmo id do usuário
  plano_id text not null default 'basico' references public.planos (id),
  situacao text not null default 'ativa' check (situacao in ('teste', 'ativa', 'atrasada', 'cancelada')),
  vence_em date, -- nulo = não vence
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.pagamentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  plano_id text not null references public.planos (id),
  valor numeric(10, 2) not null check (valor >= 0),
  vencimento date not null,
  pago_em timestamptz,
  situacao text not null default 'pendente' check (situacao in ('pendente', 'pago', 'cancelado')),
  provedor public.texto_curto,
  referencia_externa public.texto_curto,
  criado_em timestamptz not null default now()
);
create index on public.pagamentos (user_id);

-- Dados do produtor ----------------------------------------------------------

create table public.perfis (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade, -- mesmo id do usuário
  nome public.texto_curto not null check (btrim(nome) <> ''),
  telefone public.texto_curto,
  peso_saca_kg numeric(6, 2) not null default 60 check (peso_saca_kg between 1 and 1000),
  termos_versao public.texto_curto,
  termos_aceitos_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.fazendas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome public.texto_curto not null check (btrim(nome) <> ''),
  municipio public.texto_curto not null check (btrim(municipio) <> ''),
  uf text not null check (uf in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO')),
  area_total_ha numeric(12, 2) not null check (area_total_ha > 0),
  observacoes public.texto_longo,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, user_id)
);

create table public.talhoes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  fazenda_id uuid not null,
  nome public.texto_curto not null check (btrim(nome) <> ''),
  area_ha numeric(12, 2) not null check (area_ha > 0),
  tipo_solo text check (tipo_solo in ('arenoso', 'medio', 'argiloso', 'muito_argiloso', 'organico', 'nao_sei')),
  historico public.texto_longo,
  observacoes public.texto_longo,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, user_id),
  unique (id, fazenda_id, user_id),
  foreign key (fazenda_id, user_id) references public.fazendas (id, user_id)
);
create index on public.talhoes (fazenda_id);

create table public.safras (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  epoca text not null check (epoca in ('verao', 'safrinha', 'inverno')),
  ano_agricola text not null check (
    ano_agricola ~ '^[0-9]{4}/[0-9]{4}$' and right(ano_agricola, 4)::int = left(ano_agricola, 4)::int + 1
  ),
  preco_saca_previsto numeric(10, 2) check (preco_saca_previsto > 0),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, user_id)
);

create table public.plantios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  safra_id uuid not null,
  talhao_id uuid not null,
  area_plantada_ha numeric(12, 2) not null check (area_plantada_ha > 0),
  data_plantio date not null,
  cultivar public.texto_curto not null check (btrim(cultivar) <> ''),
  sementes_por_ha integer check (sementes_por_ha > 0),
  espacamento_cm numeric(6, 1) check (espacamento_cm > 0),
  populacao_ha integer check (populacao_ha > 0),
  adubacao public.texto_curto,
  fertilizante_kg_ha numeric(10, 2) check (fertilizante_kg_ha >= 0),
  previsao_colheita date,
  produtividade_esperada_sc_ha numeric(8, 2) check (produtividade_esperada_sc_ha > 0),
  observacoes public.texto_longo,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, user_id),
  check (previsao_colheita > data_plantio),
  foreign key (safra_id, user_id) references public.safras (id, user_id),
  foreign key (talhao_id, user_id) references public.talhoes (id, user_id)
);
create index on public.plantios (safra_id);
create index on public.plantios (talhao_id);

create table public.insumos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome public.texto_curto not null check (btrim(nome) <> ''),
  categoria text not null check (categoria in ('semente', 'fertilizante', 'defensivo', 'tratamento_semente', 'combustivel', 'outro')),
  unidade text not null check (unidade in ('kg', 'g', 't', 'L', 'mL', 'saco', 'dose', 'un')),
  estoque_inicial numeric(14, 3) not null default 0 check (estoque_inicial >= 0),
  estoque_minimo numeric(14, 3) check (estoque_minimo >= 0),
  preco_compra numeric(12, 2) check (preco_compra >= 0),
  fornecedor public.texto_curto,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, user_id)
);

create table public.diario (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo text not null check (tipo in ('preparo_solo', 'plantio', 'adubacao', 'defensivo', 'pragas_doencas', 'irrigacao', 'chuva', 'tratos', 'mao_de_obra', 'maquinas')),
  situacao text not null default 'feita' check (situacao in ('planejada', 'feita')),
  data date not null,
  talhao_id uuid not null,
  safra_id uuid,
  descricao public.texto_curto not null check (btrim(descricao) <> ''),
  insumo_id uuid,
  quantidade numeric(14, 3) check (quantidade >= 0),
  unidade public.texto_curto,
  observacoes public.texto_longo,
  fotos text[] not null default '{}' check (cardinality(fotos) <= 6),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (talhao_id, user_id) references public.talhoes (id, user_id),
  foreign key (safra_id, user_id) references public.safras (id, user_id),
  foreign key (insumo_id, user_id) references public.insumos (id, user_id)
);
create index on public.diario (talhao_id);
create index on public.diario (safra_id);
create index on public.diario (insumo_id);

create table public.despesas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data date not null,
  categoria text not null check (categoria in ('sementes', 'adubacao', 'defensivos', 'combustiveis', 'maquinas', 'mao_de_obra', 'terceirizados', 'fretes', 'outras')),
  descricao public.texto_curto not null check (btrim(descricao) <> ''),
  valor numeric(14, 2) not null check (valor > 0),
  fazenda_id uuid not null,
  safra_id uuid not null,
  talhao_id uuid, -- nulo = gasto da fazenda toda, dividido entre os talhões plantados
  insumo_id uuid, -- preenchido = compra que entra no estoque
  quantidade numeric(14, 3) check (quantidade > 0),
  fornecedor public.texto_curto,
  observacoes public.texto_longo,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (fazenda_id, user_id) references public.fazendas (id, user_id),
  foreign key (safra_id, user_id) references public.safras (id, user_id),
  foreign key (talhao_id, fazenda_id, user_id) references public.talhoes (id, fazenda_id, user_id), -- talhão da própria fazenda
  foreign key (insumo_id, user_id) references public.insumos (id, user_id)
);
create index on public.despesas (fazenda_id);
create index on public.despesas (safra_id);
create index on public.despesas (talhao_id);
create index on public.despesas (insumo_id);

create table public.acompanhamentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plantio_id uuid not null,
  estagio text not null check (estagio in ('emergencia', 'vegetativo', 'florescimento', 'espigas', 'enchimento', 'maturacao', 'colheita')),
  data date not null,
  ocorrencia text check (ocorrencia in ('praga', 'doenca', 'daninhas', 'falta_chuva', 'excesso_chuva', 'vento', 'granizo', 'geada', 'outra')),
  observacoes public.texto_longo,
  fotos text[] not null default '{}' check (cardinality(fotos) <= 6),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (plantio_id, user_id) references public.plantios (id, user_id)
);
create index on public.acompanhamentos (plantio_id);

create table public.colheitas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  safra_id uuid not null,
  talhao_id uuid not null,
  data date not null,
  area_colhida_ha numeric(12, 2) not null check (area_colhida_ha > 0),
  quantidade_kg numeric(14, 2) not null check (quantidade_kg >= 0), -- zero = lavoura perdida
  peso_saca_kg numeric(6, 2) not null default 60 check (peso_saca_kg between 1 and 1000),
  preco_saca numeric(10, 2) check (preco_saca > 0), -- nulo = ainda não vendida
  encerrada boolean not null default false, -- true = não sobrou milho no talhão, mesmo com área perdida
  observacoes public.texto_longo,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  foreign key (safra_id, user_id) references public.safras (id, user_id),
  foreign key (talhao_id, user_id) references public.talhoes (id, user_id)
);
create index on public.colheitas (safra_id);
create index on public.colheitas (talhao_id);

-- Funções internas -----------------------------------------------------------

create function privado.carimbar_atualizacao() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.atualizado_em := now();
  return new;
end $$;

-- Todo usuário novo ganha perfil (com o aceite dos termos) e assinatura Básico.
create function privado.ao_criar_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  dados jsonb := coalesce(new.raw_user_meta_data, '{}');
  versao text := left(nullif(btrim(dados ->> 'termos_versao'), ''), 200);
begin
  insert into public.perfis (id, nome, telefone, termos_versao, termos_aceitos_em)
  values (
    new.id,
    coalesce(left(nullif(btrim(dados ->> 'nome'), ''), 200), 'Produtor'),
    left(nullif(btrim(dados ->> 'telefone'), ''), 200),
    versao,
    case when versao is not null then now() end
  );
  insert into public.assinaturas (id) values (new.id);
  return new;
end $$;

create trigger ao_criar_usuario after insert on auth.users
  for each row execute function privado.ao_criar_usuario();

-- Limite do plano. Roda depois do insert porque, antes, uma edição enviada como upsert também contaria.
-- Plano vencido ou cancelado volta ao limite do Básico, sem bloquear o que já foi cadastrado.
create function privado.conferir_limite_do_plano() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  limite integer;
  total integer;
begin
  -- Trava a assinatura para dois envios ao mesmo tempo não passarem juntos do limite.
  perform 1 from public.assinaturas where id = new.user_id for update;

  select case tg_table_name when 'fazendas' then p.max_fazendas else p.max_talhoes end
    into limite
    from public.planos p
   where p.id = coalesce(
     (select a.plano_id from public.assinaturas a
       where a.id = new.user_id
         and a.situacao in ('teste', 'ativa')
         and (a.vence_em is null or a.vence_em >= (now() at time zone 'America/Sao_Paulo')::date)),
     'basico');

  if limite is not null then
    execute format('select count(*) from public.%I where user_id = $1', tg_table_name)
      into total using new.user_id;
    if total > limite then
      raise exception 'limite_do_plano' using hint = tg_table_name;
    end if;
  end if;
  return null;
end $$;

create trigger conferir_limite after insert on public.fazendas
  for each row execute function privado.conferir_limite_do_plano();
create trigger conferir_limite after insert on public.talhoes
  for each row execute function privado.conferir_limite_do_plano();

-- O aceite dos termos e a data do cadastro servem de prova: o produtor não muda depois de gravados.
create function privado.proteger_aceite() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.termos_versao := old.termos_versao;
  new.termos_aceitos_em := old.termos_aceitos_em;
  new.criado_em := old.criado_em;
  return new;
end $$;

-- LGPD: o próprio produtor apaga a conta. As linhas saem em cascata.
-- O armazenamento de fotos não faz cascata: o aplicativo apaga as fotos antes, e aqui se confere que não sobrou nenhuma.
create function public.excluir_minha_conta(conta_confirmada uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- A sessão de outra aba pode mudar entre a confirmação na tela e cada chamada.
  if conta_confirmada is null or conta_confirmada is distinct from auth.uid() then
    raise exception 'conta_mudou';
  end if;
  if exists (select 1 from storage.objects where bucket_id = 'fotos' and name like (select auth.uid())::text || '/%') then
    raise exception 'fotos_restantes';
  end if;
  delete from auth.users where id = (select auth.uid());
end $$;

-- Permissões -----------------------------------------------------------------

do $$
declare
  t text;
begin
  -- Tabelas em que o produtor lê e grava só o que é dele.
  foreach t in array array['fazendas', 'talhoes', 'safras', 'plantios', 'insumos', 'diario', 'despesas', 'acompanhamentos', 'colheitas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy dono on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('create index on public.%I (user_id)', t);
    execute format('create trigger carimbar before update on public.%I for each row execute function privado.carimbar_atualizacao()', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;

  foreach t in array array['perfis', 'planos', 'assinaturas', 'pagamentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

create trigger carimbar before update on public.perfis
  for each row execute function privado.carimbar_atualizacao();
create trigger carimbar before update on public.assinaturas
  for each row execute function privado.carimbar_atualizacao();
create trigger proteger_aceite before update on public.perfis
  for each row when (current_user = 'authenticated') execute function privado.proteger_aceite();

grant insert, update on public.perfis to authenticated;
create policy dono on public.perfis for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Plano, assinatura e pagamento só mudam pelo painel do Supabase ou por um provedor de pagamento (service_role).
create policy leitura on public.planos for select to authenticated using (true);
create policy dono on public.assinaturas for select to authenticated using (id = (select auth.uid()));
create policy dono on public.pagamentos for select to authenticated using (user_id = (select auth.uid()));

revoke all on function public.excluir_minha_conta(uuid) from public, anon;
grant execute on function public.excluir_minha_conta(uuid) to authenticated;

-- Fotos: pasta privada, cada produtor só alcança a própria (fotos/<id do usuário>/<id da foto>.jpg, sem subpastas).
-- Gravar exige que a conta ainda exista: o acesso de um aparelho continua válido por até uma hora depois da exclusão.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy fotos_do_dono on storage.objects for all to authenticated
  using (bucket_id = 'fotos' and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.jpg$'))
  with check (bucket_id = 'fotos' and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f-]{36}\.jpg$')
    and exists (select 1 from public.perfis where id = (select auth.uid())));
