// Duas contas de teste recebem planos via SQL, sem dar permissão de escrita ao app.
if (process.env.MEMORIA !== "1") throw new Error("Os dados de teste só podem ser criados em memória.")
const { db, iniciarServidor } = await import("../../scripts/servidor-local.mjs")
await db.exec(`
  create function local.planos_de_teste() returns trigger language plpgsql as $$
  begin
    if new.email = 'duas@exemplo.com' then
      update public.assinaturas set plano_id = 'produtor' where id = new.id;
    elsif new.email = 'vencido@exemplo.com' then
      update public.assinaturas set plano_id = 'profissional', vence_em = '2024-11-05' where id = new.id;
      insert into public.pagamentos (user_id, plano_id, valor, vencimento, situacao) values
        (new.id, 'profissional', 45.90, '2024-10-05', 'pago'),
        (new.id, 'profissional', 45.90, '2024-11-05', 'pendente');
    end if;
    return new;
  end;
  $$;
  create trigger depois_de_criar_usuario after insert on auth.users
    for each row execute function local.planos_de_teste();
`)
iniciarServidor()
