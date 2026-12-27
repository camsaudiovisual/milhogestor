import type { Epoca, Estagio } from "./tipos.ts"

// Nomes mostrados na tela para cada valor guardado no banco.

export const EPOCAS = {
  verao: "Verão (1ª safra)",
  safrinha: "Safrinha (2ª safra)",
  inverno: "Inverno (3ª safra)",
}

const EPOCA_CURTA: Record<Epoca, string> = { verao: "Verão", safrinha: "Safrinha", inverno: "Inverno" }

export const nomeDaSafra = (s: { epoca: Epoca; ano_agricola: string }) => `${EPOCA_CURTA[s.epoca]} ${s.ano_agricola}`

export const SOLOS = {
  arenoso: "Arenoso",
  medio: "Textura média",
  argiloso: "Argiloso",
  muito_argiloso: "Muito argiloso",
  organico: "Orgânico",
  nao_sei: "Não sei",
}

export const TIPOS_DIARIO = {
  preparo_solo: "Preparo do solo",
  plantio: "Plantio",
  adubacao: "Adubação",
  defensivo: "Aplicação de defensivo",
  pragas_doencas: "Pragas e doenças",
  irrigacao: "Irrigação",
  chuva: "Chuva",
  tratos: "Tratos culturais",
  mao_de_obra: "Mão de obra",
  maquinas: "Máquinas e equipamentos",
}

export const SITUACOES_VENDA = { entregue: "Já entreguei", contrato: "Contrato, entrego depois" }

export const SITUACOES_DIARIO = { feita: "Já foi feita", planejada: "Ainda vou fazer" }

export const CATEGORIAS_INSUMO = {
  semente: "Sementes",
  fertilizante: "Fertilizantes",
  defensivo: "Defensivos",
  tratamento_semente: "Tratamento de sementes",
  combustivel: "Combustíveis",
  outro: "Outros",
}

export const UNIDADES = {
  kg: "kg (quilo)",
  g: "g (grama)",
  t: "t (tonelada)",
  L: "L (litro)",
  mL: "mL (mililitro)",
  saco: "saco",
  dose: "dose",
  un: "unidade",
}

export const CATEGORIAS_DESPESA = {
  analise_solo: "Análise de solo",
  preparo_solo: "Preparo do solo",
  sementes: "Sementes",
  adubacao: "Adubação",
  defensivos: "Defensivos",
  combustiveis: "Combustíveis",
  maquinas: "Máquinas",
  mao_de_obra: "Mão de obra",
  colheita: "Colheita mecanizada",
  terceirizados: "Serviços terceirizados",
  fretes: "Transporte e frete",
  outras: "Outras despesas",
}

export const ESTAGIOS = {
  emergencia: "Emergência",
  vegetativo: "Desenvolvimento vegetativo",
  florescimento: "Florescimento",
  espigas: "Formação de espigas",
  enchimento: "Enchimento de grãos",
  maturacao: "Maturação",
  colheita: "Colheita",
}

/** Siglas que o agrônomo usa para cada fase. */
export const SIGLAS_ESTAGIOS: Record<Estagio, string> = {
  emergencia: "VE",
  vegetativo: "V1 a V18",
  florescimento: "VT e R1",
  espigas: "R1 e R2",
  enchimento: "R3 a R5",
  maturacao: "R6",
  colheita: "Depois do R6",
}

export const ORDEM_ESTAGIOS = Object.keys(ESTAGIOS) as Estagio[]

export const OCORRENCIAS = {
  praga: "Praga",
  doenca: "Doença",
  daninhas: "Plantas daninhas",
  falta_chuva: "Falta de chuva",
  excesso_chuva: "Excesso de chuva",
  vento: "Vento forte ou acamamento",
  granizo: "Granizo",
  geada: "Geada",
  outra: "Outra",
}

export const UFS = [
  "AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA",
  "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO",
] // prettier-ignore
