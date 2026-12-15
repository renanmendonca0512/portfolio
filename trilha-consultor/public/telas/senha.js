import { api } from '../api.js';
import { botao, campo, el } from '../elementos.js';

// Usada em dois lugares: numa janela, por escolha, e na página inteira, quando a senha é provisória.
export function formularioDeSenha({ cancelar } = {}) {
  const erro = el('p', { className: 'erro', role: 'alert' });
  const senha = (name, autocomplete, minLength) =>
    el('input', { type: 'password', name, autocomplete, required: true, minLength, maxLength: 200 });
  const enviar = el('button', { className: 'principal' }, 'Trocar a senha');
  const formulario = el('form', { className: 'formulario', method: 'post' },
    campo('Senha atual', senha('atual', 'current-password', 1)),
    campo('Senha nova, com 12 letras ou mais', senha('nova', 'new-password', 12)),
    campo('Repita a senha nova', senha('repetida', 'new-password', 12)),
    erro,
    el('div', { className: 'acoes' }, enviar, cancelar && botao('Cancelar', cancelar)));

  formulario.onsubmit = async (evento) => {
    evento.preventDefault();
    const { atual, nova, repetida } = Object.fromEntries(new FormData(formulario));
    erro.textContent = nova === repetida ? '' : 'As duas senhas novas estão diferentes.';
    if (erro.textContent) return;
    enviar.disabled = true;
    try {
      await api('senha', { metodo: 'POST', corpo: { atual, nova } });
      location.replace('/entrar.html?senha=trocada');
    } catch (falha) {
      erro.textContent = falha.message;
      enviar.disabled = false;
    }
  };
  return formulario;
}
