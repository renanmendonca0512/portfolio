create table if not exists unidades (
  id     int generated always as identity primary key,
  nome   text not null unique
);

create table if not exists consultores (
  id          int generated always as identity primary key,
  unidade_id  int  not null references unidades,
  nome        text not null
);

create table if not exists cotas (
  id            int generated always as identity primary key,
  consultor_id  int  not null references consultores,
  contrato      text not null unique,
  segmento      text not null check (segmento in ('imovel', 'auto', 'servicos')),
  credito       numeric(12, 2) not null check (credito > 0),
  vendida_em    date not null,
  cancelada_em  date,
  check (cancelada_em >= vendida_em)
);

create index if not exists cotas_por_consultor on cotas (consultor_id, vendida_em);

create table if not exists parcelas (
  cota_id    int  not null references cotas on delete cascade,
  numero     int  not null check (numero > 0),
  vence_em   date not null,
  pago_em    date,
  primary key (cota_id, numero)
);

-- Uma linha só: até que dia os dados da carteira são válidos.
-- Todo cálculo usa esta data, e não a de hoje. Assim o relatório de novembro
-- continua dando o mesmo número quando aberto em janeiro.
create table if not exists posicao (
  unica      boolean primary key default true check (unica),
  data_base  date not null,
  -- Dados de demonstração são identificados na tela.
  ficticia   boolean not null default false
);
alter table posicao add column if not exists ficticia boolean not null default false;

create table if not exists usuarios (
  id          int generated always as identity primary key,
  nome        text not null,
  email       text not null unique check (email = lower(email)),
  senha_hash  text not null,
  perfil      text not null check (perfil in ('diretoria', 'gestor')),
  unidade_id  int references unidades,
  -- Gestor sempre tem unidade; diretoria nunca tem.
  check ((perfil = 'gestor') = (unidade_id is not null))
);

create table if not exists sessoes (
  token_hash  text primary key,
  usuario_id  int not null references usuarios on delete cascade,
  expira_em   timestamptz not null
);
