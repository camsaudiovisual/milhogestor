// Linhas do banco. Datas são textos AAAA-MM-DD, para o fuso horário nunca mudar o dia.

export type Epoca = "verao" | "safrinha" | "inverno"
export type TipoSolo = "arenoso" | "medio" | "argiloso" | "muito_argiloso" | "organico" | "nao_sei"
export type TipoDiario =
  | "preparo_solo"
  | "plantio"
  | "adubacao"
  | "defensivo"
  | "pragas_doencas"
  | "irrigacao"
  | "chuva"
  | "tratos"
  | "mao_de_obra"
  | "maquinas"
export type CategoriaInsumo =
  | "semente"
  | "fertilizante"
  | "defensivo"
  | "tratamento_semente"
  | "combustivel"
  | "outro"
export type CategoriaDespesa =
  | "analise_solo"
  | "preparo_solo"
  | "sementes"
  | "adubacao"
  | "defensivos"
  | "combustiveis"
  | "maquinas"
  | "mao_de_obra"
  | "colheita"
  | "terceirizados"
  | "fretes"
  | "outras"
export type Estagio =
  | "emergencia"
  | "vegetativo"
  | "florescimento"
  | "espigas"
  | "enchimento"
  | "maturacao"
  | "colheita"
export type Ocorrencia =
  | "praga"
  | "doenca"
  | "daninhas"
  | "falta_chuva"
  | "excesso_chuva"
  | "vento"
  | "granizo"
  | "geada"
  | "outra"

export type Perfil = {
  id: string
  nome: string
  telefone: string | null
  peso_saca_kg: number
  termos_versao: string | null
  termos_aceitos_em: string | null
}

export type Fazenda = {
  id: string
  nome: string
  municipio: string
  uf: string
  area_total_ha: number
  observacoes: string | null
}

export type Talhao = {
  id: string
  fazenda_id: string
  nome: string
  area_ha: number
  tipo_solo: TipoSolo | null
  historico: string | null
  observacoes: string | null
}

export type Safra = {
  id: string
  epoca: Epoca
  ano_agricola: string
  preco_saca_previsto: number | null
}

export type Plantio = {
  id: string
  safra_id: string
  talhao_id: string
  area_plantada_ha: number
  data_plantio: string
  cultivar: string
  sementes_por_ha: number | null
  espacamento_cm: number | null
  populacao_ha: number | null
  adubacao: string | null
  fertilizante_kg_ha: number | null
  previsao_colheita: string | null
  produtividade_esperada_sc_ha: number | null
  observacoes: string | null
}

export type Insumo = {
  id: string
  nome: string
  categoria: CategoriaInsumo
  unidade: string
  estoque_inicial: number
  estoque_minimo: number | null
  preco_compra: number | null
  fornecedor: string | null
}

export type Diario = {
  id: string
  tipo: TipoDiario
  situacao: "planejada" | "feita"
  data: string
  talhao_id: string
  safra_id: string | null
  descricao: string
  insumo_id: string | null
  quantidade: number | null
  unidade: string | null
  observacoes: string | null
  fotos: string[]
}

export type Despesa = {
  id: string
  data: string
  categoria: CategoriaDespesa
  descricao: string
  valor: number
  fazenda_id: string
  safra_id: string
  talhao_id: string | null
  insumo_id: string | null
  quantidade: number | null
  fornecedor: string | null
  observacoes: string | null
  /** false = conta a pagar. O gasto entra no custo da safra dos dois jeitos. */
  pago: boolean
  vencimento: string | null
  /** Combinada em sacas de milho (troca). O valor em reais continua valendo nas contas. */
  sacas: number | null
  fotos: string[]
}

export type Acompanhamento = {
  id: string
  plantio_id: string
  estagio: Estagio
  data: string
  ocorrencia: Ocorrencia | null
  /** As que vieram junto da principal, que continua em ocorrencia para as versões anteriores do app. */
  outras_ocorrencias: Ocorrencia[]
  observacoes: string | null
  fotos: string[]
}

export type Colheita = {
  id: string
  safra_id: string
  talhao_id: string
  data: string
  area_colhida_ha: number
  quantidade_kg: number
  peso_saca_kg: number
  preco_saca: number | null
  encerrada: boolean
  observacoes: string | null
  fotos: string[]
}

/** Milho vendido depois da colheita, ou antes dela por contrato. O vendido na própria colheita fica em Colheita.preco_saca. */
export type Venda = {
  id: string
  fazenda_id: string
  safra_id: string
  data: string
  situacao: "contrato" | "entregue"
  sacas: number
  preco_saca: number
  comprador: string | null
  observacoes: string | null
}

export type Plano = {
  id: string
  nome: string
  ordem: number
  max_fazendas: number | null
  max_talhoes: number | null
  preco_mensal: number | null
}

export type Assinatura = {
  vendas_ativas?: boolean
  android_liberado?: boolean
  id: string
  plano_id: string
  situacao: "teste" | "ativa" | "atrasada" | "cancelada"
  vence_em: string | null
}

export type Pagamento = {
  id: string
  plano_id: string
  valor: number
  vencimento: string
  pago_em: string | null
  situacao: "pendente" | "pago" | "cancelado"
}

export type Dados = {
  perfis: Perfil[]
  fazendas: Fazenda[]
  talhoes: Talhao[]
  safras: Safra[]
  insumos: Insumo[]
  plantios: Plantio[]
  diario: Diario[]
  despesas: Despesa[]
  acompanhamentos: Acompanhamento[]
  colheitas: Colheita[]
  vendas: Venda[]
  planos: Plano[]
  assinaturas: Assinatura[]
  pagamentos: Pagamento[]
}

export type Tabela = keyof Dados
