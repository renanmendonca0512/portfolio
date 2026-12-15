-- Datas e horas em UTC, no formato ISO.
create table if not exists consultores (
  id          integer primary key,
  nome        text not null,
  email       text not null unique,
  senha_hash  text not null,
  -- 1: a senha foi sorteada pelo sistema, e a pessoa precisa criar a dela antes de usar o resto.
  senha_provisoria integer not null default 0 check (senha_provisoria in (0, 1)),
  perfil      text not null check (perfil in ('gestor', 'consultor')),
  ativo       integer not null default 1 check (ativo in (0, 1)),
  -- Quantos leads a pessoa consegue atender ao mesmo tempo.
  limite      integer not null default 10 check (limite between 1 and 200),
  segmentos   text not null default '[]' check (json_valid(segmentos)),
  -- Dias da semana (0 = domingo) e horário de trabalho, na hora de Brasília.
  dias        text not null default '[1,2,3,4,5]' check (json_valid(dias)),
  entra       text not null default '09:00' check (entra glob '[0-2][0-9]:[0-5][0-9]'),
  sai         text not null default '18:00' check (sai glob '[0-2][0-9]:[0-5][0-9]' and sai > entra)
) strict;

create table if not exists leads (
  id              integer primary key,
  -- O código vem de quem enviou. É ele que impede o mesmo lead de entrar duas vezes.
  codigo          text not null unique,
  conteudo_hash   text not null,
  nome            text not null,
  telefone        text not null,
  segmento        text not null,
  origem          text not null,
  recebido_em     text not null,
  situacao        text not null default 'aguardando' check (situacao in ('aguardando', 'oferecido', 'aceito', 'encerrado')),
  consultor_id    integer references consultores,
  responder_ate   text,
  encerrado_em    text,
  -- Quando o nome e o telefone foram apagados. O resto fica, para as contas não mudarem.
  apagado_em      text,
  check ((situacao = 'aguardando') = (consultor_id is null)),
  check ((situacao = 'oferecido') = (responder_ate is not null))
) strict;
create index if not exists leads_por_consultor on leads (consultor_id, situacao);
create index if not exists leads_por_situacao on leads (situacao, recebido_em);
create index if not exists leads_por_telefone on leads (telefone, consultor_id);

-- Cada vez que a fila decidiu algo, com a avaliação de todos os consultores naquele
-- instante. Nunca é alterada, só recebe a resposta.
create table if not exists decisoes (
  id             integer primary key,
  lead_id        integer not null references leads on delete cascade,
  em             text not null,
  consultor_id   integer references consultores,
  feita_por      integer references consultores,
  avaliacao      text not null check (json_valid(avaliacao)),
  resposta       text check (resposta in ('aceitou', 'passou', 'venceu', 'retirado')),
  respondida_em  text,
  check ((resposta is null) = (respondida_em is null))
) strict;
create index if not exists decisoes_por_lead on decisoes (lead_id);
create index if not exists decisoes_por_consultor on decisoes (consultor_id, em);

create table if not exists sessoes (
  token_hash    text primary key,
  consultor_id  integer not null references consultores on delete cascade,
  expira_em     text not null
) strict;
