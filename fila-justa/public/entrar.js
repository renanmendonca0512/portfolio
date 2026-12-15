const formulario = document.querySelector('#entrar');
const erro = document.querySelector('#erro');
const botao = formulario.querySelector('button');
if (new URLSearchParams(location.search).get('senha') === 'trocada') {
  document.querySelector('#recado').textContent = 'Senha trocada. Entre com a nova.';
}

formulario.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  erro.textContent = '';
  botao.disabled = true;
  try {
    const res = await fetch('/api/entrar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(formulario))),
    });
    if (res.ok) return location.replace('/');
    erro.textContent = (await res.json()).erro;
  } catch {
    erro.textContent = 'Sem conexão com o servidor.';
  } finally {
    botao.disabled = false;
  }
});
