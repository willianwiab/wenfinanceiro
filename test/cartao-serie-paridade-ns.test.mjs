// Regras de série do cartão espelhadas do Nossa Semente (ADR-0004 e 0005 de lá, 15/12/2026).
//
// Caso real da Caixa, fatura de dez/2026: EC MERCADOLIVRE veio com 1/4, 2/4, 3/4 e 4/4 na mesma
// fatura (compra cancelada, estorno do valor cheio). Cada linha virava uma série e três delas
// projetavam R$ 1.693,50 que não existiam (jan 846,75 · fev 564,50 · mar 282,25).
//
// Funções REAIS extraídas do index.html e do js/openfinance.js; nada roda contra o Firebase.
//   node test/cartao-serie-paridade-ns.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const IDX = fs.readFileSync(raiz + '/index.html', 'utf8'), OF = fs.readFileSync(raiz + '/js/openfinance.js', 'utf8');
function extrair(src, nome) {
  const i = src.indexOf('function ' + nome + '('); if (i < 0) throw new Error('função não encontrada: ' + nome);
  let d = 0, j = src.indexOf('{', i); for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (!d) break; } }
  return src.slice(i, j + 1);
}
let ok = 0; const t = (n, f) => { f(); ok++; console.log('  ✓ ' + n); };

const PUROS = ['C_norm', 'C_descSemParc', 'C_gidSerieParcela', 'C_ymAdd', 'C_chaveDescricaoParcela', 'C_linhasEstornadas', 'C_parcelasDeUmaVez', 'C_montarParcelamentos'];
const montar = new Function(PUROS.map(n => extrair(IDX, n)).join('\n') + '\nreturn C_montarParcelamentos;')();
const L = (descricao, valor, atual, total, dataCompra) => ({ descricao, valor, dataCompra, parcela: { atual, total } });
const F = (mesFatura, itens, cartaoId = 'cx') => ({ id: cartaoId + '_' + mesFatura, cartaoId, mesFatura, itens });
const projetado = series => { const m = {}; series.filter(s => s.ativo).forEach(s => { for (let n = s.parcelaAtual + 1; n <= s.totalParcelas; n++) { const [y, mm] = s.mesInicio.split('-').map(Number), d = new Date(y, mm - 1 + n - 1, 1), k = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); m[k] = Math.round(((m[k] || 0) + s.valorParcela) * 100) / 100; } }); return m; };

// ── paridade: as duas funções puras são cópia literal do Nossa Semente ──
{
  const NS_APP = process.env.NS_APP_HTML || '/Users/willdawen/Documents/boasemente/app.html';
  if (!fs.existsSync(NS_APP)) console.log('  ⏭️  app.html do Nossa Semente não está nesta máquina — paridade só se prova localmente (ou com NS_APP_HTML)');
  else {
    const NS = fs.readFileSync(NS_APP, 'utf8');
    t('C_linhasEstornadas é idêntica à do Nossa Semente', () => assert.equal(extrair(IDX, 'C_linhasEstornadas'), extrair(NS, 'C_linhasEstornadas')));
    t('C_parcelasDeUmaVez é idêntica à do Nossa Semente', () => assert.equal(extrair(IDX, 'C_parcelasDeUmaVez'), extrair(NS, 'C_parcelasDeUmaVez')));
  }
}

// ── várias parcelas de uma vez ──
const ml = n => L('EC MERCADOLIVRE parcela ' + n + '/4', 282.25, n, 4, '2026-11-08');
t('Caixa: 1/4…4/4 na mesma fatura + estorno cheio = UMA série, já terminada, nada projetado', () => {
  const s = montar([F('2026-12', [ml(1), ml(2), ml(3), ml(4), { descricao: 'ESTORNO EC MERCADOLIVRE', valor: -1129, dataCompra: '2026-11-20' }])]);
  assert.equal(s.length, 1); assert.equal(s[0].parcelaAtual, 4); assert.equal(s[0].ativo, false); assert.deepEqual(projetado(s), {});
});
t('1/4 e 2/4 juntas: uma série na 2/4; 3/4 e 4/4 vêm nos dois meses seguintes', () => {
  const s = montar([F('2026-12', [ml(1), ml(2)])]);
  assert.equal(s.length, 1); assert.equal(s[0].parcelaAtual, 2); assert.equal(s[0].mesInicio, '2026-11');
  assert.deepEqual(projetado(s), { '2027-01': 282.25, '2027-02': 282.25 });
  const depois = montar([F('2026-12', [ml(1), ml(2)]), F('2027-01', [{ ...ml(3) }])]);
  assert.equal(depois.length, 1, 'a 3/4 de janeiro continua a MESMA série'); assert.equal(depois[0].parcelaAtual, 3);
});
t('reimportar a mesma fatura não muda nada (ids estáveis)', () => {
  const f = [F('2026-12', [ml(1), ml(2), ml(3), ml(4)])];
  assert.deepEqual(montar(f).map(s => s.id), montar(f).map(s => s.id));
});
t('duas compras iguais em datas diferentes continuam duas séries', () => {
  const s = montar([F('2026-12', [L('MP RCKAUDIO 1/2', 169.27, 1, 2, '2026-11-03'), L('MP RCKAUDIO 1/2', 169.27, 1, 2, '2026-11-17')])]);
  assert.equal(s.length, 2);
});
t('compra em andamento (2/4 já vinha de antes) + compra nova 1/4 igual: não junta', () => {
  const s = montar([F('2026-11', [ml(1)]), F('2026-12', [ml(2), { ...ml(1) }])]);
  assert.equal(s.length, 2, 'a 2/4 continua a série de novembro; a 1/4 de dezembro é compra nova');
});

