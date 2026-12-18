// Conciliar pela conta (18/12/2026, porte do NS P_conc*), em ?mock: o selo "Não conciliado" do Pagar/Receber
// vira botão; a janela acha o pagamento no que veio do banco e concilia. E a revisão simples do "Trazer do banco".
// Tudo em memória deste navegador (MOCK_DB); nada sai do navegador.
//   node test/conciliar-conta-mock.test.mjs http://localhost:8877/index.html?mock
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const URL = process.argv[2] || 'http://localhost:8877/index.html?mock';
const browser = await chromium.launch(); const page = await browser.newPage();
page.on('dialog', d => d.accept());
const erros = []; page.on('pageerror', e => erros.push(String(e?.message || e)));
await page.goto(URL, { waitUntil: 'networkidle', timeout: 45000 }); await page.waitForTimeout(2500);
const r = await page.evaluate(async () => {
  const H = new Date().toISOString().slice(0, 10), MES = (typeof mesAtualReal === 'function' ? mesAtualReal() : null) || Object.keys(P_meses || {})[0];
  BC_CONTAS.cA = { nome: 'Studio', banco: 'Caixa', saldoConfigurado: true, saldoInicial: 1000, dataSaldoInicial: '2026-01-01', ativa: true };
  BC_CONTAS.cB = { nome: 'Outra', banco: 'Inter', saldoConfigurado: true, saldoInicial: 1000, dataSaldoInicial: '2026-01-01', ativa: true };
  if (!P_meses[MES]) P_meses[MES] = [];
  const dia = Number(H.slice(8, 10));
  const aberta = (id, nome, valor) => { const c = { id, nome, valor, valorPago: 0, status: 'PENDENTE', dia, categoria: 'servicos' }; P_meses[MES].push(c); return c; };
  const paga = (id, nome, valor, contaId) => { const c = { id, nome, valor, valorPago: valor, status: 'PAGO', dia, dataPagamento: H, contaBancariaId: contaId, categoria: 'servicos' }; P_meses[MES].push(c); BC_syncMovPagar(c, MES); return c; };
  const ext = (fit, contaId, valor, desc) => CX_criarMov(contaId, fit, '', valor, H, desc, '');
  const S = id => Math.round(BC_saldoConta(id) * 100) / 100;
  const out = {};
  // 1) aberta, banco com valor diferente (nome bate) → vale o do banco
  const luz = aberta('pLuz', 'Conta de Luz Enel', 300); ext('f1', 'cA', -310, 'ENEL DISTRIBUICAO LUZ');
  out.seloLuz = PB_selo('pagar', luz, MES);
  PB_abrir('pagar', 'pLuz', MES); out.janela = document.getElementById('pbModalBg').innerText;
  await PB_escolher('mov_ofx_cA_f1');
  out.luz = { valor: luz.valor, status: luz.status, conc: luz.conciliadoMov, aj: luz.ajusteBanco && luz.ajusteBanco.de };
  out.seloLuz2 = CONC_seloConciliado('pagar', 'pLuz', MES);
  // 2) paga na Inter, banco mostra na Caixa com 5 a mais → move, vale o do banco, liga (sem duplicar)
  const esc = paga('pEsc', 'Escola', 900, 'cB'); ext('f2', 'cA', -905, 'PIX ESCOLA');
  const sA0 = S('cA'), sB0 = S('cB');
  PB_abrir('pagar', 'pEsc', MES); await PB_escolher('mov_ofx_cA_f2');
  out.esc = { valor: esc.valor, pago: esc.valorPago, conta: esc.contaBancariaId, data: esc.dataPagamento, ligado: CONC_seloConciliado('pagar', 'pEsc', MES), extEstornado: !!BC_MOVS.find(m => m.id === 'mov_ofx_cA_f2').estornada };
  out.saldos = { dA: Math.round((S('cA') - sA0) * 100) / 100, dB: Math.round((S('cB') - sB0) * 100) / 100 };
  // 3) receber aberto: igual → concilia; maior que o saldo → recusa sem mexer
  R_todosOsDados.push({ id: 'rCli', cliente: 'CLIENTE TESTE', valor: 1000, valorReserva: 0, saldo: 1000, mes: MES, data: H.split('-').reverse().join('/') });
  R_todosOsDados.push({ id: 'rMais', cliente: 'OUTRO CLIENTE', valor: 500, valorReserva: 0, saldo: 500, mes: MES, data: H.split('-').reverse().join('/') });
  ext('f3', 'cA', 1000, 'PIX RECEBIDO CLIENTE TESTE'); ext('f4', 'cA', 700, 'PIX RECEBIDO OUTRO');
  const rCli = R_todosOsDados.find(x => x.id === 'rCli'), rMais = R_todosOsDados.find(x => x.id === 'rMais');
  out.seloR = PB_selo('receber', rCli, rCli.mes);
  PB_abrir('receber', 'rCli', ''); await PB_escolher('mov_ofx_cA_f3');
  out.rCli = { saldo: rCli.saldo, conc: rCli.conciliadoMov };
  const antesMais = JSON.stringify(rMais);
  PB_abrir('receber', 'rMais', ''); await PB_escolher('mov_ofx_cA_f4'); PB_fechar();
  out.rMaisIntacto = JSON.stringify(rMais) === antesMais;
  // 3b) Receber em 2 pagamentos (INSTITUTO ALICERCE): 850 concilia parcial, o 2º pagamento concilia o resto
  R_todosOsDados.push({ id: 'rPar', cliente: 'INSTITUTO ALICERCE', valor: 1700, valorReserva: 0, saldo: 1700, mes: MES, data: H.split('-').reverse().join('/') });
  const rPar = R_todosOsDados.find(x => x.id === 'rPar');
  ext('pa1', 'cA', 850, 'PIX RECEBIDO ALICERCE'); ext('pa2', 'cA', 850, 'PIX RECEBIDO ALICERCE 2');
  PB_abrir('receber', 'rPar', ''); await PB_escolher('mov_ofx_cA_pa1');
  out.par1 = { saldo: rPar.saldo, reserva: rPar.valorReserva };
  out.parSeloResto = PB_seloResto('receber', rPar, rPar.mes);
  out.parClicavel = PB_clicavel('receber', { r: rPar, mes: rPar.mes });
  PB_abrir('receber', 'rPar', ''); out.parJanela = document.getElementById('pbModalBg').innerText; await PB_escolher('mov_ofx_cA_pa2');
  out.par2 = { saldo: rPar.saldo, reserva: rPar.valorReserva, conc: rPar.conciliadoMov };
  out.parSeloResto2 = PB_seloResto('receber', rPar, rPar.mes);
  // pagar em 2: 400 de 1000 já conciliado, o 2º pagamento (600) concilia o resto
  P_meses[MES].push({ id: 'pPar', nome: 'FORNECEDOR PARCELADO', valor: 1000, valorPago: 0, status: 'PENDENTE', dia: Number(H.slice(8, 10)) });
  const pPar = P_meses[MES].find(x => x.id === 'pPar');
  ext('pp1', 'cA', -400, 'PIX FORNECEDOR'); ext('pp2', 'cA', -600, 'PIX FORNECEDOR 2');
  await CONC_conciliar('mov_ofx_cA_pp1', 'pagar|pPar|' + MES, 400);
  out.pp1 = { pago: pPar.valorPago, status: pPar.status, clic: PB_clicavel('pagar', { r: pPar, mes: MES }) };
  PB_abrir('pagar', 'pPar', MES); await PB_escolher('mov_ofx_cA_pp2');
  out.pp2 = { pago: pPar.valorPago, status: pPar.status };
  // 4) já conciliada: selo volta a ser texto (sem botão)
  out.seloLuz3 = PB_selo('pagar', luz, MES);
  // 4b) RETIRADA conciliada na importação (2 Pix marcados com conciliadoPagar, sem vínculo): selo "Conciliado" e aba Já conciliados
  const ret = paga('pRet', 'RETIRADA (Pix avulsos na Caixa)', 6000, 'cA');
  const p1 = ext('r1', 'cA', -4000, 'PIX ENVIADO'); const p2 = ext('r2', 'cA', -2000, 'PIX ENVIADO');
  p1.conciliadoPagar = 'pRet'; p2.conciliadoPagar = 'pRet';
  out.seloRet = PB_selo('pagar', ret, MES);
  PB_abrir('pagar', 'pRet', MES); out.janRet = document.getElementById('pbModalBg').innerText;
  PB_setAba('abertos'); out.janRetAbertos = document.getElementById('pbModalBg').innerText; PB_fechar();
  PB_abrir('pagar', 'pLuz', MES); PB_setAba('conciliados'); out.janLuzConc = document.getElementById('pbModalBg').innerText; PB_fechar();
  // 5) revisão simples do "Trazer do banco"
  await CX_abrir(); document.getElementById('cxConta').value = 'cA';
  CX_montarDoBanco([{ fitid: 'n1', data: H, valor: -42.5, descricao: 'PADARIA DO BAIRRO' }, { fitid: 'n2', data: H, valor: -18, descricao: 'ESTACIONAMENTO' }], null);
  out.titulo = document.querySelector('#cxModalBg h2').textContent;
  out.simples = document.getElementById('cxResultado').innerText;
  CX_revCompleta(); out.completa = document.getElementById('cxResultado').innerText; out.titulo2 = document.querySelector('#cxModalBg h2').textContent;
  await CX_abrir(); out.titulo3 = document.querySelector('#cxModalBg h2').textContent;
  CX_fechar();
  return out;
});
await browser.close();
assert.deepEqual(erros, [], 'sem erro de página');
assert.match(r.seloLuz, /PB_abrir/); assert.match(r.seloLuz, /achei/, 'nome e valor perto → achei');
assert.match(r.janela, /ENEL DISTRIBUICAO LUZ/); assert.match(r.janela, /⭐/);
assert.deepEqual(r.luz, { valor: 310, status: 'PAGO', conc: 'mov_ofx_cA_f1', aj: 300 }, 'aberta: vale o valor do banco e dá a baixa');
assert.equal(r.seloLuz2, true);
assert.deepEqual(r.esc, { valor: 905, pago: 905, conta: 'cA', data: r.esc.data, ligado: true, extEstornado: true }, 'paga: move para o banco de onde saiu, vale o do banco, liga');
assert.deepEqual(r.saldos, { dA: 0, dB: 900 }, 'Caixa: a linha do extrato vira a baixa (sem duplicar); Inter: o débito errado sai');
assert.match(r.seloR, /PB_abrir/);
assert.deepEqual(r.rCli, { saldo: 0, conc: 'mov_ofx_cA_f3' }, 'receber: concilia pelo CONC_conciliar');
assert.deepEqual(r.par1, { saldo: 850, reserva: 850 }, 'receber parcial: 1º pagamento');
assert.match(r.parSeloResto, /conciliar o resto/, 'parcial conciliado mostra o botão do resto');
assert.equal(r.parClicavel, true);
assert.match(r.parJanela, /Para conciliar/); assert.match(r.parJanela, /ALICERCE 2/);
assert.deepEqual(r.par2, { saldo: 0, reserva: 1700, conc: 'mov_ofx_cA_pa2' }, 'receber: 2º pagamento concilia o resto');
assert.equal(r.parSeloResto2, '', 'quitado: some o botão do resto');
assert.deepEqual(r.pp1, { pago: 400, status: 'PENDENTE', clic: true }, 'pagar parcial continua clicável');
assert.deepEqual(r.pp2, { pago: 1000, status: 'PAGO' }, 'pagar: 2º pagamento quita');
assert.equal(r.rMaisIntacto, true, 'receber: banco maior que o saldo → não liga e não mexe');
assert.doesNotMatch(r.seloLuz3, /PB_abrir/, 'conciliada: sem botão');
assert.match(r.seloRet, /🔗 Conciliado/, 'conciliada na importação: selo azul, não "Não conciliado"');
assert.match(r.janRet, /Já conciliados \(2\)/); assert.match(r.janRet, /4\.000,00/); assert.match(r.janRet, /2\.000,00/); assert.match(r.janRet, /esta conta/);
assert.doesNotMatch(r.janRetAbertos, /esta conta/, 'aba Para conciliar não mistura os já conciliados');
assert.match(r.janLuzConc, /ENEL DISTRIBUICAO LUZ/, 'a Luz conciliada aparece em Já conciliados');
assert.equal(r.titulo, '🏦 Lançar do banco'); assert.match(r.simples, /PADARIA DO BAIRRO/); assert.match(r.simples, /Lançar 2/); assert.doesNotMatch(r.simples, /Revisar movimentações/);
assert.match(r.completa, /Revisar movimentações/); assert.equal(r.titulo2, '📥 Trazer extrato bancário');
assert.equal(r.titulo3, '📥 Trazer extrato bancário', 'abrir de novo volta à janela normal');
console.log('✅ ?mock conciliar pela conta: aberta (vale o banco), paga (move e liga sem duplicar), receber (concilia / recusa maior), revisão simples');
