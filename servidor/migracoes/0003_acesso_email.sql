-- Preserve os IDs usados pelos bancos individuais. Nunca una contas pelo e-mail.
create table contas_novas (
  id text primary key,
  google text unique,
  firebase_uid text unique,
  email text not null collate nocase unique,
  plano_id text not null default 'basico' references planos (id),
  situacao text not null default 'ativa' check (situacao in ('teste', 'ativa', 'atrasada', 'cancelada')),
  vence_em text check (date(vence_em) is vence_em),
  criado_em text not null,
  atualizado_em text not null,
  check ((google is null) <> (firebase_uid is null))
) strict;

insert into contas_novas (id, google, email, plano_id, situacao, vence_em, criado_em, atualizado_em)
  select id, google, trim(email), plano_id, situacao, vence_em, criado_em, atualizado_em from contas;
drop table contas;
alter table contas_novas rename to contas;
create index idx_contas_plano_situacao_vence on contas (plano_id, situacao, vence_em);
create index idx_contas_atualizado on contas (atualizado_em);
