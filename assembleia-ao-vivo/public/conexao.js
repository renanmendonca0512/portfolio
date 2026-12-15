// Mantém a conversa com o servidor e reconecta sozinha. A credencial vai na primeira
// mensagem, e não no endereço, para não ficar em histórico nem em registro de acesso.
const CREDENCIAL_RECUSADA = 4001;

export function conectar(credencial, { aoReceber, aoMudar, aoRecusar }) {
  let soquete;
  let tentativas = 0;
  let encerrada = false;
  let retorno;

  function abrir() {
    soquete = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/tempo-real`);
    soquete.onopen = () => soquete.send(JSON.stringify({ tipo: 'entrar', credencial }));
    soquete.onmessage = ({ data }) => {
      if (encerrada) return;
      tentativas = 0;
      aoMudar(true);
      aoReceber(JSON.parse(data));
    };
    soquete.onclose = ({ code }) => {
      if (encerrada) return;
      if (code === CREDENCIAL_RECUSADA) return aoRecusar();
      aoMudar(false);
      // Espera crescente e com sorteio, para não voltarem todos no mesmo segundo.
      retorno = setTimeout(abrir, Math.min(1_000 * 2 ** tentativas++, 15_000) * (0.5 + Math.random() / 2));
    };
  }
  abrir();

  return {
    enviar(mensagem) {
      if (soquete.readyState !== WebSocket.OPEN) return false;
      soquete.send(JSON.stringify(mensagem));
      return true;
    },
    encerrar() {
      encerrada = true;
      clearTimeout(retorno);
      soquete.close();
    },
  };
}
