-- Vincula o aceite apenas à identidade recém-criada, nunca ao endereço de e-mail.
CREATE TABLE aceites_pendentes (
  identidade TEXT PRIMARY KEY,
  versao TEXT NOT NULL,
  aceito_em TEXT NOT NULL,
  expira_em INTEGER NOT NULL
) STRICT;
CREATE INDEX aceites_expiracao ON aceites_pendentes(expira_em);
