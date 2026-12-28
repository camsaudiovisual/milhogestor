// O Básico com os limites combinados para depois dos testes, e duas contas que já nascem com outro plano.
import { abrirNuvem, iniciarServidor } from "../../scripts/nuvem-local.mjs"

const nuvem = await abrirNuvem()
for (const sql of [
  "update planos set max_fazendas = 1, max_talhoes = 5 where id = 'basico'",
  "create trigger plano_produtor after insert on contas when new.email in ('duas@exemplo.com', 'rascunhos@exemplo.com') begin update contas set plano_id = 'produtor' where id = new.id; end",
  "create trigger plano_vencido after insert on contas when new.email = 'vencido@exemplo.com' begin update contas set plano_id = 'profissional', vence_em = '2024-11-05' where id = new.id; end",
]) await nuvem.DB.prepare(sql).run()
iniciarServidor(nuvem)
