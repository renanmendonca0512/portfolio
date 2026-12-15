create or replace view vw_cotas as
select c.id, c.contrato, c.segmento, c.credito, c.vendida_em, c.cancelada_em,
       date_trunc('month', c.vendida_em)::date as safra,
       co.id   as consultor_id,
       co.nome as consultor,
       u.id    as unidade_id,
       u.nome  as unidade,
       p.data_base
  from cotas c
  join consultores co on co.id = c.consultor_id
  join unidades u     on u.id  = co.unidade_id
 cross join posicao p;

-- Os filtros da tela ficam num lugar só. Filtro nulo significa "todos".
create or replace function cotas_filtradas(p_unidade int, p_segmento text, p_desde date)
returns setof vw_cotas
language sql stable as $$
  select *
    from vw_cotas
   where (p_unidade  is null or unidade_id = p_unidade)
     and (p_segmento is null or segmento   = p_segmento)
     and (p_desde    is null or safra     >= p_desde)
$$;

-- A cota passou do mês N ainda ativa?
--   true / false : ela já teve tempo de completar N meses
--   null         : ainda não teve, então não entra na conta
-- Sem o null, uma venda da semana passada contaria como "permaneceu 6 meses".
create or replace function permaneceu(p_venda date, p_cancelamento date, p_base date, p_meses int)
returns boolean
language sql immutable as $$
  select case
           when p_venda + make_interval(months => p_meses) > p_base then null
           else p_cancelamento is null
             or p_cancelamento >= p_venda + make_interval(months => p_meses)
         end
$$;

-- Em qual mês de vida a cota cancelou (1 = primeiro mês).
-- Não usa age(): para ela, de 31/01 a 28/02 ainda não passou um mês, enquanto
-- `permaneceu` considera que sim. A lista e os gráficos discordariam.
create or replace function mes_de_vida(p_venda date, p_cancelamento date)
returns int
language sql immutable as $$
  select d.meses + (p_cancelamento >= p_venda + make_interval(months => d.meses))::int
    from (select ((extract(year  from p_cancelamento) - extract(year  from p_venda)) * 12
                 + extract(month from p_cancelamento) - extract(month from p_venda))::int as meses) d
$$;
