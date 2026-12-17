// Prova que o motor de PALPITES da aba 🧩 Conciliar (js/conciliar.js) é IDÊNTICO ao do Nossa Semente (XB_cn*):
// (1) fonte byte a byte das funções e constantes; (2) os mesmos casos rodados nos dois dão a mesma saída.
import fs from 'node:fs';
import vm from 'node:vm';
const NS_APP = process.env.NS_APP_HTML || '/Users/willdawen/Documents/boasemente/app.html';
if (!fs.existsSync(NS_APP)) { console.log('⏭️  app.html do Nossa Semente não está nesta máquina — paridade só se prova localmente (ou com NS_APP_HTML).'); process.exit(0); }
const NS = fs.readFileSync(NS_APP, 'utf8');
const WEN = fs.readFileSync(new URL('../js/conciliar.js', import.meta.url), 'utf8');
const CONCIL = fs.readFileSync(new URL('../js/concil.js', import.meta.url), 'utf8');
function fn(src, name) {
  const i = src.indexOf('function ' + name + '('); if (i === -1) throw new Error('não achei ' + name);
  const b = src.indexOf('{', i); let d = 0, j = b;
  for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (!d) break; } }
  return src.slice(i, j + 1);
}
function cst(src, name) { const i = src.indexOf('const ' + name + ' ='); if (i === -1) throw new Error('não achei ' + name); const j = src.indexOf(';\n', i); return src.slice(i, j + 1); }
let pass = 0, fail = 0;
const ok = (d, c) => c ? pass++ : (fail++, console.log('FALHOU:', d));
const FUNCS = ['XB_cnTokens', 'XB_cnContraparte', 'XB_cnMemoria', 'XB_cnMemoriaDe', 'XB_cnNome', 'XB_cnPontuar', 'XB_cnCombinar', 'XB_cnMesMais'];
const CONSTS = ['XB_CN_PREFIXOS', 'XB_CN_STOP', 'XB_CN_SINONIMOS'];
FUNCS.forEach(n => ok('fonte idêntica NS × WEN: ' + n, fn(NS, n) === fn(WEN, n)));
CONSTS.forEach(n => ok('constante idêntica: ' + n, cst(NS, n) === cst(WEN, n)));
// apoio: normalização/semelhança/dias — o WEN usa a do concil.js (CX_norm), tem que dar o mesmo que a do NS
const apoioNS = ['C_normalizar', 'C_lev', 'C_similaridade', 'CE_dias'].map(n => fn(NS, n)).join('\n');
const apoioWEN = ['CX_norm', 'CX_lev', 'CX_similar', 'CE_dias'].map(n => fn(CONCIL, n)).join('\n') + '\nfunction C_normalizar(s){return CX_norm(s);}\nfunction C_similaridade(a,b){return CX_similar(a,b);}';
const motor = src => CONSTS.map(n => cst(src, n)).join('\n') + '\n' + FUNCS.map(n => fn(src, n)).join('\n');
const ctxNS = vm.createContext({}), ctxWEN = vm.createContext({});
vm.runInContext(apoioNS + '\n' + motor(NS) + '\nthis.M={XB_cnContraparte,XB_cnMemoria,XB_cnCombinar,C_normalizar};', ctxNS);
vm.runInContext(apoioWEN + '\n' + motor(WEN) + '\nthis.M={XB_cnContraparte,XB_cnMemoria,XB_cnCombinar,C_normalizar};', ctxWEN);
const descs = ['📥 Pagamento efetuado|RESIDENCIAL VIDA HOME RESORT', 'PIX ENVIADO - Cp :18236120-EVANDRO CRESTANI', 'PAG BOLETO TELEFONICA BRASIL S A', 'Compra parc 03/10 NETFLIX', 'Pagamento de fatura'];
descs.forEach(d => ok('normalização igual: ' + d, ctxNS.M.C_normalizar(d) === ctxWEN.M.C_normalizar(d) && ctxNS.M.XB_cnContraparte(d) === ctxWEN.M.XB_cnContraparte(d)));
const conc = [{ status: 'conciliado', memo: 'Pagamento efetuado|RESIDENCIAL VIDA HOME RESORT', nomeVinculo: 'Condomínio' }, { status: 'conciliado', memo: 'Transferência enviada pelo Pix|EVANDRO CRESTANI', nomeVinculo: 'Qwankido' }];
const itens = [
  { chave: 'a', desc: 'Pagamento efetuado|RESIDENCIAL VIDA HOME RESORT', valor: -1012.4, data: '2027-01-05' },
  { chave: 'b', desc: 'Transferência enviada pelo Pix|EVANDRO CRESTANI', valor: -500, data: '2027-01-03' },
  { chave: 'c', desc: 'Transferência enviada pelo Pix|ELETROPAULO METROPOLITANA', valor: -401.1, data: '2027-01-02' },
  { chave: 'd', desc: 'Compra no débito|MINIEXPRESS', valor: -300, data: '2027-01-10' }];
const cands = [
  { chave: 'p1', tipo: 'pagar', nome: 'Condomínio', valor: 907.42, data: '2027-01-10', mes: '2027-01' },
  { chave: 'p2', tipo: 'pagar', nome: 'Qwankido', valor: 290, data: '2027-01-05', mes: '2027-01' },
  { chave: 'p3', tipo: 'pagar', nome: 'Energia', valor: 360, data: '2027-01-10', mes: '2027-01' },
  { chave: 'p4', tipo: 'pagar', nome: 'Gás', valor: 300, data: '2027-01-10', mes: '2027-01' }];
const rodar = ctx => { const r = ctx.M.XB_cnCombinar(itens, cands, ctx.M.XB_cnMemoria(conc, []), {}, {}); return JSON.stringify({ l: r.lista.map(s => [s.item.chave, s.sug.chave, s.nivel, s.pts]), s: r.semPalpite.map(x => x.item.chave) }); };
const rN = rodar(ctxNS), rW = rodar(ctxWEN);
ok('mesmos palpites NS × WEN', rN === rW);
const r = JSON.parse(rW);
ok('condomínio = certa pela memória', r.l.some(x => x[0] === 'a' && x[1] === 'p1' && x[2] === 'certa'));
ok('Eletropaulo → Energia (sinônimo)', r.l.some(x => x[0] === 'c' && x[1] === 'p3'));
ok('compra no débito sem palpite', r.s.includes('d'));
console.log(`${fail ? '❌' : '✅'} xbcn-paridade: ${pass} ok, ${fail} falha(s)`);
process.exit(fail ? 1 : 0);
