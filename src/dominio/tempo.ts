import type { Tempo } from "./campo.ts"

// Previsão do tempo do Open-Meteo: endereços, leitura da resposta e nomes das condições.

export type Dia = { data: string; codigo: number; chance: number; minima: number; maxima: number; sensacao: number }
export type Previsao = {
  /** Quando chegou ao aparelho. */
  buscadaEm: string
  agora: Tempo & { sensacao: number; codigo: number; dia: boolean }
  dias: Dia[]
}
export type Lugar = { lat: number; lon: number }

const PREVISAO = "https://api.open-meteo.com/v1/forecast"
const BUSCA = "https://geocoding-api.open-meteo.com/v1/search"

/** Duas casas dão cerca de 1 km: basta para a previsão e não aponta a casa de ninguém. */
export const arredondar = ({ lat, lon }: Lugar): Lugar => ({ lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 })

export const enderecoDaPrevisao = ({ lat, lon }: Lugar) =>
  `${PREVISAO}?${new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,is_day",
    hourly: "precipitation_probability",
    forecast_hours: "4",
    daily: "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,precipitation_probability_max",
    forecast_days: "10",
    timezone: "auto",
  })}`

export const enderecoDaBusca = (municipio: string) => `${BUSCA}?${new URLSearchParams({ name: municipio, count: "100", language: "pt", countryCode: "BR", format: "json" })}`

const ESTADOS: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AM: "Amazonas", AP: "Amapá", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás",
  MA: "Maranhão", MG: "Minas Gerais", MS: "Mato Grosso do Sul", MT: "Mato Grosso", PA: "Pará", PB: "Paraíba", PE: "Pernambuco", PI: "Piauí",
  PR: "Paraná", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RO: "Rondônia", RR: "Roraima", RS: "Rio Grande do Sul", SC: "Santa Catarina",
  SE: "Sergipe", SP: "São Paulo", TO: "Tocantins",
}
export const semAcento = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()

const objeto = (v: unknown) => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {})
const finito = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v)

/** Acha o município no estado certo. Nome igual em outro estado não serve: a previsão seria de outro lugar. */
export function acharMunicipio(resposta: unknown, municipio: string, uf: string): Lugar | null {
  const lista = objeto(resposta).results
  if (!Array.isArray(lista)) return null
  const nome = semAcento(municipio)
  const estado = semAcento(ESTADOS[uf] ?? "")
  const doEstado = lista.map(objeto).filter((r) => r.country_code === "BR" && semAcento(String(r.admin1)) === estado && finito(r.latitude) && finito(r.longitude))
  const cidade = (r: Record<string, unknown>) => String(r.feature_code).startsWith("PPL")
  const achado = doEstado.find((r) => cidade(r) && semAcento(String(r.name)) === nome) ?? doEstado.find((r) => semAcento(String(r.admin2)) === nome)
  return achado ? arredondar({ lat: achado.latitude as number, lon: achado.longitude as number }) : null
}

/** null quando a resposta não tem o formato esperado. */
export function lerPrevisao(resposta: unknown, agora: string): Previsao | null {
  const { current, hourly, daily } = objeto(resposta)
  const c = objeto(current)
  const d = objeto(daily)
  const chances = objeto(hourly).precipitation_probability
  const medidas = [c.temperature_2m, c.apparent_temperature, c.relative_humidity_2m, c.wind_speed_10m, c.precipitation, c.weather_code]
  if (!medidas.every(finito) || !Array.isArray(d.time)) return null
  const [temperatura, sensacao, umidade, vento, chuva, codigo] = medidas as number[]
  const coluna = (nome: string, i: number) => (Array.isArray(d[nome]) ? d[nome][i] : null)
  const dias = d.time.flatMap((data: unknown, i): Dia | [] => {
    const [cod, maxima, minima, sente, chance] = ["weather_code", "temperature_2m_max", "temperature_2m_min", "apparent_temperature_max", "precipitation_probability_max"].map((n) => coluna(n, i))
    if (typeof data !== "string" || !finito(cod) || !finito(maxima) || !finito(minima)) return []
    return { data, codigo: cod, maxima, minima, sensacao: finito(sente) ? sente : maxima, chance: finito(chance) ? chance : 0 }
  })
  if (!dias.length) return null
  return {
    buscadaEm: agora,
    agora: { temperatura, sensacao, umidade, vento, chuva, codigo, dia: c.is_day !== 0, chanceDeChuva: Array.isArray(chances) ? Math.max(0, ...chances.filter(finito)) : 0 },
    dias,
  }
}

export type Ceu = "limpo" | "poucas" | "nublado" | "neblina" | "garoa" | "chuva" | "frio" | "raios"
/** Códigos da Organização Meteorológica Mundial. */
export function condicaoDoCeu(codigo: number, dia = true): { ceu: Ceu; nome: string } {
  if (codigo === 0) return { ceu: "limpo", nome: dia ? "Sol" : "Céu limpo" }
  if (codigo <= 2) return { ceu: "poucas", nome: dia ? "Sol entre nuvens" : "Poucas nuvens" }
  if (codigo === 3) return { ceu: "nublado", nome: "Nublado" }
  if (codigo <= 48) return { ceu: "neblina", nome: "Neblina" }
  if (codigo <= 57) return { ceu: "garoa", nome: "Garoa" }
  if (codigo <= 65 || (codigo >= 80 && codigo <= 82)) return { ceu: "chuva", nome: codigo === 65 || codigo === 82 ? "Chuva forte" : "Chuva" }
  if (codigo >= 95) return { ceu: "raios", nome: "Chuva com raios" }
  return { ceu: "frio", nome: "Chuva com gelo" }
}

/** Uma frase sobre o que muda no trabalho nos próximos dias. */
export function fraseDaSemana(dias: Dia[]) {
  const molhado = dias.findIndex((d) => d.chance >= 60)
  if (molhado === 0) {
    const seco = dias.findIndex((d) => d.chance < 40)
    return seco < 0 ? "Chuva provável em todos os dias da previsão." : `Chuva provável hoje. ${seco === 1 ? "Amanhã" : `Em ${seco} dias`}, a chance cai para ${Math.round(dias[seco].chance)}%.`
  }
  if (molhado < 0) return `Sem chuva provável nos próximos ${dias.length} dias.`
  return `Chuva provável ${molhado === 1 ? "amanhã" : `em ${molhado} dias`}, com ${Math.round(dias[molhado].chance)}% de chance.`
}
