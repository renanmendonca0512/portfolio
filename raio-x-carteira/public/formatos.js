const numero = new Intl.NumberFormat('pt-BR');
const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const compacto = new Intl.NumberFormat('pt-BR', {
  style: 'currency', currency: 'BRL', notation: 'compact', maximumFractionDigits: 1,
});
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export const inteiro = (v) => numero.format(v);
export const dinheiro = (v) => reais.format(v);
export const dinheiroCurto = (v) => compacto.format(v);
export const data = (iso) => iso.split('-').reverse().join('/');
export const mesAno = (iso) => `${MESES[Number(iso.slice(5, 7)) - 1]}/${iso.slice(2, 4)}`;
export const SEGMENTOS = { imovel: 'Imóvel', auto: 'Auto', servicos: 'Serviços' };

export function porcento(v, casas = 1) {
  if (v === null) return '–';
  return `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
}
