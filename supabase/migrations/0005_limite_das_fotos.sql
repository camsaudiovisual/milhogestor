-- A coluna fotos guarda até seis caminhos de 77 letras. Sem limite, caberia texto de qualquer tamanho nela.
alter table public.diario add constraint diario_fotos_tamanho check (octet_length(fotos::text) <= 600);
alter table public.acompanhamentos add constraint acompanhamentos_fotos_tamanho check (octet_length(fotos::text) <= 600);
alter table public.despesas add constraint despesas_fotos_tamanho check (octet_length(fotos::text) <= 600);
alter table public.colheitas add constraint colheitas_fotos_tamanho check (octet_length(fotos::text) <= 600);
