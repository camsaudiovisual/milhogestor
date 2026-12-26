import type { IconSvgElement } from "@hugeicons/react"
import { Bug01Icon, CloudAngledRainIcon, DropletIcon, LaborIcon, Plant03Icon, ShovelIcon, TractorIcon } from "@hugeicons/core-free-icons"
import { PulverizadorIcon, SacoDeAduboIcon, SementesIcon } from "@/components/icones"
import type { TipoDiario } from "@/dominio/tipos"

export const ICONES_DIARIO: Record<TipoDiario, IconSvgElement> = {
  chuva: CloudAngledRainIcon,
  defensivo: PulverizadorIcon,
  adubacao: SacoDeAduboIcon,
  pragas_doencas: Bug01Icon,
  irrigacao: DropletIcon,
  plantio: SementesIcon,
  preparo_solo: ShovelIcon,
  tratos: Plant03Icon,
  mao_de_obra: LaborIcon,
  maquinas: TractorIcon,
}
