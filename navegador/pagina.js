// Abre, dentro da página, um projeto que normalmente precisa de servidor. As regras, a API e
// as telas são as mesmas do projeto; só o Node, o Express e a rede são trocados.
import { t as iniciarSqlite } from './terceiros/sqlite/sqlite3-bundler-friendly-CKJF5XEn.mjs';
import { baixar, copiarBanco, prepararSqlite } from './node.js';

const estado = document.querySelector('#abrindo');

// nome: chave do que fica guardado na aba
// sqls: arquivos .sql que o projeto lê
// montar(novo): cria a aplicação e devolve { app, parar }
// perfis: [{ rotulo, email }]   senha: a de demonstração
// acoes: [{ rotulo, fazer }]
export async function abrir({ projeto, nome, sqls, montar, perfis, senha, acoes = [] }) {
  try {
    const aba = guardadoNaAba(nome);
    await Promise.all([
      baixar(sqls.map((s) => new URL(`sql/${s}.sql`, projeto))),
      prepararSqlite(iniciarSqlite, aba.banco),
    ]);
    const { app, parar } = await montar(!aba.banco);

    const cookies = aba.cookies;
    const pedir = async (caminho, { method = 'GET', headers = {}, body = '' } = {}) => {
      const cabecalhos = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
      const r = await app.atender({
        metodo: method, caminho, corpo: body,
        cabecalhos: { host: location.host, origin: location.origin, cookie: Object.entries(cookies).map((c) => c.join('=')).join('; '), ...cabecalhos },
      });
      for (const [chave, valor] of Object.entries(r.cookies)) {
        if (valor === null) delete cookies[chave];
        else cookies[chave] = valor;
      }
      return new Response(r.corpo, { status: r.status, headers: r.cabecalhos });
    };

    // Recarregar é como trocar de página no servidor: o banco vai junto, guardado nesta aba.
    let recomecar = false;
    addEventListener('pagehide', () => {
      parar?.();
      if (recomecar) aba.apagar();
      else aba.guardar(copiarBanco(), cookies);
    });
    // Quem volta pelo botão do navegador encontra a página congelada, sem os relógios.
    addEventListener('pageshow', (evento) => { if (evento.persisted) location.reload(); });
    const recarregar = () => {
      history.replaceState(null, '', location.pathname);
      location.reload();
    };
    const entrar = async (email, comSenha) => {
      const res = await pedir('/api/entrar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, senha: comSenha }),
      });
      if (!res.ok) throw new Error((await res.json()).erro);
      recarregar();
    };

    const { usarConexao } = await import(new URL('public/api.js', projeto));
    usarConexao({ pedir, irParaEntrada: recarregar });

    const atual = await pedir('/api/eu');
    const barra = montarBarra({
      perfis, acoes: atual.ok ? acoes.map((a) => ({ ...a, fazer: () => a.fazer(pedir) })) : [], entrar: (email) => entrar(email, senha),
      recomecar: () => { recomecar = true; recarregar(); },
    });
    if (!atual.ok) return mostrarEntrada(barra, entrar);

    const html = await (await fetch(new URL('public/index.html', projeto))).text();
    const modelo = new DOMParser().parseFromString(html, 'text/html');
    document.body.replaceChildren(barra, ...modelo.body.childNodes);
    await import(new URL('public/app.js', projeto));
  } catch (erro) {
    console.error(erro);
    const aviso = estado.isConnected ? estado : document.body.appendChild(document.createElement('p'));
    aviso.className = 'erro';
    aviso.textContent = 'Este navegador não conseguiu abrir a demonstração. Tente um mais novo ou rode o projeto no computador.';
  }
}

function guardadoNaAba(nome) {
  const ler = (chave) => { try { return sessionStorage.getItem(`${nome}/${chave}`); } catch { return null; } };
  const banco = ler('banco');
  return {
    banco: banco && Uint8Array.from(atob(banco), (c) => c.charCodeAt(0)),
    cookies: JSON.parse(ler('cookies') ?? '{}'),
    guardar(bytes, cookies) {
      let texto = '';
      for (let i = 0; i < bytes.length; i += 8192) texto += String.fromCharCode(...bytes.subarray(i, i + 8192));
      try {
        sessionStorage.setItem(`${nome}/banco`, btoa(texto));
        sessionStorage.setItem(`${nome}/cookies`, JSON.stringify(cookies));
      } catch { /* sem espaço ou bloqueado: a demonstração recomeça */ }
    },
    apagar() {
      sessionStorage.removeItem(`${nome}/banco`);
      sessionStorage.removeItem(`${nome}/cookies`);
    },
  };
}

const el = (tag, props = {}, ...filhos) => {
  const no = Object.assign(document.createElement(tag), props);
  no.append(...filhos);
  return no;
};

function montarBarra({ perfis, acoes, entrar, recomecar }) {
  const aviso = el('span', { role: 'status' });
  const botao = (rotulo, fazer) => {
    const no = el('button', { type: 'button' }, rotulo);
    no.onclick = async () => {
      no.disabled = true;
      try {
        aviso.textContent = (await fazer()) ?? '';
      } catch (erro) {
        aviso.textContent = erro.message;
      }
      no.disabled = false;
    };
    return no;
  };
  return el('aside', { className: 'demonstracao', ariaLabel: 'Demonstração' },
    el('p', {}, 'Demonstração com dados fictícios. Tudo roda nesta aba e some ao fechá-la.'),
    el('div', {}, 'Entrar como: ', ...perfis.map((p) => botao(p.rotulo, () => entrar(p.email)))),
    el('div', {}, ...acoes.map((a) => botao(a.rotulo, a.fazer)), botao('Recomeçar', recomecar), aviso));
}

function mostrarEntrada(barra, entrar) {
  const erro = el('p', { className: 'erro', role: 'alert' });
  const campo = (rotulo, props) => el('label', {}, rotulo, el('input', { required: true, ...props }));
  const formulario = el('form', {},
    campo('E-mail', { name: 'email', type: 'email', autocomplete: 'off' }),
    campo('Senha', { name: 'senha', type: 'password', autocomplete: 'off' }),
    erro, el('button', {}, 'Entrar'));
  formulario.onsubmit = async (evento) => {
    evento.preventDefault();
    const { email, senha } = Object.fromEntries(new FormData(formulario));
    try {
      await entrar(email, senha);
    } catch (falha) {
      erro.textContent = falha.message;
    }
  };
  document.body.replaceChildren(barra, el('main', {},
    el('h1', {}, document.title),
    el('p', { className: 'apoio' }, 'Escolha acima com qual perfil entrar.'),
    el('details', { className: 'outra-conta' }, el('summary', {}, 'Entrar com uma conta que você criou aqui'), formulario)));
}
