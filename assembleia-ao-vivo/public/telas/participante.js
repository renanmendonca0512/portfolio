import { criarCronometro } from '../cronometro.js';
import { el, plural, porcento } from '../elementos.js';
import { apuracao, resultado } from './resultado.js';

export function telaParticipante(enviar) {
  const titulo = el('h1');
  const situacao = el('p', { className: 'apoio' });
  const aviso = el('p', { className: 'erro', role: 'alert' });
  const painel = el('div');
  const relogio = criarCronometro();
  const campo = el('input', { id: 'lance', required: true, inputMode: 'decimal', autocomplete: 'off', maxLength: 6 });
  const dar = el('button', { className: 'principal' });
  const meu = el('p', { className: 'meu-lance', role: 'status' });
  const formulario = el('form', { className: 'linha', onsubmit: enviarLance },
    el('label', { htmlFor: 'lance' }, 'Seu lance, em % da carta'), campo, dar);
  let desenhada = null;

  function enviarLance(evento) {
    evento.preventDefault();
    const percentual = lerPercentual(campo.value);
    aviso.textContent = percentual === null ? 'Digite um número de 1 a 99, com até duas casas. Exemplo: 32,5' : '';
    if (percentual !== null) enviar({ tipo: 'lance', percentual });
  }

  function atualizar(estado, guardado) {
    const { fase, cota, meu_lance: lance } = estado;
    titulo.textContent = `Cota ${cota}`;
    situacao.textContent = descrever(estado);
    if (fase === 'lances' || fase === 'apurando') relogio.acertar(estado.resta_ms);
    else relogio.parar();
    dar.textContent = lance === null ? 'Dar lance' : 'Trocar lance';
    const texto = lance === null ? 'Você ainda não deu lance.' : `Seu lance: ${porcento(lance)}. Pode trocar até o fim.`;
    if (meu.textContent !== texto) meu.textContent = texto;

    if (fase === desenhada) return;
    desenhada = fase;
    aviso.textContent = '';
    painel.replaceChildren(...{
      espera: () => [el('p', { className: 'leitura nota' }, 'O campo do lance aparece aqui assim que a disputa abrir.')],
      lances: () => [relogio.no, formulario, meu],
      apurando: () => apuracao(estado, relogio),
      encerrada: () => [el('p', { className: 'veredito' }, veredito(estado)), resultado(estado, guardado)],
    }[fase]());
    if (fase === 'lances') campo.focus();
  }

  return {
    no: el('div', {}, titulo, situacao, aviso, painel),
    atualizar,
    erro: (texto) => { aviso.textContent = texto; },
    fechar: relogio.parar,
  };
}

function descrever({ nome, fase, presentes, total, lances_recebidos: lances }) {
  if (fase === 'espera') return `${nome}. Aguardando a abertura, com ${plural(presentes, 'cota conectada', 'cotas conectadas')}.`;
  if (fase === 'lances') return `${nome}. ${plural(lances, 'lance recebido', 'lances recebidos')}, em ${total} cotas.`;
  return `${nome}. ${fase === 'apurando' ? 'Esperando o número do sorteio' : 'Assembleia encerrada'}.`;
}

function veredito({ cota, sorteada, vencedora, meu_lance: lance }) {
  if (cota === sorteada) return 'Sua cota foi contemplada por sorteio.';
  if (cota === vencedora) return 'Sua cota foi contemplada por lance.';
  return lance === null ? 'Sua cota não foi contemplada desta vez.' : 'Seu lance não venceu desta vez.';
}

function lerPercentual(texto) {
  const limpo = texto.replace('%', '').trim();
  if (!/^\d{1,2}([.,]\d{1,2})?$/.test(limpo)) return null;
  const numero = Number(limpo.replace(',', '.'));
  return numero >= 1 ? numero : null;
}
