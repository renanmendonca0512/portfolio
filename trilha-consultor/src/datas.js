// Aceita 25/03/2026 e 2026-03-25. Devolve AAAA-MM-DD, ou nulo se a data não existir.
export function lerData(texto) {
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto.trim());
  const [, ano, mes, dia] = br ? [null, br[3], br[2], br[1]] : /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto.trim()) ?? [];
  if (!ano || Number(mes) < 1 || Number(mes) > 12) return null;
  const ultimoDia = new Date(Date.UTC(Number(ano), Number(mes), 0)).getUTCDate();
  if (Number(dia) < 1 || Number(dia) > ultimoDia) return null;
  return [ano, mes.padStart(2, '0'), dia.padStart(2, '0')].join('-');
}

// O "hoje" de quem usa o sistema é o de Brasília, esteja o servidor onde estiver.
export const hoje = (agora = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(agora);

export const somarDias = (iso, dias) => new Date(Date.parse(iso) + dias * 86_400_000).toISOString().slice(0, 10);
