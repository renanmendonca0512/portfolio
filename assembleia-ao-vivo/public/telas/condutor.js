import { criarCronometro } from '../cronometro.js';
import { botao, el, plural } from '../elementos.js';
import { apuracao, resultado } from './resultado.js';

export function telaCondutor(enviar, codigos) {
  const titulo = el('h1');
  const situacao = el('p', { className: 'apoio' });
  const aviso = el('p', { className: 'erro', role: 'alert' });
  const painel = el('div');
  const relogio = criarCronometro();
  let desenhada = null;

  function atualizar(estado, guardado) {
    aviso.textContent = '';
    titulo.textContent = estado.nome;
    situacao.textContent = descrever(estado);
    if (estado.fase === 'lances' || estado.fase === 'apurando') relogio.acertar(estado.resta_ms);
    else relogio.parar();

    // Só redesenha quando a fase muda, para não apagar o que está sendo digitado.
    if (estado.fase !== desenhada) {
      desenhada = estado.fase;
      painel.replaceChildren(...{
        espera: () => [formularioDeAbertura(enviar), listaDeCodigos(codigos, aviso)],
        lances: () => [
          relogio.no,
          botao('Simular lances das cotas sem gente', () => enviar({ tipo: 'simular' })),
          el('p', { className: 'apoio nota' }, 'Os valores ficam escondidos até o fim, inclusive de você.')],
        apurando: () => apuracao(estado, relogio),
        encerrada: () => [resultado(estado, guardado)],
      }[estado.fase]());
    }
    marcarPresentes(painel, estado.cotas_presentes);
  }

  return {
    no: el('div', {}, titulo, situacao, aviso, painel),
    atualizar,
    erro: (texto) => { aviso.textContent = texto; },
    fechar: relogio.parar,
  };
}

function descrever({ fase, presentes, total, lances_recebidos: lances }) {
  if (fase === 'encerrada') return `Encerrada, com ${plural(lances, 'lance', 'lances')}.`;
  if (fase === 'apurando') return `Apurando, com ${plural(lances, 'lance', 'lances')}.`;
  const chegaram = `${plural(presentes, 'cota conectada', 'cotas conectadas')} de ${total}`;
  return fase === 'espera'
    ? `Aguardando a abertura. ${chegaram}.`
    : `Lances abertos. ${chegaram}, ${plural(lances, 'lance recebido', 'lances recebidos')}.`;
}

function formularioDeAbertura(enviar) {
  const tempo = el('input', { type: 'number', id: 'tempo', min: 10, max: 600, value: 60, required: true });
  const abrir = (evento) => {
    evento.preventDefault();
    enviar({ tipo: 'abrir', segundos: tempo.valueAsNumber });
  };
  return el('form', { className: 'linha', onsubmit: abrir },
    el('label', { htmlFor: 'tempo' }, 'Tempo, em segundos'), tempo,
    el('button', { className: 'principal' }, 'Abrir lances'));
}

function listaDeCodigos(codigos, aviso) {
  if (!codigos) return el('p', { className: 'apoio nota' }, 'Os códigos só aparecem na aba em que a assembleia foi criada.');
  const copiar = botao('Copiar todos', async () => {
    try {
      await navigator.clipboard.writeText(codigos.map((c) => `Cota ${c.numero}: ${c.codigo}`).join('\n'));
      copiar.textContent = 'Copiados';
    } catch {
      aviso.textContent = 'O navegador não deixou copiar. Selecione os códigos na lista.';
    }
  });
  return el('section', {},
    el('h2', {}, 'Códigos das cotas'),
    el('p', { className: 'apoio leitura' }, 'Entregue um para cada participante. No servidor fica só o hash, então não há como consultá-los depois. Para experimentar, abra outra aba e entre com um deles.'),
    copiar,
    el('ul', { className: 'codigos' }, ...codigos.map((c) => {
      const item = el('li', {}, el('span', {}, `Cota ${c.numero}`), el('code', {}, c.codigo));
      item.dataset.cota = c.numero;
      return item;
    })));
}

function marcarPresentes(painel, presentes) {
  const chegaram = new Set(presentes);
  for (const item of painel.querySelectorAll('[data-cota]')) {
    const chegou = chegaram.has(Number(item.dataset.cota));
    item.classList.toggle('presente', chegou);
    item.firstChild.textContent = `Cota ${item.dataset.cota}${chegou ? ' ✓' : ''}`;
  }
}
