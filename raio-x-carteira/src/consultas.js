// Roda no servidor e no navegador (versão online). Por isso recebe o texto das consultas
// em vez de ler os arquivos.

export const INDICADORES = ['resumo', 'curva', 'safras', 'consultores', 'atrasos'];
export const CONSULTAS = [...INDICADORES, 'cancelamentos'];
export const COLUNAS_CSV = [
  'contrato', 'consultor', 'unidade', 'segmento', 'credito', 'vendida_em', 'cancelada_em', 'mes_de_vida',
];
const LIMITE_DA_LISTA = 100;

export function criarConsultas(banco, sql) {
  const cancelamentos = ({ unidade, segmento, desde, consultor, safra }, limite = null) =>
    banco.consultar(sql.get('cancelamentos'), [unidade, segmento, desde, consultor, safra, limite]);

  return {
    indicador: (nome, { unidade, segmento, desde }) => banco.consultar(sql.get(nome), [unidade, segmento, desde]),
    cancelamentos,

    async listaDeCancelamentos(filtros) {
      const linhas = await cancelamentos(filtros, LIMITE_DA_LISTA);
      return { total: linhas[0]?.total ?? 0, linhas: linhas.map(({ total, ...linha }) => linha) };
    },

    async opcoesDeFiltro({ unidade_id: unidade }) {
      const [posicao] = await banco.consultar("select to_char(data_base, 'YYYY-MM-DD') as data_base, ficticia from posicao");
      const unidades = await banco.consultar(
        'select id, nome from unidades where $1::int is null or id = $1 order by nome',
        [unidade],
      );
      const safras = await banco.consultar(
        "select distinct to_char(safra, 'YYYY-MM') as safra from cotas_filtradas($1::int, null, null) order by 1",
        [unidade],
      );
      return {
        data_base: posicao?.data_base ?? null,
        ficticia: posicao?.ficticia ?? false,
        unidades,
        safras: safras.map((s) => s.safra),
      };
    },
  };
}
