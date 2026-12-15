import { TRILHAS } from './conteudo-inicial.js';
import { salvarRascunho } from './edicao.js';
import { gerarHash } from './senhas.js';
import { registrarTentativa } from './trilhas.js';

// Equipe e vendas inventadas, sempre iguais. Três coisas foram plantadas:
//   - as vendas de todo mundo crescem ao longo do ano, com ou sem curso
//   - "Lance sem promessa" aumenta de verdade as vendas de quem conclui
//   - "Consórcio do começo" não muda nada nas vendas
// No antes e depois simples, as duas trilhas pareceriam funcionar.

const DESDE = '2026-03-01';
const ATE = '2026-11-30';
const UNIDADES = ['Centro', 'Norte', 'Sul', 'Oeste'];
const NOMES = ['Alice', 'Bento', 'Clara', 'Davi', 'Elisa', 'Fábio', 'Gabriel', 'Helena', 'Igor', 'Joana', 'Kauã', 'Lara'];
const SOBRENOMES = ['Prado', 'Siqueira', 'Nunes', 'Moura'];

export const USUARIOS_DEMO = [
  { nome: 'Rita Campos', email: 'admin@exemplo.test', perfil: 'admin' },
  { nome: 'Nelson Porto', email: 'gestor@exemplo.test', perfil: 'gestor', unidade: 'Norte' },
  { nome: 'Teresa Lima', email: 'consultor@exemplo.test', perfil: 'consultor', unidade: 'Norte' },
];

const dia = (iso, soma = 0) => new Date(Date.parse(`${iso}T15:00:00Z`) + soma * 86_400_000);

export async function popular(db, { senha, semente = 11 }) {
  const senhaHash = await gerarHash(senha); // a mesma para todos, só na demonstração
  const sorteio = criarSorteio(semente);

  db.transacao(() => {
    for (const tabela of ['respostas', 'tentativas', 'aulas_lidas', 'vendas', 'sessoes', 'usuarios', 'unidades', 'trilhas', 'cobertura']) {
      db.gravar(`delete from ${tabela}`);
    }
    db.gravar('insert into cobertura (unica, desde, ate) values (1, ?, ?)', DESDE, ATE);
    const unidades = new Map(UNIDADES.map((nome) => [nome, db.gravar('insert into unidades (nome) values (?)', nome)]));
    const criarUsuario = ({ nome, email, perfil, unidade }) => db.gravar(
      'insert into usuarios (nome, email, senha_hash, perfil, unidade_id) values (?, ?, ?, ?, ?)',
      nome, email, senhaHash, perfil, unidades.get(unidade) ?? null,
    );
    const [, , teresa] = USUARIOS_DEMO.map(criarUsuario);
    vender(db, sorteio, teresa, 2, null);
    for (const [i, sobrenome] of SOBRENOMES.entries()) {
      for (const [j, nome] of NOMES.entries()) {
        const login = `${nome}.${sobrenome}`.normalize('NFD').replace(/[^a-z.]/gi, '').toLowerCase();
        criarUsuario({ nome: `${nome} ${sobrenome}`, email: `${login}@exemplo.test`, perfil: 'consultor', unidade: UNIDADES[(i + j) % 4] });
      }
    }
  });

  const trilhas = TRILHAS.map(({ publicada, ...trilha }) => {
    const id = salvarRascunho(db, null, {
      ...trilha, questoes: trilha.questoes.map((q) => ({ ...q, correta: 0 })),
    });
    if (publicada) db.gravar('update trilhas set publicada_em = ? where id = ?', dia('2026-05-01').toISOString(), id);
    return id;
  });

  db.transacao(() => {
    const consultores = db.todos("select id from usuarios where perfil = 'consultor' and email <> 'consultor@exemplo.test'");
    for (const { id } of consultores) {
      const historico = [
        { trilha: trilhas[0], chance: 0.55, desde: '2026-05-15', em: 45 },
        { trilha: trilhas[1], chance: 0.5, desde: '2026-09-01', em: 30 },
        { trilha: trilhas[2], chance: 0.3, desde: '2026-10-20', em: 35 },
      ].map(({ trilha, chance, desde, em }) => {
        const data = dia(desde, Math.floor(sorteio() * em));
        const concluiu = sorteio() < chance;
        estudar(db, sorteio, id, trilha, data, concluiu);
        return concluiu ? data : null;
      });
      vender(db, sorteio, id, 2 + sorteio() * 3, historico[1]);
    }
  });
  return { pessoas: db.um('select count(*) as n from usuarios').n, vendas: db.um('select count(*) as n from vendas').n };
}

function estudar(db, sorteio, usuario, trilha, data, conclui) {
  if (!conclui && sorteio() < 0.4) return; // nem começou
  const aulas = db.todos('select id from aulas where trilha_id = ? order by ordem', trilha);
  const lidas = conclui ? aulas.length : Math.ceil(sorteio() * aulas.length);
  aulas.slice(0, lidas).forEach((a, i) => db.gravar(
    'insert into aulas_lidas (usuario_id, aula_id, em) values (?, ?, ?)',
    usuario, a.id, new Date(data.getTime() - (lidas - i + 2) * 86_400_000).toISOString(),
  ));
  if (lidas < aulas.length) return;

  const questoes = db.todos('select id, enunciado from questoes where trilha_id = ? order by ordem', trilha);
  const responder = (acertar) => questoes.map((q, i) => {
    const alternativas = db.todos('select id, correta from alternativas where questao_id = ? order by id', q.id);
    const certa = acertar(q, i);
    const opcoes = alternativas.filter((a) => Boolean(a.correta) === certa);
    // Entre as erradas, uma costuma enganar mais do que as outras.
    return { questao: q.id, alternativa: opcoes[sorteio() < 0.75 ? 0 : opcoes.length - 1].id };
  });

  const primeira = responder((q) => sorteio() < (q.enunciado.includes('embutido') ? 0.4 : 0.82));
  const ontem = new Date(data.getTime() - 86_400_000);
  if (!conclui || sorteio() < 0.5) {
    const { aprovado } = registrarTentativa(db, usuario, trilha, conclui ? primeira : responder((_, i) => i > 1), conclui ? ontem : data);
    if (aprovado || !conclui) return;
  }
  const erra = Math.floor(sorteio() * questoes.length * 2);
  registrarTentativa(db, usuario, trilha, responder((_, i) => i !== erra), data);
}

function vender(db, sorteio, usuario, porMes, concluiuLance) {
  for (let d = 0; dia(DESDE, d) <= dia(ATE); d++) {
    const data = dia(DESDE, d);
    const mercado = 1 + d / 365;
    const curso = concluiuLance && data >= concluiuLance ? 1.45 : 1;
    if (sorteio() < (porMes / 30) * mercado * curso) {
      db.gravar('insert into vendas (usuario_id, vendida_em) values (?, ?)', usuario, data.toISOString().slice(0, 10));
    }
  }
}

// mulberry32: gerador pequeno e repetível. Não serve para segurança.
function criarSorteio(semente) {
  return () => {
    semente = (semente + 0x6d2b79f5) | 0;
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
