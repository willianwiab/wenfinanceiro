// ═════════════════════════════════════════════════════════════════
// 🧩 CONCILIAR (aba 📄 Extrato bancário em Contas) — PORTE do Nossa Semente (XB_cn*, 16/12/2026).
// Tela lado a lado: à esquerda o extrato do banco (com palpite e "conciliar"), à direita as contas a pagar
// (busca, mês, filtro). Toque no banco e depois na conta = liga NA HORA.
//
// MOTOR (abaixo, até "FIM DO MOTOR"): CÓPIA LITERAL do app.html do NS — test/xbcn-paridade.test.mjs prova.
// Usa C_normalizar / C_similaridade / CE_dias do js/concil.js (mesmo código do NS).
//
// Adaptado ao WEN (regras do WEN):
//  • Receber: entrada do banco liga a recebimento em aberto pelo CONC_conciliar (o mesmo da tela antiga) — autorizado pelo Will em 17/12/2026.
//  • Conta a pagar mantém o valor dela (o NS troca pelo valor do banco); pagamento menor = parcial.
//  • Gravação = a do WEN que já roda: conta em aberto → CONC_conciliar; baixa sem par → OF_ligarMov
//    (mover de banco igual ao OF_moverELigar); desfazer → OF_desligar / CONC_desfazer.
//  • Memória = os vínculos já gravados (CONC_LINKS: descrição do banco → nome da conta). Cada Sim ensina sozinho.
// ═════════════════════════════════════════════════════════════════
const XB_CN_PREFIXOS = ['transferencia enviada pelo pix', 'transferencia recebida pelo pix', 'transferencia enviada', 'transferencia recebida',
  'pix enviado', 'pix recebido', 'pagamento efetuado', 'pagamento de boleto', 'pagamento boleto', 'pagamento de titulo', 'pagamento de conta',
  'pagamento conta', 'pagamento de fatura', 'pagto boleto', 'pag boleto', 'pag titulo', 'debito automatico', 'deb automatico', 'deb aut',
  'debito em conta', 'compra no debito', 'compra debito', 'transferencia', 'pagamento', 'boleto', 'pagto', 'transf', 'pix', 'ted', 'doc', 'cp'];
