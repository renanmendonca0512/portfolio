import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { ErroDeRegra } from './erro.js';

const TOLERANCIA = 5 * 60;
export const SEGMENTOS = ['imovel', 'auto', 'servicos'];

// A assinatura cobre o horário e o corpo. Trocar qualquer letra de um dos dois a invalida.
export const assinar = (segredo, horario, corpo) =>
  createHmac('sha256', segredo).update(`${horario}.`).update(corpo).digest('hex');

// Cabeçalho: "X-Assinatura: t=1760000000,v1=abc123..."
export function conferirAssinatura(segredo, cabecalho, corpo, agora) {
  const partes = /^t=(\d{1,12}),v1=([0-9a-f]{64})$/.exec(cabecalho ?? '');
  if (!partes) return false;
  const [, horario, recebida] = partes;
  // Comparação em tempo constante: parar na primeira letra errada ensinaria a assinatura aos poucos.
  const confere = timingSafeEqual(Buffer.from(recebida, 'hex'), Buffer.from(assinar(segredo, horario, corpo), 'hex'));
  // Pedido antigo capturado por alguém deixa de valer. O que for repetido dentro do prazo
  // é barrado pelo código do lead, que também está assinado.
  return confere && Math.abs(agora.getTime() / 1_000 - Number(horario)) <= TOLERANCIA;
}

export function lerLead(corpo) {
  let dados;
  try {
    dados = JSON.parse(corpo.toString('utf8'));
  } catch {
    throw new ErroDeRegra('O corpo não é um JSON válido.');
  }
  if (dados === null || typeof dados !== 'object' || Array.isArray(dados)) throw new ErroDeRegra('Formato de lead inválido.');
  const texto = (campo, maximo) => {
    const valor = dados[campo];
    if (typeof valor !== 'string' || !valor.trim() || valor.length > maximo) throw new ErroDeRegra(`O campo "${campo}" é obrigatório, com até ${maximo} letras.`);
    return valor.trim();
  };
  const segmento = texto('segmento', 20);
  if (!SEGMENTOS.includes(segmento)) throw new ErroDeRegra(`O segmento deve ser ${SEGMENTOS.join(', ')}.`);
  return {
    codigo: texto('codigo', 100),
    nome: texto('nome', 100),
    telefone: lerTelefone(texto('telefone', 30)),
    segmento,
    origem: texto('origem', 40),
    conteudoHash: createHash('sha256').update(corpo).digest('hex'),
  };
}

function lerTelefone(texto) {
  const numeros = texto.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  if (!/^[1-9][1-9](9\d{8}|[2-5]\d{7})$/.test(numeros)) throw new ErroDeRegra('O telefone precisa ter DDD e número válidos.');
  return numeros;
}
