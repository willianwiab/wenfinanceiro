// Débito do Pagar POR MÊS (17/12/2026). Conta fixa repete o mesmo id em todos os meses; com a chave só do id,
// pagar um mês sobrescrevia o débito do mês anterior e o pagamento sumia do saldo (achado na Caixa WEN).
// Funções REAIS extraídas do index.html; Firestore falso em memória. Nada toca a nuvem. Receber não entra.
//   node test/pagar-mov-por-mes.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const raiz = fileURLToPath(new URL('..', import.meta.url));
const src = fs.readFileSync(raiz + '/index.html', 'utf8');
function extrair(nome) {
  const inicio = src.indexOf('function ' + nome + '(');
  if (inicio < 0) throw new Error('função não encontrada: ' + nome);
  const abre = src.indexOf('{', inicio); let nivel = 0, fim = abre;
  for (; fim < src.length; fim++) { if (src[fim] === '{') nivel++; else if (src[fim] === '}') { nivel--; if (!nivel) break; } }
  return src.slice(inicio, fim + 1);
}
const codigo = ['BC_debitoLancamento', 'BC_movContrib', 'BC_movsDaConta', 'BC_saldoConta', 'BC_chaveMovPagar', 'BC_mesDoPagar', 'BC_mesDoMovPagar',
  'BC_movPagarDe', 'BC_renomearLinkBaixa', 'BC_syncMovPagar', 'BC_removerMovPagar', 'P_idsPorMes', 'P_paresRemovidos', 'BC_movimentosErrados'].map(extrair).join('\n');
const api = (fx = {}) => new Function('FX', `
  const BC_CONTAS={cx:{saldoConfigurado:true,saldoInicial:1000,dataSaldoInicial:'2026-01-01'}};
  let BC_MOVS=FX.movs||[];let P_meses=FX.meses||{};const CONC_LINKS=FX.links||{};const CONC_COL='banco_conciliados';const BC_COL_MOV='mov';
  const nuvem={};function BC_fbUpsert(c,id,o){nuvem[id]=JSON.parse(JSON.stringify(o));} function BC_fbExcluir(c,id){nuvem[id]=null;} function CC_fbSalvar(c,id,o){nuvem['link:'+id]=o.baixaMovId;}
  function BC_hoje(){return '2026-12-17';}
  ${codigo}
  return {BC_syncMovPagar,BC_removerMovPagar,BC_movimentosErrados,BC_mesDoMovPagar,BC_movPagarDe,P_idsPorMes,P_paresRemovidos,
    saldo:()=>BC_saldoConta('cx'),movs:()=>BC_MOVS,meses:()=>P_meses,nuvem,links:CONC_LINKS};
`)(fx);
const fixa = (mes, extra = {}) => ({ id: 'w1', nome: 'ALUGUEL', valor: 100, valorPago: 0, status: 'PENDENTE', ...extra });

test('1. pagar dois meses da mesma conta fixa: dois débitos, o primeiro NÃO some', () => {
  const A = api({ meses: { 'NOV/2026': [fixa()], 'DEZ/2026': [fixa()] } });
  const nov = A.meses()['NOV/2026'][0], dez = A.meses()['DEZ/2026'][0];
  Object.assign(nov, { valorPago: 100, status: 'PAGO', contaBancariaId: 'cx', dataPagamento: '2026-11-10' }); A.BC_syncMovPagar(nov, 'NOV/2026');
  Object.assign(dez, { valorPago: 100, status: 'PAGO', contaBancariaId: 'cx', dataPagamento: '2026-12-10' }); A.BC_syncMovPagar(dez, 'DEZ/2026');
  assert.deepEqual(A.movs().map(m => m.id).sort(), ['mov_pagar_w1__DEZ-2026', 'mov_pagar_w1__NOV-2026']);
  assert.equal(A.saldo(), 800, 'os dois pagamentos saem do saldo');
  assert.equal(A.movs().find(m => m.id.endsWith('NOV-2026')).origemMes, 'NOV/2026');
});

test('2. sem o mês na chamada, acha o mês pelo próprio objeto', () => {
  const A = api({ meses: { 'NOV/2026': [fixa()], 'DEZ/2026': [fixa()] } });
  const dez = A.meses()['DEZ/2026'][0];
  Object.assign(dez, { valorPago: 100, contaBancariaId: 'cx', dataPagamento: '2026-12-10' });
  assert.equal(A.BC_syncMovPagar(dez), 'mov_pagar_w1__DEZ-2026');
});

