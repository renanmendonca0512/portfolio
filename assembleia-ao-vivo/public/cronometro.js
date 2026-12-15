import { el } from './elementos.js';

// O servidor manda quanto falta, e não a hora de terminar: assim o relógio errado do
// computador de alguém não muda a contagem.
export function criarCronometro() {
  const no = el('p', { className: 'cronometro' });
  no.setAttribute('role', 'timer');
  let fim = 0;
  let repeticao;

  function mostrar() {
    const segundos = Math.max(0, Math.ceil((fim - performance.now()) / 1_000));
    no.textContent = `${Math.floor(segundos / 60)}:${String(segundos % 60).padStart(2, '0')}`;
    no.classList.toggle('acabando', segundos <= 10);
  }
  return {
    no,
    acertar(resta) {
      fim = performance.now() + resta;
      mostrar();
      repeticao ??= setInterval(mostrar, 200);
    },
    parar() {
      clearInterval(repeticao);
      repeticao = undefined;
    },
  };
}
