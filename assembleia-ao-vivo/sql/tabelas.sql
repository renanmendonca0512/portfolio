-- A primeira versão sorteava com uma semente do servidor. Como aquele sorteio não pode ser
-- conferido do jeito novo, as assembleias dela são apagadas (já sairiam em 7 dias).
do $$ begin
  if exists (select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'assembleias' and column_name = 'semente') then
    drop table lances, cotas, assembleias;
  end if;
end $$;

create table if not exists assembleias (
  id             int generated always as identity primary key,
  nome           text not null,
  chave_hash     text not null unique,
  fase           text not null default 'espera' check (fase in ('espera', 'lances', 'apurando', 'encerrada')),
  encerra_em     timestamptz,
  -- Qual rodada do número público vai decidir o sorteio. É marcada na abertura, e o número só
  -- nasce alguns segundos depois que os lances fecham.
  rodada         int,
  numero_publico text,
  sorteada       int,
  vencedora      int,
  criada_em      timestamptz not null default now(),
  check ((fase = 'espera') = (encerra_em is null)),
  check ((fase = 'espera') = (rodada is null)),
  check ((fase = 'encerrada') = (numero_publico is not null)),
  check (fase <> 'encerrada' or sorteada is not null)
);

create table if not exists cotas (
  assembleia_id  int not null references assembleias on delete cascade,
  numero         int not null check (numero > 0),
  codigo_hash    text not null unique,
  primary key (assembleia_id, numero)
);

-- A chave primária garante um lance por cota. Mandar outro troca o anterior.
create table if not exists lances (
  assembleia_id  int not null,
  numero         int not null,
  percentual     numeric(4, 2) not null check (percentual between 1 and 99),
  simulado       boolean not null default false,
  em             timestamptz not null default clock_timestamp(),
  primary key (assembleia_id, numero),
  foreign key (assembleia_id, numero) references cotas on delete cascade
);