test('3. legado mov_pagar_<id>: o do MESMO mês vira a chave nova (e a ligação acompanha); o de outro mês fica', () => {
  const meses = { 'NOV/2026': [fixa('', { valorPago: 100, status: 'PAGO', contaBancariaId: 'cx', dataPagamento: '2026-11-10' })], 'DEZ/2026': [fixa()] };
  const legado = { id: 'mov_pagar_w1', contaId: 'cx', tipo: 'saida', valor: 100, data: '2026-11-10', origemTipo: 'pagar', origemId: 'w1' };
  const links = { conc_x: { chave: 'conc_x', ligadoExtrato: true, tipo: 'pagar', id: 'w1', baixaMovId: 'mov_pagar_w1' } };
  const A = api({ meses, movs: [legado], links });
  assert.equal(A.BC_mesDoMovPagar(legado, A.meses()), 'NOV/2026', 'legado é de novembro (data e valor batem)');
  // pagar DEZEMBRO não toca o legado de novembro (antes: sobrescrevia)
  const dez = A.meses()['DEZ/2026'][0]; Object.assign(dez, { valorPago: 100, contaBancariaId: 'cx', dataPagamento: '2026-12-10' }); A.BC_syncMovPagar(dez, 'DEZ/2026');
  assert.ok(A.movs().some(m => m.id === 'mov_pagar_w1'), 'novembro continua no saldo');
  assert.equal(A.saldo(), 800);
  // editar NOVEMBRO converte o legado para a chave nova e leva a ligação junto
  const nov = A.meses()['NOV/2026'][0]; nov.valorPago = 100; A.BC_syncMovPagar(nov, 'NOV/2026');
  assert.ok(!A.movs().some(m => m.id === 'mov_pagar_w1'));
  assert.ok(A.movs().some(m => m.id === 'mov_pagar_w1__NOV-2026'));
  assert.equal(A.links.conc_x.baixaMovId, 'mov_pagar_w1__NOV-2026');
  assert.equal(A.saldo(), 800, 'nada some, nada duplica');
});

test('4. desmarcar o pago de um mês só tira o débito daquele mês', () => {
  const A = api({ meses: { 'NOV/2026': [fixa()], 'DEZ/2026': [fixa()] } });
  const [nov, dez] = [A.meses()['NOV/2026'][0], A.meses()['DEZ/2026'][0]];
  [nov, dez].forEach((r, i) => { Object.assign(r, { valorPago: 100, contaBancariaId: 'cx', dataPagamento: i ? '2026-12-10' : '2026-11-10' }); A.BC_syncMovPagar(r, i ? 'DEZ/2026' : 'NOV/2026'); });
  dez.valorPago = 0; A.BC_syncMovPagar(dez, 'DEZ/2026');
  assert.deepEqual(A.movs().map(m => m.id), ['mov_pagar_w1__NOV-2026']);
});

test('5. excluir a conta de UM mês tira só o débito daquele mês', () => {
  const A = api({ meses: { 'NOV/2026': [fixa()], 'DEZ/2026': [fixa()] } });
  const [nov, dez] = [A.meses()['NOV/2026'][0], A.meses()['DEZ/2026'][0]];
  [nov, dez].forEach((r, i) => { Object.assign(r, { valorPago: 100, contaBancariaId: 'cx', dataPagamento: i ? '2026-12-10' : '2026-11-10' }); A.BC_syncMovPagar(r, i ? 'DEZ/2026' : 'NOV/2026'); });
  const antes = A.P_idsPorMes(A.meses()); A.meses()['DEZ/2026'] = [];
  const pares = A.P_paresRemovidos(antes, A.meses());
  assert.deepEqual(pares, [{ mk: 'DEZ/2026', id: 'w1' }]);
  pares.forEach(p => A.BC_removerMovPagar(p.id, p.mk));
  assert.deepEqual(A.movs().map(m => m.id), ['mov_pagar_w1__NOV-2026']);
});

test('6. varredura por mês: débito de cada mês confere com o próprio mês (não com o último)', () => {
  const A = api({ meses: { 'NOV/2026': [fixa()], 'DEZ/2026': [fixa()] } });
  const [nov, dez] = [A.meses()['NOV/2026'][0], A.meses()['DEZ/2026'][0]];
  Object.assign(nov, { valorPago: 100, contaBancariaId: 'cx', dataPagamento: '2026-11-10' }); A.BC_syncMovPagar(nov, 'NOV/2026');
  Object.assign(dez, { valor: 120, valorPago: 120, contaBancariaId: 'cx', dataPagamento: '2026-12-10' }); A.BC_syncMovPagar(dez, 'DEZ/2026');
  const d = A.BC_movimentosErrados(A.movs(), A.meses());
  assert.equal(d.total, 0, 'antes: novembro (100) era comparado com dezembro (120) e virava "divergente"');
  A.meses()['DEZ/2026'] = [];
  const d2 = A.BC_movimentosErrados(A.movs(), A.meses());
  assert.deepEqual(d2.orfaos.map(m => m.id), ['mov_pagar_w1__DEZ-2026'], 'só o de dezembro ficou órfão');
});

test('7. legado ambíguo (não dá para saber o mês) não é apagado pela varredura', () => {
  const meses = { 'NOV/2026': [fixa('', { valorPago: 100, contaBancariaId: 'cx', dataPagamento: '2026-11-10' })], 'DEZ/2026': [fixa('', { valorPago: 100, contaBancariaId: 'cx', dataPagamento: '2026-12-10' })] };
  const A = api({ meses, movs: [{ id: 'mov_pagar_w1', contaId: 'cx', tipo: 'saida', valor: 100, data: '2026-10-01', origemTipo: 'pagar', origemId: 'w1' }] });
  assert.equal(A.BC_mesDoMovPagar(A.movs()[0], A.meses()), '');
  assert.equal(A.BC_movimentosErrados(A.movs(), A.meses()).total, 0);
});
