-- O hash é do conteúdo: o mesmo arquivo com outro nome não entra duas vezes.
create table if not exists arquivos (
  id         int generated always as identity primary key,
  hash       text not null unique,
  nome       text not null,
  situacao   text not null default 'dividindo' check (situacao in ('dividindo', 'processando', 'concluido', 'com_falha')),
  tamanho_do_lote int not null,
  linhas     int,
  criado_em  timestamptz not null default now(),
  fim_em     timestamptz
);

-- A fila de trabalho fica no próprio banco. Assim o lote e as linhas dele são gravados
-- na mesma transação, o que uma fila de fora não permitiria.
create table if not exists lotes (
  arquivo_id    int not null references arquivos on delete cascade,
  numero        int not null,
  situacao      text not null default 'pendente' check (situacao in ('pendente', 'reservado', 'feito', 'falhou')),
  conteudo      jsonb,
  tentativas    int not null default 0,
  reserva       uuid,
  livre_em      timestamptz not null default now(),
  erro          text,
  primary key (arquivo_id, numero),
  check ((situacao = 'reservado') = (reserva is not null))
);
create index if not exists lotes_a_fazer on lotes (livre_em) where situacao in ('pendente', 'reservado');

create table if not exists contratos (
  contrato       text primary key,
  cliente        text not null,
  segmento       text not null,
  credito        numeric(12, 2) not null check (credito > 0),
  data_venda     date not null,
  situacao       text not null,
  atualizado_em  date not null,
  -- De onde veio o valor que está valendo.
  arquivo_id     int not null references arquivos,
  linha          int not null
);

create table if not exists rejeitadas (
  arquivo_id  int not null references arquivos on delete cascade,
  linha       int not null,
  motivo      text not null,
  conteudo    jsonb not null,
  primary key (arquivo_id, linha)
);
