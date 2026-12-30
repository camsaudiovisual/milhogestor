import type { ComponentProps } from "react"
import type { VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { buttonVariants } from "@/components/ui/button"
import { DEMO, Link, rotaDeConsulta } from "@/lib/rotas"

/** Link com aparência de botão. O leitor de tela anuncia como link, porque ele muda de tela. */
export const BotaoLink = ({ variant, size, className, ...props }: ComponentProps<typeof Link> & VariantProps<typeof buttonVariants>) => DEMO && props.para !== "/" && !rotaDeConsulta(props.para) ? null : (
  <Link className={cn(buttonVariants({ variant, size }), className)} {...props} />
)
