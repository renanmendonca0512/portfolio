// O que se confere de uma conexão antes de aceitá-la.
const ERROS_POR_MINUTO = 20;

export function mesmaOrigem({ headers }) {
  return URL.canParse(headers.origin ?? '') && new URL(headers.origin).host === headers.host;
}

// Cada proxy acrescenta um endereço no fim da lista. O que vem antes pode ser inventado.
export function enderecoDe(req, proxies) {
  const lista = (req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim());
  return (proxies > 0 && lista.at(-proxies)) || req.socket.remoteAddress;
}

// Conta códigos errados por endereço. A cada minuto, começa de novo.
export function contarErros(agora = Date.now) {
  let minuto = 0;
  let porIp = new Map();
  const doMinuto = () => {
    const atual = Math.floor(agora() / 60_000);
    if (atual !== minuto) [minuto, porIp] = [atual, new Map()];
    return porIp;
  };
  return {
    anotar: (ip) => doMinuto().set(ip, (porIp.get(ip) ?? 0) + 1),
    bloqueado: (ip) => (doMinuto().get(ip) ?? 0) >= ERROS_POR_MINUTO,
  };
}
