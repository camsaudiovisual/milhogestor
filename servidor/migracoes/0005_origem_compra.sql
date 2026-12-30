-- Só a confirmação no ambiente do pedido pode liberar a distribuição correspondente.
-- Pedidos anteriores sem origem comprovada não dão acesso ao instalador.
alter table pedidos add column ambiente text check (ambiente in ('teste','producao'));
