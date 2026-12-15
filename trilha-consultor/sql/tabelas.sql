create table if not exists unidades (
  id    integer primary key,
  nome  text not null unique
) strict;

create table if not exists usuarios (
  id          integer primary key,
  nome        text not null,
  email       text not null unique check (email = lower(email)),
  senha_hash  text not null,
  -- 1: a senha foi sorteada pelo sistema, e a pessoa precisa criar a dela antes de usar o resto.
  senha_provisoria integer not null default 0 check (senha_provisoria in (0, 1)),
  -- Nulo em entrou_em: já estava aqui antes do primeiro dia de vendas.
  entrou_em   text,
  saiu_em     text,
  perfil      text not null check (perfil in ('consultor', 'gestor', 'admin')),
  unidade_id  integer references unidades,
  check ((perfil = 'admin') = (unidade_id is null))
) strict;

create table if not exists sessoes (
  token_hash  text primary key,
  usuario_id  integer not null references usuarios on delete cascade,
  expira_em   text not null
) strict;

-- Rascunho pode mudar à vontade. Depois de publicada, a trilha não muda mais:
-- senão as notas de quem já fez deixariam de ser comparáveis com as novas.
create table if not exists trilhas (
  id            integer primary key,
  titulo        text not null,
  descricao     text not null,
  publicada_em  text
) strict;

create table if not exists aulas (
  id         integer primary key,
  trilha_id  integer not null references trilhas on delete cascade,
  ordem      integer not null,
  titulo     text not null,
  texto      text not null,
  unique (trilha_id, ordem)
) strict;

create table if not exists questoes (
  id          integer primary key,
  trilha_id   integer not null references trilhas on delete cascade,
  ordem       integer not null,
  enunciado   text not null,
  explicacao  text not null,
  unique (trilha_id, ordem)
) strict;

create table if not exists alternativas (
  id          integer primary key,
  questao_id  integer not null references questoes on delete cascade,
  texto       text not null,
  correta     integer not null check (correta in (0, 1))
) strict;

create index if not exists alternativas_da_questao on alternativas (questao_id);
-- O banco garante: no máximo uma resposta certa por questão.
create unique index if not exists uma_correta on alternativas (questao_id) where correta = 1;

create table if not exists aulas_lidas (
  usuario_id  integer not null references usuarios on delete cascade,
  aula_id     integer not null references aulas on delete cascade,
  em          text not null,
  primary key (usuario_id, aula_id)
) strict, without rowid;

create table if not exists tentativas (
  id          integer primary key,
  usuario_id  integer not null references usuarios on delete cascade,
  trilha_id   integer not null references trilhas,
  acertos     integer not null,
  total       integer not null check (total > 0 and acertos between 0 and total),
  aprovado    integer not null check (aprovado in (0, 1)),
  em          text not null
) strict;

create index if not exists tentativas_da_trilha on tentativas (trilha_id, usuario_id);

create table if not exists respostas (
  tentativa_id    integer not null references tentativas on delete cascade,
  questao_id      integer not null references questoes,
  alternativa_id  integer not null references alternativas,
  primary key (tentativa_id, questao_id)
) strict, without rowid;

create table if not exists vendas (
  id          integer primary key,
  usuario_id  integer not null references usuarios,
  vendida_em  text not null
) strict;

create index if not exists vendas_por_pessoa on vendas (usuario_id, vendida_em);

-- Período que a tabela de vendas cobre. Uma linha só.
create table if not exists cobertura (
  unica  integer primary key check (unica = 1),
  desde  text not null,
  ate    text not null
) strict;