const XB_CN_STOP = new Set(['de', 'da', 'do', 'das', 'dos', 'me', 'ltda', 'eireli', 'cia', 'com', 'para', 'pelo', 'pela', 'epp', 'the']);
function XB_cnTokens(s) { return [...new Set(String(s || '').split(' ').filter(w => w.length >= 3 && !XB_CN_STOP.has(w)))]; }
// Quem recebeu / quem mandou: "Transferência enviada pelo Pix|EVANDRO CRESTANI" → "evandro crestani".
function XB_cnContraparte(desc) {
  const bruto = String(desc || '');
  const parte = bruto.includes('|') ? (bruto.split('|').filter(x => x.trim()).pop() || bruto) : bruto;
  let s = C_normalizar(parte);
  for (let mudou = true; mudou;) {
    mudou = false;
    for (const p of XB_CN_PREFIXOS) {
      if (s === p) { s = ''; break; }
      if (s.startsWith(p + ' ')) { s = s.slice(p.length + 1).trim(); mudou = true; break; }
    }
  }
  return s;
}
// Memória: contraparte → nomes de conta já ligados a ela (com contagem). Só ligações 1→1 (rateio tem vários nomes).
function XB_cnMemoria(conciliacoes, regras) {
  const mem = new Map();
  const add = (desc, nome, n) => {
    const k = XB_cnContraparte(desc), nn = C_normalizar(nome || '');
    if (!k || !nn || !XB_cnTokens(k).length) return;
    if (!mem.has(k)) mem.set(k, new Map());
    const nomes = mem.get(k), r = nomes.get(nn) || { nome, n: 0 };
    r.n += n || 1; nomes.set(nn, r);
  };
  (conciliacoes || []).forEach(c => {
    if (!c || c.status !== 'conciliado' || !c.memo) return;
    const vs = (c.vinculos && c.vinculos.length) ? c.vinculos : [{ nome: c.nomeVinculo }];
    if (vs.length === 1) add(c.memo, vs[0].nome || c.nomeVinculo, 1);
  });
  (regras || []).forEach(r => { if (r && r.descricaoNormalizada && r.nomeConta) add(r.descricaoNormalizada, r.nomeConta, 1); });
  return mem;
}
// Esta descrição do banco já foi ligada a ESTA conta? { n, forte } — forte = é a conta mais ligada a esse nome.
function XB_cnMemoriaDe(mem, desc, nome) {
  const k = XB_cnContraparte(desc), tk = XB_cnTokens(k), nn = C_normalizar(nome || '');
  if (!mem || !tk.length || !nn) return null;
  let melhor = null;
  mem.forEach((nomes, chave) => {
    const tc = XB_cnTokens(chave); if (!tc.length) return;
    const bate = chave === k || tc.every(t => tk.includes(t)) || tk.every(t => tc.includes(t)) || C_similaridade(chave, k) >= 0.85;
    if (!bate) return;
    const reg = nomes.get(nn); if (!reg) return;
    const total = [...nomes.values()].reduce((a, x) => a + x.n, 0);
    if (!melhor || reg.n > melhor.n) melhor = { n: reg.n, forte: reg.n * 2 >= total };
  });
  return melhor;
}
// Quem cobra cada tipo de conta: no banco aparece a empresa ("ELETROPAULO"), no app o que ela é ("Energia").
const XB_CN_SINONIMOS = [
  { rot: 'conta de luz', conta: ['energia', 'luz', 'eletrica', 'eletricidade'], banco: ['eletropaulo', 'enel', 'cpfl', 'light', 'cemig', 'copel', 'celesc', 'coelba', 'celpe', 'cosern', 'equatorial', 'energisa', 'elektro', 'neoenergia', 'edp'] },
  { rot: 'conta de água', conta: ['agua', 'saneamento', 'esgoto'], banco: ['sabesp', 'sanepar', 'copasa', 'cedae', 'embasa', 'compesa', 'caesb', 'corsan', 'saneago', 'casan', 'cagece', 'aguas'] },
  { rot: 'conta de gás', conta: ['gas'], banco: ['comgas', 'naturgy', 'ultragaz', 'liquigas', 'supergasbras', 'copagaz'] },
  { rot: 'telefone/internet', conta: ['telefone', 'celular', 'internet', 'vivo', 'claro', 'tim', 'net', 'fibra', 'banda', 'movel'], banco: ['telefonica', 'vivo', 'claro', 'tim', 'net', 'sky', 'algar', 'nextel'] },
  { rot: 'condomínio', conta: ['condominio'], banco: ['condominio', 'residencial', 'edificio', 'cond'] },
  { rot: 'plano de saúde', conta: ['saude', 'medica', 'medico', 'convenio', 'plano'], banco: ['unimed', 'amil', 'sulamerica', 'hapvida', 'notredame', 'intermedica', 'prevent', 'golden', 'seguros'] }
];
// O nome da conta aparece na descrição do banco? ("Eliana" em "Pix|Eliana Stangari", "ARAMAÇAN" em "CLUBE ATLETICO ARAMACAN")
function XB_cnNome(desc, nome) {
  const td = XB_cnTokens(C_normalizar(String(desc || '').replace(/\|/g, ' '))), tn = XB_cnTokens(C_normalizar(nome || ''));
  if (!tn.length || !td.length) return { pts: 0 };
  const igual = (t, w) => w === t || (t.length >= 5 && w.length >= 5 && C_similaridade(t, w) >= 0.8);
  const achou = tn.filter(t => td.some(w => igual(t, w)));
  if (achou.length === tn.length) return { pts: 30, txt: 'nome bate' };
  if (achou.some(t => t.length >= 4)) return { pts: 18, txt: 'nome aparece no banco' };
  for (const g of XB_CN_SINONIMOS) {
    const emp = td.find(w => g.banco.includes(w));
    if (emp && tn.some(t => g.conta.includes(t))) return { pts: 25, txt: `"${emp}" é ${g.rot}` };
  }
  return { pts: 0 };
}
// Pontua um par movimento do banco × conta. it = { desc, valor (com sinal), data }; c = { nome, valor (o que falta), data, semValor }.
// nivel: 'certa' (entra no "confirmar as certas"), 'provavel' (pergunta) ou '' (não sugere).
function XB_cnPontuar(it, c, mem, viaIA) {
  const abs = Math.abs(Number(it.valor) || 0), v = Math.abs(Number(c.valor) || 0), motivos = [];
  let pts = 0;
  const memo = XB_cnMemoriaDe(mem, it.desc, c.nome);
  if (memo) { pts += memo.forte ? 55 : 30; motivos.push('🧠 você já ligou assim antes' + (memo.n > 1 ? ' (' + memo.n + 'x)' : '')); }
  const nm = XB_cnNome(it.desc, c.nome);
  if (nm.pts) { pts += nm.pts; motivos.push(nm.txt); }
  const temNome = !!memo || nm.pts >= 18;
  if (c.semValor) { motivos.push('conta sem valor: fica com o do banco'); if (temNome) pts += 20; }   // luz/gás variáveis: o nome basta
  else {
    const dv = Math.abs(abs - v);
    if (dv < 0.02) { pts += 35; motivos.push('valor igual'); }
    else if (v && dv / v <= 0.03) { pts += 22; motivos.push('valor quase igual'); }
    else if (v && dv / v <= 0.2) { pts += temNome ? 15 : 10; motivos.push('valor parecido'); }
    else if (temNome) motivos.push('o valor mudou');
    else pts -= 20;
  }
  const dd = CE_dias(it.data, c.data);
  if (dd <= 3) { pts += 12; motivos.push('mesma data'); } else if (dd <= 10) { pts += 7; motivos.push('data perto'); } else if (dd <= 25) pts += 2; else if (dd > 40) pts -= 10;
  // compra no débito quase nunca é conta: sem nome nem memória, valor igual sozinho não vira palpite
  if (!temNome && /^compra\b/.test(C_normalizar(it.desc))) pts -= 15;
  if (viaIA) { pts += 35; motivos.push('✨ a SophIA acha que é esta'); }
  let nivel = (pts >= 70 && temNome) ? 'certa' : pts >= 45 ? 'provavel' : '';
  if (viaIA && !nivel) nivel = 'provavel';
  return { pts, nivel, motivos };
}
// Junta tudo: cada movimento recebe o melhor palpite, e uma conta só serve a UM movimento (o de palpite mais forte).
// `escolhas` = conta que a pessoa escolheu em "Outra conta" (vale sobre qualquer palpite).
function XB_cnCombinar(itens, cands, mem, ia, escolhas) {
  ia = ia || {}; escolhas = escolhas || {};
  const sentido = (it, c) => it.valor < 0 ? (c.tipo === 'pagar' || (c.tipo === 'baixa' && c.sinal < 0)) : (c.tipo === 'receber' || (c.tipo === 'baixa' && c.sinal > 0));
  const ranks = (itens || []).map(it => ({ it, rank: (cands || []).filter(c => sentido(it, c)).map(c => ({ c, ...XB_cnPontuar(it, c, mem, ia[it.chave] === c.chave) })).sort((a, b) => b.pts - a.pts) }));
  const usadas = new Set(), out = new Map();
  ranks.forEach(({ it, rank }) => { const k = escolhas[it.chave], r = k && rank.find(x => x.c.chave === k); if (r && !usadas.has(k)) { usadas.add(k); out.set(it.chave, { ...r, nivel: 'escolhida' }); } });
  const pares = [];
  ranks.forEach(({ it, rank }) => { if (!out.has(it.chave)) rank.filter(x => x.nivel).forEach(x => pares.push({ it, x })); });
  pares.sort((a, b) => b.x.pts - a.x.pts);
  pares.forEach(({ it, x }) => { if (out.has(it.chave) || usadas.has(x.c.chave)) return; usadas.add(x.c.chave); out.set(it.chave, x); });
  const lista = [], semPalpite = [];
  ranks.forEach(({ it, rank }) => {
    const s = out.get(it.chave);
    if (!s) { semPalpite.push({ item: it, rank }); return; }
    // dúvida = outra conta DIFERENTE quase tão boa. Duas baixas já feitas da mesma conta (meses diferentes) não são dúvida:
    // fica a de data mais perto.
    const mesmaBaixa = x => x.c.tipo === 'baixa' && s.c.tipo === 'baixa' && C_normalizar(x.c.nome) === C_normalizar(s.c.nome);
    const seg = rank.find(x => x.c.chave !== s.c.chave && !mesmaBaixa(x));
    const ambiguo = s.nivel !== 'escolhida' && !!seg && !!seg.nivel && (s.pts - seg.pts) < 10;
    lista.push({ item: it, sug: s.c, pts: s.pts, nivel: (s.nivel === 'certa' && ambiguo) ? 'provavel' : s.nivel, motivos: s.motivos, ambiguo, rank });
  });
  const ordem = n => n === 'certa' ? 0 : n === 'escolhida' ? 1 : 2;
  lista.sort((a, b) => ordem(a.nivel) - ordem(b.nivel) || String(b.item.data).localeCompare(String(a.item.data)));
  semPalpite.sort((a, b) => String(b.item.data).localeCompare(String(a.item.data)));
  return { lista, semPalpite };
}
function XB_cnMesMais(mes, n) { const [a, m] = mes.split('-').map(Number), d = new Date(a, m - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
// ═══ FIM DO MOTOR ═══

// ── dados (WEN) ──
const XB_CN_NAO_KEY = 'wen_xb_naoconta';
function XB_cnNaoE() { try { return new Set(JSON.parse(localStorage.getItem(XB_CN_NAO_KEY) || '[]')); } catch (e) { return new Set(); } }
function XB_cnNaoSalvar(s) { try { localStorage.setItem(XB_CN_NAO_KEY, JSON.stringify([...s].slice(-500))); } catch (e) {} }
function XB_cnSeguro(s) { return String(s == null ? '' : s).replace(/[^A-Za-z0-9_-]/g, '_'); }
function XB_cnHoje() { return BC_hoje(); }
function XB_cnDesde() { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 2); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01'; }
function XB_cnDescLimpa(d) { return String(d || '').replace(/^📥\s*/, ''); }
// Movimentos do extrato ainda soltos nesta conta (importados, sem ligação, não passagem, não ajuste da ligação).
function XB_cnItens(contaId, desde, cix) {
  const hoje = XB_cnHoje(), nao = XB_cnNaoE();
  return (BC_MOVS || []).filter(e => e.contaId === contaId && OF_extratoLivre(e, cix) && !(typeof OF_mpDoMov === 'function' && OF_mpDoMov(e))
      && String(e.data || '') >= desde && String(e.data || '') <= hoje && !String(e.id).startsWith('mov_ligdif_'))
    .map(e => ({ chave: XB_cnSeguro(e.id), movId: e.id, contaId, desc: XB_cnDescLimpa(e.descricao), valor: BC_movContrib(e), data: e.data, categoria: e.categoria || '' }))
    .filter(x => !nao.has(x.chave) && Math.abs(x.valor) >= 0.01);
}
// Contas a pagar em aberto (1 mês antes do início até o mês que vem) desta conta ou sem conta, e baixas sem par no banco.
function XB_cnCandidatos(contaId, desde, cix) {
  const out = [], mesMin = XB_cnMesMais(String(desde).slice(0, 7), -1), mesMax = XB_cnMesMais(XB_cnHoje().slice(0, 7), 1);
  try {
    CONC_pagarAbertos().forEach(c => {
      const mes = CX_mesNS(c.mes), cf = c.r && c.r.contaBancariaId;
      if (!mes || mes < mesMin || mes > mesMax || (cf && cf !== contaId) || CONC_lancLinkado('pagar', c.id, c.mes)) return;
      out.push({ chave: 'pagar_' + XB_cnSeguro(c.id) + '_' + mes.replace('-', ''), tipo: 'pagar', id: c.id, mes, mesWEN: c.mes, nome: c.nome || '', valor: c.valor, semValor: false, data: c.iso || (mes + '-01') });
    });
  } catch (e) {}
  try {
    CONC_receberAbertos().forEach(c => {
      const mes = CX_mesNS(c.mes) || String(c.iso || '').slice(0, 7), cf = c.r && c.r.contaBancariaId;
      if (!mes || mes < mesMin || mes > mesMax || (cf && cf !== contaId) || CONC_lancLinkado('receber', c.id)) return;
      out.push({ chave: 'receber_' + XB_cnSeguro(c.id), tipo: 'receber', id: c.id, mes, nome: c.nome || '', valor: c.valor, semValor: false, data: c.iso || (mes + '-01') });
    });
  } catch (e) {}
  try {
    (BC_MOVS || []).forEach(m => {
      if (m.estornada || m.origemTipo !== 'pagar' || String(m.data || '') < desde || OF_estado(m, cix) !== 'sempar') return;
      const v = BC_movContrib(m); if (Math.abs(v) < 0.01) return;
      out.push({ chave: 'baixa_' + XB_cnSeguro(m.id), tipo: 'baixa', id: m.id, nome: m.descricao || '', valor: Math.abs(v), sinal: Math.sign(v), data: m.data, outraConta: m.contaId !== contaId ? m.contaId : null });
    });
  } catch (e) {}
  return out;
}
// Memória no formato do NS ({ status, memo, nomeVinculo }) a partir dos vínculos do WEN.
function XB_cnConcWEN() {
  return Object.values(typeof CONC_LINKS !== 'undefined' ? (CONC_LINKS || {}) : {}).map(x => {
    if (!x || !x.movId || (x.tipo !== 'pagar' && x.tipo !== 'receber')) return null;
    const mv = (BC_MOVS || []).find(m => m.id === x.movId);
    return mv ? { status: 'conciliado', memo: XB_cnDescLimpa(mv.descricao), nomeVinculo: x.label || '' } : null;
  }).filter(Boolean);
}
function XB_cnMesTxt(c) { const mes = c.mes || c.mesRef; if (!mes) return ''; const [a, m] = mes.split('-').map(Number); return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') + '/' + String(a).slice(2); }
function XB_cnLabelMes(mes) { const [a, m] = mes.split('-').map(Number); return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }); }
function XB_cnNomeBanco(id) { const c = BC_CONTAS[id]; return c ? ((c.banco || '') + (c.nome ? ' · ' + c.nome : '')) : 'outra conta'; }

// ── gravação (a do WEN) ──
async function XB_cnAplicar(it, c) {
  const chave = 'conc_' + it.movId, abs = Math.round(Math.abs(it.valor) * 100) / 100;
  if (CONC_LINKS[chave]) throw new Error('esse movimento do banco já está ligado');
  if (c.tipo === 'pagar') {
    await CONC_conciliar(it.movId, 'pagar|' + c.id + '|' + c.mesWEN, abs < c.valor - 0.02 ? abs : undefined);
    if (!CONC_LINKS[chave]) throw new Error('não consegui conciliar');
    return c.nome;
  }
  if (c.tipo === 'receber') {
    if (it.valor < 0) throw new Error('saída do banco não liga com recebimento');
    await CONC_conciliar(it.movId, 'receber|' + c.id, abs < c.valor - 0.02 ? abs : undefined);
    if (!CONC_LINKS[chave]) throw new Error('não consegui conciliar');
    return c.nome;
  }
  if (c.tipo === 'baixa') {
    const m = (BC_MOVS || []).find(x => x.id === c.id); if (!m || m.estornada) throw new Error('a baixa mudou: atualize a tela');
    let bid = m.id;
    if (m.contaId !== it.contaId) {   // marcada em outro banco: passa para o banco de onde saiu (igual ao OF_moverELigar)
      const a = OF_achaPagar(m.origemId, OF_mesDaBaixa(m)); if (!a) throw new Error('não achei a conta a pagar dessa baixa');
      a.r.contaBancariaId = it.contaId; P_salvarStorage(); bid = BC_syncMovPagar(a.r, a.mes) || m.id;
    }
    const ok = await OF_ligarMov(bid, it.movId, { semConfirmar: true, semRender: true });
    if (!ok) throw new Error('não consegui ligar');
    return c.nome;
  }
  throw new Error('tipo de conta não suportado');
}
function XB_cnPosGravar() {
  try { BC_renderPainel(); } catch (e) {}
  try { if (typeof subPAtivo !== 'undefined' && subPAtivo === 'p-contas') renderTabelaP(); } catch (e) {}
  XB_render();
}

// ── estado e ações da tela ──
let XB_conta = '', XB_aplicando = false, XB_cnTudoPerg = false, XB_cnFeitas = [];
let XB_cnSelE = '', XB_cnBuscaD = '', XB_cnMesD = '', XB_cnFiltroD = 'aconciliar', XB_cnFiltroE = 'ligar';
let XB_cnUltimo = { lista: [], semPalpite: [], cands: [] };
function XB_cnAchar(chave) { if (!chave) return null; return XB_cnUltimo.lista.find(x => x.item.chave === chave) || XB_cnUltimo.semPalpite.find(x => x.item.chave === chave) || null; }
window.CF_aba = function (aba, btn) {
  const alvo = document.getElementById('cfAba' + aba); if (!alvo) return;
  document.querySelectorAll('#page-contas .cf-sub').forEach(p => { p.style.display = 'none'; });
  alvo.style.display = '';
  document.querySelectorAll('#cfAbas button').forEach(b => b.classList.toggle('active', btn ? b === btn : b.dataset.cfAba === aba));
  if (aba === 'Extrato') XB_render();
};
window.XB_escolherConta = function (id) { XB_conta = id; XB_cnSelE = ''; XB_render(); };
window.XB_cnPickE = function (chave) { XB_cnSelE = XB_cnSelE === chave ? '' : chave; const s = XB_cnAchar(XB_cnSelE); if (s) XB_cnMesD = String((s.sug && s.sug.mes) || s.item.data).slice(0, 7); XB_render(); };
window.XB_cnSetBusca = function (v) { XB_cnBuscaD = String(v || ''); XB_render(); const el = document.getElementById('xbCnBusca'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } };
window.XB_cnSetMes = function (d) { XB_cnMesD = XB_cnMesMais(XB_cnMesD || XB_cnHoje().slice(0, 7), d); XB_render(); };
window.XB_cnSetFiltroD = function (f) { XB_cnFiltroD = f; XB_render(); };
window.XB_cnSetFiltroE = function (f) { XB_cnFiltroE = f; XB_cnSelE = ''; XB_render(); };
window.XB_cnNao = function (chave) { const s = XB_cnNaoE(); s.add(chave); XB_cnNaoSalvar(s); if (XB_cnSelE === chave) XB_cnSelE = ''; XB_render(); };
window.XB_cnMostrarNao = function () { XB_cnNaoSalvar(new Set()); XB_render(); };
window.XB_cnCancelarTudo = function () { XB_cnTudoPerg = false; XB_render(); };
window.XB_cnMudarCat = async function (movId, cat) {
  const m = (BC_MOVS || []).find(x => x.id === movId); if (!m) return;
  try { m.categoria = cat || null; await BC_fbUpsert(BC_COL_MOV, m.id, m); toast('Categoria atualizada 💚'); XB_render(); }
  catch (e) { toast('Não consegui trocar a categoria.', '#ef4444'); }
};
async function XB_cnUm(it, c) {
  const nome = await XB_cnAplicar(it, c);
  XB_cnFeitas.unshift({ chave: 'conc_' + it.movId, txt: it.desc + ' → ' + nome });
  return nome;
}
window.XB_cnSim = async function (itemChave) {
  if (XB_aplicando) return;
  const s = XB_cnUltimo.lista.find(x => x.item.chave === itemChave); if (!s) return;
  XB_aplicando = true;
  try { const nome = await XB_cnUm(s.item, s.sug); XB_cnSelE = ''; toast('Conciliado: ' + nome + ' 💚'); }
  catch (e) { toast('Não consegui conciliar: ' + (e.message || e), '#ef4444'); }
  finally { XB_aplicando = false; XB_cnPosGravar(); }
};
window.XB_cnPickD = async function (candChave) {
  if (XB_aplicando) return;
  const s = XB_cnAchar(XB_cnSelE); if (!s) return toast('Toque primeiro num movimento do banco, à esquerda.');
  const c = XB_cnUltimo.cands.find(x => x.chave === candChave); if (!c) return;
  const ent = s.item.valor >= 0, cEnt = c.tipo === 'receber' || (c.tipo === 'baixa' && c.sinal > 0);
  if (ent !== cEnt) return toast(ent ? 'Entrada do banco só liga com conta a receber.' : 'Saída do banco só liga com conta a pagar.', '#ef4444');
  XB_aplicando = true;
  try { const nome = await XB_cnUm(s.item, c); XB_cnSelE = ''; toast('Conciliado: ' + nome + ' 💚'); }
  catch (e) { toast('Não consegui conciliar: ' + (e.message || e), '#ef4444'); }
  finally { XB_aplicando = false; XB_cnPosGravar(); }
};
window.XB_cnConfirmarCertas = async function () {
  if (XB_aplicando) return;
  const certas = XB_cnUltimo.lista.filter(x => x.nivel === 'certa'); if (!certas.length) return;
  if (!XB_cnTudoPerg) { XB_cnTudoPerg = true; XB_render(); return; }   // 2º toque confirma
  XB_cnTudoPerg = false; XB_aplicando = true;
  let n = 0; const erros = [];
  try { for (const s of certas) { try { await XB_cnUm(s.item, s.sug); n++; } catch (e) { erros.push((s.sug.nome || '') + ': ' + (e.message || e)); } } }
  finally { XB_aplicando = false; }
  toast(n + (n === 1 ? ' conciliada' : ' conciliadas') + ' 💚' + (erros.length ? ' · ' + erros.length + ' não deu (' + erros[0] + ')' : ''), erros.length ? '#ef4444' : undefined);
  XB_cnPosGravar();
};
window.XB_cnDesfazer = async function (chave) {
  if (XB_aplicando) return;
  const x = CONC_LINKS[chave]; if (!x || (x.tipo !== 'pagar' && x.tipo !== 'receber')) return;
  XB_aplicando = true;
  try { if (x.ligadoExtrato) await OF_desligar(chave, { semConfirmar: true }); else await CONC_desfazer(chave); }
  finally { XB_aplicando = false; }
  XB_cnFeitas = XB_cnFeitas.filter(f => CONC_LINKS[f.chave]);
  XB_cnPosGravar();
};

// ── tela ──
function XB_cnOptsCat(it) {
  const lista = it.valor >= 0 ? (typeof CX_catsReceita === 'function' ? CX_catsReceita() : []) : (typeof CX_catsDespesa === 'function' ? CX_catsDespesa() : []);
  return `<option value="">🔴 Sem categoria</option>` + lista.map(c => `<option value="${C_esc(c.id)}" ${it.categoria === c.id ? 'selected' : ''}>${C_esc(c.label)}</option>`).join('');
}
function XB_cnHtml(contaId) {
  const cix = BC_concilIndice();
  const desde = XB_cnDesde();
  const itens = XB_cnItens(contaId, desde, cix), cands = XB_cnCandidatos(contaId, desde, cix);
  const mem = XB_cnMemoria(XB_cnConcWEN(), []);
  const { lista, semPalpite } = XB_cnCombinar(itens, cands, mem, {}, {});
  XB_cnUltimo = { lista, semPalpite, cands };
  if (XB_cnSelE && !XB_cnAchar(XB_cnSelE)) XB_cnSelE = '';
  if (!XB_cnMesD) XB_cnMesD = XB_cnHoje().slice(0, 7);
  const certas = lista.filter(s => s.nivel === 'certa'), nNao = XB_cnNaoE().size;
  const selS = XB_cnAchar(XB_cnSelE);
  const sugDe = new Map(lista.map(s => [s.sug.chave, s]));
  const btn = (rot, js, prim) => `<button class="btn ${prim ? 'btn-purple' : 'btn-outline-b'}" style="width:auto;padding:5px 12px;font-size:.8rem" onclick="${js}">${rot}</button>`;
  const pill = n => n === 'certa' ? '<span class="xbl-pill" style="background:var(--pos-bg);color:#2f7a4f">🟢 certa</span>'
    : n === 'escolhida' ? '<span class="xbl-pill" style="background:var(--accent-suave);color:var(--accent-forte)">você escolheu</span>'
      : '<span class="xbl-pill" style="background:var(--alerta-bg);color:#a86b1e">🟡 confira</span>';
  // ── ESQUERDA: extrato do banco ──
  const todosE = lista.map(s => ({ s, item: s.item })).concat(semPalpite.map(x => ({ s: null, item: x.item })))
    .sort((a, b) => String(b.item.data).localeCompare(String(a.item.data)));
  const cardE = ({ s, item: it }) => {
    const k = it.chave, sel = XB_cnSelE === k, ent = it.valor >= 0;
    let sub;
    if (s) {
      const c = s.sug, mes = XB_cnMesTxt(c);
      const nomeC = c.tipo === 'baixa' ? `${C_esc(c.nome)} <span style="opacity:.7">(já paga em ${BC_dataBR(c.data)}${c.outraConta ? ' · ' + C_esc(XB_cnNomeBanco(c.outraConta)) : ''})</span>`
        : `${C_esc(c.nome)}${mes ? ' · ' + C_esc(mes) : ''} <span style="opacity:.7">(${fmt(c.valor)})</span>`;
      sub = `${pill(s.nivel)} <span>${nomeC}</span> · <a onclick="event.stopPropagation();XB_cnSim('${k}')" style="color:#2f7a4f;cursor:pointer;font-weight:700">conciliar</a>`
        + `<div class="xbl-porque">${C_esc(s.motivos.join(' · '))}${s.ambiguo ? ' · há outra conta parecida' : ''}</div>`;
    } else if (ent) sub = '<span style="color:var(--suave)">entrada · aqui só a categoria (o Receber não é mexido)</span>';
    else sub = sel ? '<span style="color:var(--accent-forte)">agora toque na conta à direita →</span>' : '<span style="color:var(--suave)">sem palpite · toque aqui e escolha a conta à direita</span>';
    const bg = sel ? 'var(--accent-suave)' : 'var(--card2)', bd = sel ? 'var(--accent-forte)' : (s && s.nivel === 'certa' ? 'var(--pos)' : 'var(--borda)');
    return `<div onclick="XB_cnPickE('${k}')" style="cursor:pointer;background:${bg};border:1px solid ${bd};border-radius:9px;padding:5px 9px;margin-bottom:4px">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span style="font-size:.82rem;font-weight:600">${C_esc(it.desc)}</span><span style="font-size:.82rem;font-weight:700;color:${ent ? 'var(--pos)' : 'var(--neg)'};white-space:nowrap">${ent ? '+' : '−'}${fmt(Math.abs(it.valor))}</span></div>
      <div style="font-size:.71rem;margin-top:1px;line-height:1.3">${BC_dataBR(it.data)} · ${sub}</div>
      <div class="xbl-acoes" onclick="event.stopPropagation()" style="align-items:center;flex-wrap:wrap"><select style="font-size:.7rem;padding:1px 4px;max-width:170px;border-radius:6px;border:1px solid ${it.categoria ? 'var(--borda)' : '#a86b1e'}" onchange="XB_cnMudarCat('${C_jsAttr(it.movId)}', this.value)">${XB_cnOptsCat(it)}</select><a onclick="XB_cnNao('${k}')">🚫 não é conta</a></div></div>`;
  };
  const semCat = todosE.filter(x => !x.item.categoria);
  const conciliados = Object.values(CONC_LINKS || {}).map(x => { const mv = x && x.movId && (BC_MOVS || []).find(m => m.id === x.movId); return mv && mv.contaId === contaId && String(mv.data || '') >= desde ? { x, mv } : null; })
    .filter(Boolean).sort((a, b) => String(b.mv.data || '').localeCompare(String(a.mv.data || '')));
  const cardConc = ({ x, mv }) => {
    const v = Number(mv.valor) || 0, ent = mv.tipo === 'entrada';
    const desf = (x.tipo === 'pagar' || x.tipo === 'receber') ? ` · <a onclick="XB_cnDesfazer('${C_jsAttr(x.chave)}')" style="color:var(--neg);cursor:pointer">desfazer</a>` : '';
    return `<div style="background:var(--pos-bg);border:1px solid var(--pos);border-radius:9px;padding:5px 9px;margin-bottom:4px">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span style="font-size:.82rem;font-weight:600">${C_esc(XB_cnDescLimpa(mv.descricao))}</span><span style="font-size:.82rem;font-weight:700;color:${ent ? 'var(--pos)' : 'var(--neg)'};white-space:nowrap">${ent ? '+' : '−'}${fmt(Math.abs(v))}</span></div>
      <div style="font-size:.71rem;margin-top:1px;line-height:1.3">${BC_dataBR(mv.data)} · <span style="color:#2f7a4f;font-weight:700">✓ ${C_esc(x.label || '')}</span>${desf}</div></div>`;
  };
  const chipE = (id, lbl, n) => `<button class="xbl-chip ${XB_cnFiltroE === id ? 'on' : ''}" onclick="XB_cnSetFiltroE('${id}')">${lbl} (${n})</button>`;
  const filtrosE = `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${chipE('ligar', 'Para ligar', todosE.length)}${chipE('semcat', 'Sem categoria', semCat.length)}${chipE('conciliados', 'Conciliados', conciliados.length)}</div>`;
  const colE = XB_cnFiltroE === 'conciliados'
    ? (conciliados.length ? conciliados.map(cardConc).join('') : '<div style="color:var(--suave);font-size:.84rem;padding:10px">Nada conciliado nesta conta desde essa data.</div>')
    : XB_cnFiltroE === 'semcat'
      ? (semCat.length ? semCat.map(cardE).join('') : '<div style="color:var(--pos);font-size:.84rem;padding:10px">✓ Tudo categorizado.</div>')
      : (todosE.length ? todosE.map(cardE).join('') : '<div style="color:var(--pos);font-size:.84rem;padding:10px">✓ Tudo do banco já está ligado às contas.</div>');
  // ── DIREITA: contas a pagar ou a receber, conforme o movimento escolhido (busca livre OU mês) ──
  const busca = XB_cnBuscaD.trim();
  const mesDe = c => String(c.mes || c.data || '').slice(0, 7);
  const ehEnt = c => c.tipo === 'receber' || (c.tipo === 'baixa' && c.sinal > 0);
  const univ = selS ? cands.filter(c => ehEnt(c) === (selS.item.valor >= 0)) : cands;
  const nPagas = univ.filter(c => c.tipo === 'baixa').length;
  let colDItens;
  if (busca) {
    const q = C_normalizar(busca), num = parseFloat(busca.replace(/\./g, '').replace(',', '.'));
    colDItens = univ.filter(c => C_normalizar(c.nome).includes(q) || mesDe(c).includes(busca.replace('/', '-')) || (!isNaN(num) && Math.abs((Number(c.valor) || 0) - num) < 0.01));
  } else colDItens = univ.filter(c => (XB_cnFiltroD === 'pagas' ? c.tipo === 'baixa' : c.tipo !== 'baixa') && (XB_cnFiltroD === 'pagas' || mesDe(c) === XB_cnMesD));
  colDItens.sort((a, b) => String(a.data).localeCompare(String(b.data)));
  const cardD = c => {
    const sug = sugDe.get(c.chave), alvo = selS && selS.s && selS.s.sug.chave === c.chave;
    const sub = c.tipo === 'baixa'
      ? `<span style="color:#2f7a4f">✓ já ${c.sinal > 0 ? 'recebida' : 'paga'} em ${BC_dataBR(c.data)}</span> · <span style="color:var(--suave)">${c.outraConta ? '⚠ marcada em ' + C_esc(XB_cnNomeBanco(c.outraConta)) : 'falta ligar ao banco'}</span>`
      : `<span style="color:var(--suave)">vence ${BC_dataBR(c.data)}${busca ? ' · ' + C_esc(XB_cnMesTxt(c)) : ''}</span>`;
    const nota = sug ? `<div class="xbl-porque">↔ palpite para “${C_esc(String(sug.item.desc).slice(0, 40))}”</div>` : '';
    const bd = alvo ? 'var(--pos)' : selS ? 'var(--accent-forte)' : 'var(--borda)';
    return `<div onclick="XB_cnPickD('${c.chave}')" style="cursor:${selS ? 'pointer' : 'default'};background:${alvo ? 'var(--pos-bg)' : 'var(--card2)'};border:1px solid ${bd};border-radius:9px;padding:5px 9px;margin-bottom:4px">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span style="font-size:.82rem;font-weight:600">${ehEnt(c) ? '💚' : '💸'} ${C_esc(c.nome)}</span><span style="font-size:.82rem;font-weight:700;white-space:nowrap">${fmt(c.valor)}</span></div>
      <div style="font-size:.71rem;margin-top:1px;line-height:1.3">${sub}</div>${nota}</div>`;
  };
  const vazioD = busca ? 'Nenhuma conta encontrada para essa busca.' : XB_cnFiltroD === 'pagas' ? 'Nenhum pagamento marcado sem par no banco.' : 'Nenhuma conta em aberto neste mês.';
  const colD = colDItens.length ? colDItens.map(cardD).join('') : `<div style="color:var(--suave);font-size:.84rem;padding:10px">${vazioD}</div>`;
  const chip = (id, lbl) => `<button class="xbl-chip ${XB_cnFiltroD === id ? 'on' : ''}" onclick="XB_cnSetFiltroD('${id}')">${lbl}</button>`;
  const campoBusca = `<div style="display:flex;gap:6px;margin-bottom:8px"><input id="xbCnBusca" style="flex:1;font-size:.78rem;padding:5px 9px;border:1px solid var(--borda);border-radius:8px" placeholder="🔎 buscar conta (nome, valor, 12/2026)…" value="${C_esc(XB_cnBuscaD)}" onchange="XB_cnSetBusca(this.value)" onkeydown="if(event.key==='Enter'){XB_cnSetBusca(this.value)}">${busca ? btn('✕', "XB_cnSetBusca('')") : ''}</div>`;
  const navMes = (busca || XB_cnFiltroD === 'pagas') ? '' : `<div style="display:flex;align-items:center;gap:6px;margin-bottom:8px">${btn('‹', 'XB_cnSetMes(-1)')}<span style="font-weight:700;font-size:.82rem;flex:1;text-align:center">${C_esc(XB_cnLabelMes(XB_cnMesD))}</span>${btn('›', 'XB_cnSetMes(1)')}</div>`;
  const filtros = busca ? '' : `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">${chip('aconciliar', 'Em aberto')}${nPagas ? chip('pagas', `Já pagas, sem banco (${nPagas})`) : ''}</div>`;
  const tituloD = busca ? '🔎 Resultado da busca' : selS ? (selS.item.valor < 0 ? '💸 Contas a pagar' : '💚 Contas a receber') : '📋 Contas';
  const dica = selS ? `Selecionado <b>${C_esc(selS.item.desc)}</b> (${fmt(Math.abs(selS.item.valor))}). Toque na conta à direita que ${selS.item.valor < 0 ? 'ele paga' : 'ele recebe'}.`
    : `Toque num movimento do banco e depois na conta à direita. Onde já houver palpite, é só tocar em <b>conciliar</b>. Use a busca 🔎 para achar conta de outro mês.`;
  const feitas = XB_cnFeitas.filter(f => CONC_LINKS[f.chave]).slice(0, 8);
  const titulo = h => `<div style="font-weight:800;font-size:.82rem;text-transform:uppercase;letter-spacing:.03em;color:var(--suave);margin-bottom:8px">${h}</div>`;
  return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
      <div style="font-weight:800">🧩 Conciliar · ${todosE.length} do banco para ligar</div>
      <span style="display:flex;gap:6px;flex-wrap:wrap">${certas.length ? btn(XB_cnTudoPerg ? `Sim, conciliar as ${certas.length}` : `✓ Conciliar as certas (${certas.length})`, 'XB_cnConfirmarCertas()', true) + (XB_cnTudoPerg ? btn('cancelar', 'XB_cnCancelarTudo()') : '') : ''}</span>
    </div>
    <div style="background:var(--accent-suave);border:1px solid var(--accent-forte);border-radius:12px;padding:9px 12px;margin:8px 0 12px;font-size:.84rem">👆 ${dica}</div>
    <div class="xbl-grid" style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
      <div>${titulo(`📄 Extrato do banco · desde ${BC_dataBR(desde)}`)}${filtrosE}${colE}</div>
      <div>${titulo(tituloD)}${campoBusca}${navMes}${filtros}${colD}</div>
    </div>
    ${feitas.length ? `<div style="margin-top:10px"><div style="font-size:.76rem;font-weight:700;color:var(--suave)">Conciliadas agora</div>${feitas.map(f => `<div style="display:flex;justify-content:space-between;gap:8px;font-size:.8rem;margin-top:2px"><span>✓ ${C_esc(f.txt)}</span><a style="font-size:.76rem;color:var(--neg);cursor:pointer" onclick="XB_cnDesfazer('${C_jsAttr(f.chave)}')">desfazer</a></div>`).join('')}</div>` : ''}
    ${nNao ? `<a style="font-size:.76rem;margin-top:6px;display:block;color:var(--suave);cursor:pointer" onclick="XB_cnMostrarNao()">mostrar de novo os ${nNao} marcados como "não é conta"</a>` : ''}`;
}
function XB_render() {
  const el = document.getElementById('xbCard'); if (!el) return;
  const ativas = (typeof BC_contasAtivas === 'function' ? BC_contasAtivas() : Object.keys(BC_CONTAS || {}));
  if (!ativas.length) { el.innerHTML = '<div style="color:var(--suave);font-size:.86rem">Cadastre uma conta para conciliar.</div>'; return; }
  const ligada = id => typeof OF_contaBancoDe === 'function' && !!OF_contaBancoDe(id);
  if (!ativas.includes(XB_conta)) XB_conta = ativas.find(ligada) || ativas[0];
  const chipC = id => { const c = BC_CONTAS[id] || {}, on = id === XB_conta;
    return `<button style="border:1.5px solid ${on ? 'var(--accent-forte)' : 'var(--borda)'};background:${on ? 'var(--accent-suave)' : 'var(--card)'};border-radius:999px;padding:6px 12px;font-weight:700;font-size:.82rem;color:var(--texto);cursor:pointer" onclick="XB_escolherConta('${C_jsAttr(id)}')">${C_esc((c.banco ? c.banco + ' · ' : '') + (c.nome || id))}${ligada(id) ? ' 🔗' : ''}</button>`; };
  let corpo;
  try { corpo = XB_cnHtml(XB_conta); } catch (e) { console.warn('XB_cnHtml', e); corpo = '<div style="color:var(--neg)">Não consegui montar a conciliação agora.</div>'; }
  el.innerHTML = `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px">${ativas.map(chipC).join('')}</div>
    ${ligada(XB_conta) ? '' : '<div style="font-size:.8rem;color:var(--suave);margin-bottom:8px">Conta sem ligação com o banco: aparecem só os movimentos trazidos por arquivo (📥 Trazer extrato).</div>'}${corpo}`;
}
