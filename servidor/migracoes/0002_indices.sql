-- Índices usados pelas consultas de plano e sincronização.
create index if not exists idx_contas_plano_situacao_vence on contas (plano_id, situacao, vence_em);
create index if not exists idx_contas_atualizado on contas (atualizado_em);
