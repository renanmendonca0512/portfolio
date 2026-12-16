export const COLUNAS = ['contrato', 'cliente', 'segmento', 'credito', 'data_venda', 'situacao', 'atualizado_em'];

const SEGMENTOS = ['imovel', 'auto', 'servicos'];
const SITUACOES = ['ativa', 'contemplada', 'cancelada', 'quitada'];

const semAcento = (texto) => texto.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

// Diz em que posição está cada coluna. A ordem é livre, e colunas a mais são ignoradas.
export function lerCabecalho(campos) {
  const nomes = campos.map((c) => semAcento(c).replace(/\s+/g, '_'));
  const faltam = COLUNAS.filter((c) => !nomes.includes(c));
  if (faltam.length) throw new Error(`Faltam colunas no arquivo: ${faltam.join(', ')}.`);
  const repetidas = COLUNAS.filter((c) => nomes.indexOf(c) !== nomes.lastIndexOf(c));
  if (repetidas.length) throw new Error(`Colunas repetidas no arquivo: ${repetidas.join(', ')}.`);
  return { largura: campos.length, posicoes: COLUNAS.map((c) => nomes.indexOf(c)) };
}

// Devolve todos os motivos de uma vez, para a pessoa corrigir a linha uma vez só.
export function validar({ linha, campos, torto }, hoje = hojeEmBrasilia()) {
  if (torto) return { motivo: torto };
  const bruto = Object.fromEntries(COLUNAS.map((c, i) => [c, campos[i].trim()]));
  const contrato = bruto.contrato;
  const segmento = semAcento(bruto.segmento);
  const situacao = semAcento(bruto.situacao);
  const credito = lerDinheiro(bruto.credito);
  const venda = lerData(bruto.data_venda);
  const atualizado = lerData(bruto.atualizado_em);

  const motivos = [
    !/^\d{6,12}$/.test(contrato) && 'contrato deve ter de 6 a 12 números',
    !bruto.cliente && 'cliente em branco',
    bruto.cliente.length > 120 && 'cliente com mais de 120 letras',
    !SEGMENTOS.includes(segmento) && 'segmento desconhecido',
    !SITUACOES.includes(situacao) && 'situação desconhecida',
    credito === null && 'crédito fora do formato 150.000,00',
    !venda && 'data da venda inválida',
    !atualizado && 'data de atualização inválida',
    // Um ano digitado errado (2062) venceria toda atualização futura do mesmo contrato.
    venda > hoje && 'data da venda no futuro',
    atualizado > hoje && 'data de atualização no futuro',
    venda && atualizado && atualizado < venda && 'atualização anterior à venda',
  ].filter(Boolean);
  if (motivos.length) return { motivo: motivos.join('; ') };
  return { registro: { linha, contrato, cliente: bruto.cliente, segmento, credito, data_venda: venda, situacao, atualizado_em: atualizado } };
}

// Fica como texto até o banco: passar por número de ponto flutuante arriscaria centavos.
// "150000.00" é recusado, porque 1.500 tanto pode ser mil e quinhentos como um e meio.
export function lerDinheiro(texto) {
  const partes = /^(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(texto);
  if (!partes) return null;
  const inteiros = partes[1].replaceAll('.', '').replace(/^0+(?=\d)/, '');
  const centavos = (partes[2] ?? '').padEnd(2, '0');
  if (inteiros.length > 8 || Number(inteiros + centavos) === 0) return null;
  return `${inteiros}.${centavos}`;
}

const hojeEmBrasilia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

export function lerData(texto) {
  const brasileira = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto);
  const iso = brasileira ? `${brasileira[3]}-${brasileira[2]}-${brasileira[1]}` : texto;
  if (!/^(19|20)\d{2}-\d{2}-\d{2}$/.test(iso)) return null;
  // 31/02 viraria 03/03 em silêncio. Voltar ao texto denuncia a data que não existe.
  const data = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(iso) ? iso : null;
}
