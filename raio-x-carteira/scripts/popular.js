import { abrirBanco, configuracaoDoBanco } from '../src/banco.js';
import { popular, USUARIOS_DEMO } from '../src/popular.js';

const { NODE_ENV, DATABASE_URL, SENHA_DEMO } = process.env;

if (NODE_ENV === 'production' && !SENHA_DEMO) {
  console.error('Defina SENHA_DEMO antes de popular em produção.');
  process.exit(1);
}
// O comando apaga a base. Num servidor, isso precisa ser pedido com todas as letras.
if (DATABASE_URL && !process.argv.includes('--apagar-tudo')) {
  console.error('Isto apaga todos os dados do banco em DATABASE_URL.');
  console.error('Se é isso mesmo: npm run popular -- --apagar-tudo');
  process.exit(1);
}

const banco = await abrirBanco(configuracaoDoBanco());
const total = await popular(banco, { senha: SENHA_DEMO || 'carteira-demo' });
await banco.fechar();

console.log(`${total.cotas} cotas e ${total.parcelas} parcelas fictícias gravadas.`);
console.log(`Usuários: ${USUARIOS_DEMO.map((u) => u.email).join(', ')}`);
