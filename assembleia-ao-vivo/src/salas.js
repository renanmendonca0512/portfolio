import { WebSocket, WebSocketServer } from 'ws';
import {
  ErroDeRegra, abrirLances, darLance, emAndamento, encerrar, fecharLances, identificar, lerSituacao, simularLances, visaoDe,
} from './assembleia.js';
import { contarErros, enderecoDe, mesmaOrigem } from './entrada.js';
import { buscarNumero } from './fonte.js';

const PRAZO_PARA_ENTRAR = 15_000;
const PULSO = 30_000;
const JUNTAR = 100;
const TENTAR_DE_NOVO = 3_000;
const JANELA = 10_000;
const MENSAGENS_POR_JANELA = 20;

// De 4000 a 4999, os códigos de encerramento são livres para a aplicação.
const CREDENCIAL_RECUSADA = 4001;
const EXCESSO = 4002;
const DEMOROU = 4003;

export async function abrirSalas(servidor, banco, { proxies = 0, maximoDeConexoes = 2_000, prazoParaEntrar = PRAZO_PARA_ENTRAR, buscar = buscarNumero } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1_024 });
  const erros = contarErros();
  // As três têm como chave o id da assembleia.
  const salas = new Map();
  const relogios = new Map();
  const pendentes = new Map();
  let fechando = false;

  servidor.on('upgrade', (req, socket, cabeca) => {
    socket.on('error', () => socket.destroy());
    const recusar = (situacao) => socket.end(`HTTP/1.1 ${situacao}\r\nConnection: close\r\n\r\n`);
    if (req.url !== '/tempo-real') return recusar('404 Not Found');
    // O navegador deixa qualquer site abrir um WebSocket para cá. Quem barra é o servidor.
    if (!mesmaOrigem(req)) return recusar('403 Forbidden');
    const ip = enderecoDe(req, proxies);
    if (wss.clients.size >= maximoDeConexoes || erros.bloqueado(ip)) return recusar('429 Too Many Requests');
    wss.handleUpgrade(req, socket, cabeca, (conexao) => receber(conexao, ip));
  });

  function receber(conexao, ip) {
    let quem = null;
    let fila = Promise.resolve();
    let recentes = [];
    conexao.viva = true;
    // Código próprio: num computador lento a página pode se atrasar, e isso não é código errado.
    const prazo = setTimeout(() => conexao.close(DEMOROU, 'Sem credencial'), prazoParaEntrar);

    conexao.on('pong', () => { conexao.viva = true; });
    conexao.on('error', () => {}); // o "close" vem em seguida
    conexao.on('close', () => {
      clearTimeout(prazo);
      if (quem) sair(quem.assembleia, conexao);
    });
    conexao.on('message', (dados, binario) => {
      const agora = Date.now();
      recentes = [...recentes.filter((t) => agora - t < JANELA), agora];
      if (binario || recentes.length > MENSAGENS_POR_JANELA) return conexao.close(EXCESSO, 'Mensagens demais');
      // Uma de cada vez e na ordem: o segundo lance nunca passa na frente do primeiro.
      fila = fila.then(() => tratar(String(dados))).catch((erro) => {
        const esperado = erro instanceof ErroDeRegra;
        if (!esperado) console.error(erro);
        enviar(conexao, { tipo: 'erro', mensagem: esperado ? erro.message : 'Algo deu errado. Tente de novo.' });
      });
    });

    async function tratar(texto) {
      if (conexao.readyState !== WebSocket.OPEN) return;
      const mensagem = lerMensagem(texto);
      if (!quem) {
        const achado = mensagem.tipo === 'entrar' ? await identificar(banco, mensagem.credencial) : null;
        if (!achado) {
          erros.anotar(ip);
          conexao.close(CREDENCIAL_RECUSADA, 'Credencial recusada');
          return;
        }
        // Pode ter desconectado enquanto o banco respondia.
        if (conexao.readyState !== WebSocket.OPEN) return;
        clearTimeout(prazo);
        quem = achado;
        conexao.cota = quem.cota;
        entrar(quem.assembleia, conexao);
        return;
      }
      const { assembleia, cota } = quem;
      const condutor = cota === null;
      if (mensagem.tipo === 'lance' && !condutor) await darLance(banco, assembleia, cota, mensagem.percentual);
      else if (mensagem.tipo === 'abrir' && condutor) await abrirLances(banco, assembleia, mensagem.segundos);
      else if (mensagem.tipo === 'simular' && condutor) await simularLances(banco, assembleia, presentes(assembleia));
      else throw new ErroDeRegra('Pedido não permitido.');
    }
  }

  function entrar(id, conexao) {
    if (!salas.has(id)) salas.set(id, new Set());
    salas.get(id).add(conexao);
    atualizar(id);
  }

  function sair(id, conexao) {
    const sala = salas.get(id);
    sala.delete(conexao);
    if (!sala.size) salas.delete(id);
    else atualizar(id);
  }

  // A mesma pessoa pode ter duas abas abertas; conta como uma cota.
  const presentes = (id) => [...new Set([...(salas.get(id) ?? [])].map((c) => c.cota))].filter((c) => c !== null);

  // Muitos lances no mesmo instante viram um aviso só.
  function atualizar(id, espera = JUNTAR) {
    if (fechando || pendentes.has(id)) return;
    pendentes.set(id, setTimeout(() => {
      pendentes.delete(id);
      transmitir(id).catch((erro) => {
        if (fechando) return;
        console.error('Falha ao atualizar a sala:', erro.message);
        atualizar(id, 1_000);
      });
    }, espera));
  }

  async function transmitir(id) {
    const situacao = await lerSituacao(banco, id);
    if (!situacao || fechando) return;
    marcarProximaFase(id, situacao);
    const cotas = presentes(id);
    for (const conexao of salas.get(id) ?? []) {
      enviar(conexao, {
        tipo: 'estado',
        ...visaoDe(situacao, conexao.cota),
        presentes: cotas.length,
        // Quais cotas chegaram é assunto só de quem conduz.
        cotas_presentes: conexao.cota === null ? cotas : null,
      });
    }
  }

  // Quem decide a hora é o banco. O temporizador só lembra o servidor de perguntar.
  function marcarProximaFase(id, { fase, rodada, resta_ms: resta }) {
    clearTimeout(relogios.get(id));
    relogios.delete(id);
    if (fase !== 'lances' && fase !== 'apurando') return;
    relogios.set(id, setTimeout(async () => {
      try {
        // Devolve falso se outro servidor já mudou a fase ou se ainda falta um instante.
        const mudou = fase === 'lances' ? await fecharLances(banco, id) : await encerrar(banco, id, await buscar(rodada));
        if (!mudou) atualizar(id);
      } catch (erro) {
        if (fechando) return;
        // Sem internet, a assembleia espera. A rodada já está marcada, então a demora não muda o resultado.
        console.error(fase === 'lances' ? 'Falha ao fechar os lances:' : 'Falha ao buscar o número público:', erro.message);
        atualizar(id, TENTAR_DE_NOVO);
      }
    }, Math.max(resta, 0) + 20));
  }

  // Derruba quem sumiu sem avisar: internet que caiu, notebook fechado.
  const pulso = setInterval(() => {
    for (const conexao of wss.clients) {
      if (!conexao.viva) {
        conexao.terminate();
        continue;
      }
      conexao.viva = false;
      conexao.ping();
    }
  }, PULSO);

  await banco.ouvir((id) => atualizar(id));
  // Assembleias que estavam abertas quando o servidor parou.
  for (const id of await emAndamento(banco)) atualizar(id);

  return {
    fechar() {
      fechando = true;
      clearInterval(pulso);
      for (const marcado of [...relogios.values(), ...pendentes.values()]) clearTimeout(marcado);
      for (const conexao of wss.clients) conexao.close(1001, 'Servidor reiniciando');
    },
  };
}

function lerMensagem(texto) {
  try {
    const mensagem = JSON.parse(texto);
    if (mensagem !== null && typeof mensagem === 'object') return mensagem;
  } catch { /* cai no erro abaixo */ }
  throw new ErroDeRegra('Mensagem inválida.');
}

function enviar(conexao, mensagem) {
  if (conexao.readyState === WebSocket.OPEN) conexao.send(JSON.stringify(mensagem));
}
