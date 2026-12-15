import { readFileSync } from 'node:fs';

const ler = (nome) => readFileSync(new URL(`../sql/consultas/${nome}.sql`, import.meta.url), 'utf8');

export const INDICADORES = ['resumo', 'curva', 'safras', 'consultores', 'atrasos'];

// O mesmo texto que roda no banco é o que aparece no botão "Ver SQL".
export const SQL = new Map([...INDICADORES, 'cancelamentos'].map((nome) => [nome, ler(nome)]));

export function indicador(banco, nome, { unidade, segmento, desde }) {
  return banco.consultar(SQL.get(nome), [unidade, segmento, desde]);
}

export function cancelamentos(banco, { unidade, segmento, desde, consultor, safra }, limite = null) {
  return banco.consultar(SQL.get('cancelamentos'), [unidade, segmento, desde, consultor, safra, limite]);
}

export async function opcoesDeFiltro(banco, usuario) {
  const [posicao] = await banco.consultar("select to_char(data_base, 'YYYY-MM-DD') as data_base from posicao");
  const unidades = await banco.consultar(
    'select id, nome from unidades where $1::int is null or id = $1 order by nome',
    [usuario.unidade_id],
  );
  const safras = await banco.consultar(
    "select distinct to_char(safra, 'YYYY-MM') as safra from cotas_filtradas($1::int, null, null) order by 1",
    [usuario.unidade_id],
  );
  return { data_base: posicao?.data_base ?? null, unidades, safras: safras.map((s) => s.safra) };
}
