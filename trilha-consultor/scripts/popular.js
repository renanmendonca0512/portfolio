import { abrirBanco, ARQUIVO } from '../src/banco.js';
import { popular, USUARIOS_DEMO } from '../src/popular.js';

const { NODE_ENV, SENHA_DEMO } = process.env;
// O comando apaga tudo. Em produção, isso precisa ser pedido com todas as letras.
if (NODE_ENV === 'production' && (!SENHA_DEMO || !process.argv.includes('--apagar-tudo'))) {
  console.error('Em produção, defina SENHA_DEMO e use: npm run popular -- --apagar-tudo');
  process.exit(1);
}

const db = abrirBanco(ARQUIVO);
const total = await popular(db, { senha: SENHA_DEMO || 'trilha-demo' });
db.fechar();
console.log(`${total.pessoas} pessoas e ${total.vendas} vendas fictícias gravadas.`);
console.log(`Acessos: ${USUARIOS_DEMO.map((u) => u.email).join(', ')}`);
