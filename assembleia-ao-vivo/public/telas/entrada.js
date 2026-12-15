import { el } from '../elementos.js';

export function telaEntrada({ erro, entrar }) {
  const codigo = el('input', { id: 'codigo', required: true, maxLength: 64, autocomplete: 'off', spellcheck: false });
  const nome = el('input', { id: 'nome', required: true, maxLength: 60, value: 'Grupo 1020' });
  const cotas = el('input', { id: 'cotas', type: 'number', required: true, min: 2, max: 200, value: 30 });
  const avisoEntrar = el('p', { className: 'erro', role: 'alert' }, erro);
  const avisoCriar = el('p', { className: 'erro', role: 'alert' });
  const criar = el('button', { className: 'principal' }, 'Criar assembleia');

  async function enviarCriacao(evento) {
    evento.preventDefault();
    avisoCriar.textContent = '';
    criar.disabled = true;
    try {
      const res = await fetch('/api/assembleias', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nome: nome.value, cotas: cotas.valueAsNumber }),
      });
      const corpo = await res.json();
      if (!res.ok) throw new Error(corpo.erro);
      entrar(corpo.chave, corpo.codigos);
    } catch (falha) {
      avisoCriar.textContent = falha instanceof TypeError ? 'Sem conexão com o servidor.' : falha.message;
      criar.disabled = false;
    }
  }

  return el('div', { className: 'entrada' },
    el('section', {},
      el('h1', {}, 'Participar'),
      el('p', { className: 'apoio' }, 'Use o código da sua cota, entregue por quem conduz a assembleia.'),
      el('form', { onsubmit: (e) => { e.preventDefault(); entrar(codigo.value.trim()); } },
        el('label', { htmlFor: 'codigo' }, 'Código da cota'), codigo, avisoEntrar,
        el('button', { className: 'principal' }, 'Entrar'))),
    el('section', {},
      el('h2', {}, 'Conduzir'),
      el('p', { className: 'apoio' }, 'Cria um grupo e um código para cada cota.'),
      el('form', { onsubmit: enviarCriacao },
        el('label', { htmlFor: 'nome' }, 'Nome do grupo'), nome,
        el('label', { htmlFor: 'cotas' }, 'Quantidade de cotas'), cotas, avisoCriar,
        criar)));
}
