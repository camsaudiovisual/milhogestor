-- Mais categorias de despesa, pedidas por quem testou o app.
alter table public.despesas drop constraint despesas_categoria_check;
alter table public.despesas add constraint despesas_categoria_check check (categoria in (
  'analise_solo', 'preparo_solo', 'sementes', 'adubacao', 'defensivos', 'combustiveis', 'maquinas', 'mao_de_obra',
  'colheita', 'terceirizados', 'fretes', 'outras'
));
