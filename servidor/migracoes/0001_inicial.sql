-- Lista central: só as contas e os planos. Os registros e as fotos ficam no banco de cada conta (src/conta.js).

create table planos (
  id text primary key,
  nome text not null,
  ordem integer not null,
  max_fazendas integer check (max_fazendas > 0), -- nulo = sem limite
  max_talhoes integer check (max_talhoes > 0), -- nulo = sem limite
  preco_mensal real check (preco_mensal >= 0) -- nulo = preço ainda não definido
) strict;

-- Durante os testes, o Básico não tem limite. O combinado para depois é 1 fazenda e 5 talhões.
insert into planos (id, nome, ordem, max_fazendas, max_talhoes) values
  ('basico', 'Básico', 1, null, null),
  ('produtor', 'Produtor', 2, 3, 30),
  ('profissional', 'Profissional', 3, null, null);

create table contas (
  id text primary key,
  google text not null unique, -- identificador da conta no Google, que não muda quando o e-mail muda
  email text not null,
  plano_id text not null default 'basico' references planos (id),
  situacao text not null default 'ativa' check (situacao in ('teste', 'ativa', 'atrasada', 'cancelada')),
  vence_em text check (date(vence_em) is vence_em), -- nulo = não vence
  criado_em text not null,
  atualizado_em text not null
) strict;