// ── centavos da 1ª parcela ──
t('OFX num mês, banco no outro, 1ª parcela com centavos a mais: UMA série', () => {
  const s = montar([F('2026-10', [L('LOJA MUNDO GEEK (Parcela 01 de 06)', 213.36, 1, 6, '2026-09-25')], 'in'), F('2026-11', [L('loja mundo geek sao paulo bra', 213.31, 2, 6, '2026-10-25')], 'in'),
    F('2026-12', [L('loja mundo geek sao paulo bra', 213.31, 3, 6, '2026-11-24')], 'in')]);
  assert.equal(s.length, 1); assert.equal(s[0].parcelaAtual, 3); assert.equal(s[0].valorParcela, 213.31);
});
t('no miolo a tolerância segue de 2 centavos (5 centavos de diferença = outra compra)', () => {
  const s = montar([F('2026-10', [L('LOJA 2/6', 100, 2, 6, '2026-09-01')], 'in'), F('2026-11', [L('loja bra', 100.05, 3, 6, '2026-10-01')], 'in')]);
  assert.equal(s.length, 2);
});

// ── estorno do valor da parcela ──
const shopee = [L('Shopee*Shopee prateleira Studio 1/2', 137.1, 1, 2, '2026-11-29'), L('Shopee*Afccomercialltd 1/2', 137.1, 1, 2, '2026-11-29'), { descricao: 'Estorno de compra', valor: -137.1, dataCompra: '2026-12-01' }];
t('duas cobranças iguais + estorno do valor da parcela: uma série fica, a outra é cancelada', () => {
  const s = montar([F('2026-12', shopee, 'nu')]);
  assert.equal(s.length, 2); assert.equal(s.filter(x => x.ativo).length, 1); assert.equal(s.filter(x => x.estornada).length, 1);
  assert.deepEqual(projetado(s), { '2027-01': 137.1 });
});
t('a fatura mais nova decide: parcela que volta sem estorno reativa a série', () => {
  const s = montar([F('2026-12', [L('Loja 1/3', 50, 1, 3, '2026-11-29'), { descricao: 'Estorno de compra', valor: -50, dataCompra: '2026-12-01' }], 'nu'), F('2027-01', [L('Loja 2/3', 50, 2, 3, '2026-11-29')], 'nu')]);
  assert.equal(s.length, 1); assert.equal(s[0].ativo, true); assert.equal('estornada' in s[0], false);
});
t('sem estorno, nenhuma série ganha o campo "estornada" (os documentos gravados não mudam à toa)', () => {
  assert.ok(montar([F('2026-12', [ml(1)]), F('2026-12', [L('Outra 1/2', 10, 1, 2, '2026-11-01')], 'nu')]).every(s => !('estornada' in s)));
});

// ── prévia do ciclo aberto (Open Finance) ──
{
  const api = new Function('amb', `
    let P_meses = {}; const CATS_P = {}; const window = {};
    function P_salvarStorage(){} function C_liveCartoes(){ return []; } function C_parcelasDaPrevia(){ return []; }
    function C_ymToWen(ym){ return ym; } function C_ymFromWen(k){ return k; }
    let C_faturas = [], C_parcelamentos = [];
    ${['C_norm', 'C_descSemParc', 'C_chaveDescricaoParcela', 'C_linhasEstornadas', 'C_parcelasDeUmaVez', 'C_temFaturaReal'].map(n => extrair(IDX, n)).join('\n')}
    ${OF}
    return { OF_itensPrevistos, abrir: (cid, ab) => { OF_abertas[cid] = ab; } };
  `)({});
  const porMes = itens => itens.reduce((m, it) => (m[it.mes] = Math.round(((m[it.mes] || 0) + it.valor) * 100) / 100, m), {});
  const compras = lista => lista.map((l, i) => ({ fitid: 'k' + i, data: l.dataCompra, descricao: l.descricao, valor: l.valor, parcela: l.parcela || null }));
  t('ciclo aberto: Shopee cobrada duas vezes + estorno → dezembro 137,10 e janeiro 137,10', () => {
    const cs = compras(shopee); api.abrir('nu', { mes: '2026-12', compras: cs, cats: { k0: 'outros', k1: 'outros' } });
    const m = porMes(api.OF_itensPrevistos('nu'));
    assert.equal(m['2026-12'], 137.1); assert.equal(m['2027-01'], 137.1);
  });
  t('ciclo aberto: 1/4…4/4 de uma vez + estorno cheio → zera no mês e não projeta nada', () => {
    const cs = compras([ml(1), ml(2), ml(3), ml(4), { descricao: 'Estorno EC MERCADOLIVRE', valor: -1129, dataCompra: '2026-11-20' }]);
    api.abrir('cx', { mes: '2026-12', compras: cs, cats: { k0: 'outros', k1: 'outros', k2: 'outros', k3: 'outros' } });
    const m = porMes(api.OF_itensPrevistos('cx'));
    assert.equal(m['2026-12'], 0); assert.equal(m['2027-01'], undefined); assert.equal(m['2027-03'], undefined);
  });
  t('ciclo aberto: compra parcelada comum continua projetando todas as parcelas', () => {
    api.abrir('nu', { mes: '2026-12', compras: compras([L('Giftex 1/3', 104.98, 1, 3, '2026-12-04')]), cats: { k0: 'outros' } });
    assert.deepEqual(porMes(api.OF_itensPrevistos('nu')), { '2026-12': 104.98, '2027-01': 104.98, '2027-02': 104.98 });
  });
}
console.log('\n' + ok + ' testes passaram (série do cartão espelhada do NS) ✅');
