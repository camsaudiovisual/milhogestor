-- A migração não muda limites, preços nem direitos das contas existentes.
create table pedidos (
  id text primary key,
  conta_id text not null references contas(id) on delete cascade,
  centavos integer not null check(centavos > 0),
  termos text not null,
  criado_em text not null,
  expira_em text not null,
  checkout text,
  aguardando text,
  pagamento text unique,
  liberacao text,
  atualizado_mp text,
  pago_em text,
  fim text,
  estado text not null default 'aberto' check(estado in ('aberto','pago','cancelado','revisao','expirado'))
) strict;

create unique index unico_aberto on pedidos(conta_id) where estado = 'aberto';
create index pedidos_conta on pedidos(conta_id, criado_em);
alter table contas add column pedido_atual text;

create table divergencias (
  pedido_id text not null references pedidos(id) on delete cascade,
  pagamento text not null,
  motivo text not null,
  criado_em text not null,
  resolvido_em text,
  primary key(pedido_id, pagamento, motivo)
) strict;

-- Um estorno pode chegar antes de outra notificação da mesma transação.
create table estornos (
  pagamento text primary key,
  pedido_id text not null references pedidos(id) on delete cascade
) strict;
