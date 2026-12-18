// ═══════════════════════════════════════════════════════════════════════════════════════════
// CONCILIAR PELA CONTA (18/12/2026) — porte do Nossa Semente ("🟡 A conciliar" vira botão, P_conc*)
// No Pagar e no Receber, o selo "Não conciliado" vira botão: abre o que já veio do banco (extrato
// importado), com busca, e concilia na hora. Grava pelos caminhos que o WEN já tem:
//  • conta a pagar ABERTA  → CONC_conciliar (dá a baixa pelo extrato, igual ao Conciliar lado a lado);
//  • conta a pagar PAGA    → OF_ligarMov (liga a baixa ao extrato; a linha do extrato é estornada);
//  • conta a receber aberta → CONC_conciliar (o mesmo do Conciliar lado a lado — autorizado 17 e 18/12).
// Regra do Will: valor do banco diferente do da conta → PERGUNTA, e vale o do banco (só este mês, só
// no Pagar). No Receber o valor nunca é mudado aqui: banco maior que o saldo → avisa e não liga.
// ═══════════════════════════════════════════════════════════════════════════════════════════
let PB_ctx = null, PB_busca = '', PB_gravando = false, PB_todos = false, PB_aba = 'abertos';

function PB_norm(s) { return typeof CX_norm === 'function' ? CX_norm(String(s || '').replace(/^📥\s*/, '')) : String(s || '').toLowerCase(); }
// uma palavra de 4+ letras do nome da conta aparece na descrição do banco
function PB_nomeBate(nome, desc) { const d = ' ' + PB_norm(desc) + ' '; return PB_norm(nome).split(' ').filter(w => w.length >= 4).some(w => d.includes(w)); }
function PB_dias(a, b) { return typeof OF_dias === 'function' ? OF_dias(a, b) : 0; }
function PB_conta(tipo, id, mes) {
  if (tipo === 'pagar') { const r = ((typeof P_meses !== 'undefined' && P_meses[mes]) || []).find(x => x && String(x.id) === String(id)); return r ? { r, mes } : null; }
  const r = (typeof R_todosOsDados !== 'undefined' ? R_todosOsDados : []).find(x => x && String(x.id) === String(id)); return r ? { r, mes: r.mes || '' } : null;
}
function PB_pago(r) { return String(r.status || '').toUpperCase() === 'PAGO'; }
// o que o banco tem de mostrar: valor e data de referência da conta
function PB_alvo(tipo, a) {
  const r = a.r;
  if (tipo === 'pagar') {
    const pago = PB_pago(r), valor = pago ? (Number(r.valorPago) || Number(r.valor) || 0) : Math.max(0, (Number(r.valor) || 0) - (Number(r.valorPago) || 0));
    let venc = ''; try { const d = VENC_dataVenc(a.mes, r.dia); if (d) venc = d.toISOString().slice(0, 10); } catch (e) {}
    return { nome: r.nome || 'conta', valor: Math.round(valor * 100) / 100, data: (pago && r.dataPagamento) || venc, pago };
  }
  return { nome: r.cliente || r.desc || 'recebimento', valor: Math.round((Number(r.saldo) || 0) * 100) / 100, data: CONC_brToIso(r.data) || CONC_brToIso(r.vencimento), pago: false };
}
// linhas do extrato marcadas como desta conta pela importação (rateio / "Pix avulsos"), sem vínculo em banco_conciliados.
// conta fixa repete o id todo mês → no Pagar só valem as linhas até 31 dias da data da conta.
function PB_movsMarcados(tipo, a) {
  const id = String(a.r.id), alvo = PB_alvo(tipo, a);
  return (BC_MOVS || []).filter(m => m && !m.estornada && m.origemTipo === 'import' && String(tipo === 'pagar' ? m.conciliadoPagar : m.conciliadoReceber) === id
    && (tipo !== 'pagar' || !alvo.data || PB_dias(m.data, alvo.data) <= 31));
}
function PB_jaConciliada(tipo, a) { return !!(a.r.conciliadoMov || (typeof CONC_seloConciliado === 'function' && CONC_seloConciliado(tipo, a.r.id, tipo === 'pagar' ? a.mes : a.r.mes)) || PB_movsMarcados(tipo, a).length); }
// dá para conciliar por aqui? (pagar: aberta ou paga; receber: só com saldo em aberto)
// Parcial (18/12): conciliada em parte e com saldo em aberto continua clicável — o próximo pagamento concilia o resto.
function PB_resto(tipo, a) {
  if (!a) return 0;
  if (tipo === 'receber') return Number(a.r.saldo) || 0;
  return PB_pago(a.r) ? 0 : Math.max(0, (Number(a.r.valor) || 0) - (Number(a.r.valorPago) || 0));
}
function PB_clicavel(tipo, a) {
  if (!a) return false;
  if (PB_resto(tipo, a) > 0.005 && (tipo === 'receber' || (Number(a.r.valorPago) || 0) > 0.005)) return true;   // parcial: sempre dá para conciliar o resto
  if (PB_jaConciliada(tipo, a)) return false;
  if (tipo === 'receber') return (Number(a.r.saldo) || 0) > 0.005;
  return (Number(a.r.valor) || 0) > 0.005;
}
// Botão "conciliar o resto" ao lado do selo 🔗 Conciliado (conciliada em parte, saldo em aberto)
function PB_seloResto(tipo, r, mes) {
  const a = r ? { r, mes: tipo === 'pagar' ? mes : (r.mes || '') } : null;
  if (!a || PB_resto(tipo, a) <= 0.005) return '';
  return `<div style="margin-top:3px"><button type="button" onclick="PB_abrir('${tipo}','${String(r.id).replace(/'/g, "\\'")}','${String(mes || '').replace(/'/g, "\\'")}')" title="Conciliar o resto com o próximo pagamento do banco" style="font-size:.66rem;font-weight:700;background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:20px;white-space:nowrap;border:none;cursor:pointer;font-family:inherit">🏦 conciliar o resto ›</button></div>`;
}
// passagem que nunca é conta: Pix no Crédito, aplicação/resgate, entre contas. "fatura" fica — o OF_ trata todo "DEB AUT"
// como pagamento de fatura, e débito automático de conta (luz, telefone) e a própria fatura do cartão são contas a pagar.
const PB_PASSAGEM_FORA = new Set(['credito', 'caixinha', 'entre_contas']);
// linhas do extrato ainda soltas (importadas, sem ligação, não passagem, não ajuste da ligação)
function PB_movs(sinal) {
  const cix = BC_concilIndice();
  return (BC_MOVS || []).filter(e => OF_extratoLivre(e, cix) && !PB_PASSAGEM_FORA.has(typeof OF_mpDoMov === 'function' ? OF_mpDoMov(e) : null) && !String(e.id).startsWith('mov_ligdif_')
    && !/_dif$/.test(String(e.id)) && !/\(diferença da conciliação\)/.test(String(e.descricao || ''))   // sobra criada pela conciliação: não é pagamento
    && Math.sign(BC_movContrib(e)) === sinal && Math.abs(BC_movContrib(e)) >= 0.01);
}
// linhas do extrato JÁ conciliadas (com qualquer conta): marcadas pela importação, ligadas por banco_conciliados, ou
// estornadas por "ligar à baixa" (a linha some do saldo, mas é o pagamento do banco).
function PB_movsConc(sinal) {
  const cix = BC_concilIndice();
  return (BC_MOVS || []).filter(e => e && e.origemTipo === 'import' && !/_dif$/.test(String(e.id)) && !/\(diferença da conciliação\)/.test(String(e.descricao || ''))
    && (e.estornada ? /^Ligado/.test(String(e.estornoMotivo || '')) : (e.conciliadoPagar || e.conciliadoReceber || cix.match.has(String(e.id))))
    && Math.sign(e.tipo === 'entrada' ? 1 : -1) === sinal && Math.abs(Number(e.valor) || 0) >= 0.01);
}
function PB_concCom(e) {
  if (e.estornada && e.estornoMotivo) return String(e.estornoMotivo).replace(/^Ligado à baixa:\s*/, '');
  const l = Object.values(typeof CONC_LINKS !== 'undefined' ? (CONC_LINKS || {}) : {}).find(x => x && x.status === 'match' && x.movId === e.id);
  if (l && l.label) return l.label;
  if (e.conciliadoPagar) { for (const k of Object.keys(P_meses || {})) { const r = (P_meses[k] || []).find(x => x && String(x.id) === String(e.conciliadoPagar)); if (r) return r.nome || 'conta a pagar'; } return 'conta a pagar'; }
  if (e.conciliadoReceber) { const r = (R_todosOsDados || []).find(x => String(x.id) === String(e.conciliadoReceber)); return r ? (r.cliente || r.desc || 'recebimento') : 'recebimento'; }
  return 'conciliado';
}
// PURO sobre (alvo, movs): ranqueia — nome + valor até 20% ou valor idêntico é "forte" (⭐)
function PB_ranquear(alvo, movs, busca) {
  const q = PB_norm(busca), qv = parseFloat(String(busca || '').replace(/\./g, '').replace(',', '.'));
  return movs.map(e => {
    const v = Math.round(Math.abs(e.estornada ? (Number(e.valor) || 0) : BC_movContrib(e)) * 100) / 100, dif = alvo.valor > 0 ? Math.abs(v - alvo.valor) / alvo.valor : 1;
    const nome = PB_nomeBate(alvo.nome, e.descricao), igual = Math.abs(v - alvo.valor) < 0.02, dias = alvo.data ? PB_dias(e.data, alvo.data) : 0;
    return { e, v, dif, dias, nome, igual, forte: (nome && dif <= 0.2) || igual };
  }).filter(x => busca ? ((q && PB_norm(x.e.descricao).includes(q)) || (isFinite(qv) && Math.abs(x.v - qv) <= 0.5)) : (x.dias <= 45 && (PB_todos || x.nome || x.dif <= 0.2)))
    .sort((a, b) => (b.forte - a.forte) || (b.nome - a.nome) || (a.dif - b.dif) || (a.dias - b.dias)).slice(0, 40);
}
function PB_lista(tipo, a, busca, aba) {
  const sinal = tipo === 'pagar' ? -1 : 1, alvo = PB_alvo(tipo, a);
  const livres = aba === 'conciliados' ? [] : PB_movs(sinal), conc = aba === 'abertos' ? [] : PB_movsConc(sinal), ids = new Set(conc.map(e => e.id));
  // as linhas conciliadas COM ESTA conta aparecem sempre (no topo), mesmo com valor diferente (ex.: 2 Pix que somam a retirada)
  const links = Object.values(typeof CONC_LINKS !== 'undefined' ? (CONC_LINKS || {}) : {});
  const meu = e => String(tipo === 'pagar' ? e.conciliadoPagar : e.conciliadoReceber) === String(a.r.id) && (tipo !== 'pagar' || !alvo.data || PB_dias(e.data, alvo.data) <= 31)
    || links.some(l => l && l.status === 'match' && l.movId === e.id && l.tipo === tipo && String(l.id) === String(a.r.id) && (tipo !== 'pagar' || !l.mes || l.mes === a.mes));
  const meus = (busca ? [] : conc.filter(meu)).map(e => ({ e, v: Math.round(Math.abs(Number(e.valor) || 0) * 100) / 100, dif: 0, dias: 0, nome: true, igual: true, forte: false, conc: 'esta conta', meu: true }));
  const jaMeu = new Set(meus.map(x => x.e.id));
  return meus.concat(PB_ranquear(alvo, livres.filter(e => !ids.has(e.id)).concat(conc.filter(e => !jaMeu.has(e.id))), busca).map(x => ids.has(x.e.id) ? { ...x, conc: PB_concCom(x.e), forte: false } : x));
}
function PB_achei(tipo, a) {
  try { const alvo = PB_alvo(tipo, a); if (!alvo.valor) return false; return PB_ranquear(alvo, PB_movs(tipo === 'pagar' ? -1 : 1), '').some(x => x.forte && x.dias <= 31 && x.dif <= 0.2); } catch (e) { return false; }
}

// ── selo da tabela (Pagar e Receber) ──
const PB_SELO_NAO = 'font-size:.66rem;font-weight:600;background:#f1f5f9;color:#94a3b8;padding:2px 8px;border-radius:20px;white-space:nowrap';
function PB_selo(tipo, r, mes) {
  const a = r ? { r, mes: tipo === 'pagar' ? mes : (r.mes || '') } : null;
  if (a && !(typeof CONC_seloConciliado === 'function' && CONC_seloConciliado(tipo, r.id, tipo === 'pagar' ? mes : r.mes)) && !r.conciliadoMov && PB_movsMarcados(tipo, a).length)
    return `<button type="button" onclick="PB_abrir('${tipo}','${String(r.id).replace(/'/g, "\\'")}','${String(mes || '').replace(/'/g, "\\'")}')" title="Conciliado na importação do extrato — ver no banco" style="font-size:.66rem;font-weight:700;background:#dbeafe;color:#1e40af;padding:2px 8px;border-radius:20px;white-space:nowrap;border:none;cursor:pointer;font-family:inherit">🔗 Conciliado ›</button>`;
  if (!PB_clicavel(tipo, a)) return `<span style="${PB_SELO_NAO}" title="Ainda não apareceu no extrato bancário importado">Não conciliado</span>`;
  const achei = PB_achei(tipo, a), id = String(r.id).replace(/'/g, "\\'"), mk = String(mes || '').replace(/'/g, "\\'");
  return `<button type="button" onclick="PB_abrir('${tipo}','${id}','${mk}')" title="Conciliar com o banco" style="${PB_SELO_NAO};border:none;cursor:pointer;font-family:inherit;${achei ? 'background:#fef3c7;color:#92400e' : 'color:#64748b'}">Não conciliado${achei ? ' · 🏦 achei' : ''} ›</button>`;
}

// ── janela ──
function PB_esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function PB_bancoNome(id) { const c = (typeof BC_CONTAS !== 'undefined' && BC_CONTAS[id]) || null; return c ? ((c.banco || '') + (c.nome ? ' · ' + c.nome : '')) : ''; }
window.PB_abrir = function (tipo, id, mes) {
  const a = PB_conta(tipo, id, mes); if (!a) return toast('Não achei esse lançamento.', '#ef4444');
  PB_ctx = { tipo, id: String(id), mes: tipo === 'pagar' ? mes : '' }; PB_busca = ''; PB_todos = false; PB_aba = (PB_jaConciliada(tipo, a) && PB_resto(tipo, a) <= 0.005) ? 'conciliados' : 'abertos';
  let bg = document.getElementById('pbModalBg');
  if (!bg) {
    bg = document.createElement('div'); bg.id = 'pbModalBg';
    bg.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:99999;align-items:flex-start;justify-content:center;overflow:auto;padding:20px';
    bg.onclick = ev => { if (ev.target === bg) PB_fechar(); };
    document.body.appendChild(bg);
  }
  bg.style.display = 'flex'; PB_render();
};
window.PB_fechar = function () { const bg = document.getElementById('pbModalBg'); if (bg) bg.style.display = 'none'; PB_ctx = null; };
window.PB_setBusca = function (v) { PB_busca = String(v || ''); PB_render(); const i = document.getElementById('pbBusca'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } };
window.PB_setAba = function (aba) { PB_aba = aba; PB_render(); };
window.PB_verTodos = function () { PB_todos = !PB_todos; PB_render(); };
window.PB_trazerBanco = function () { PB_fechar(); if (typeof CX_abrir === 'function') CX_abrir(); };
function PB_render() {
  const bg = document.getElementById('pbModalBg'); if (!bg || !PB_ctx) return;
  const { tipo } = PB_ctx, a = PB_conta(tipo, PB_ctx.id, PB_ctx.mes); if (!a) return PB_fechar();
  const alvo = PB_alvo(tipo, a), lista = PB_lista(tipo, a, PB_busca, PB_aba), corV = tipo === 'pagar' ? '#dc2626' : '#16a34a';
  const sit = tipo === 'pagar' ? (alvo.pago ? '✅ paga' + (alvo.data ? ' em ' + BC_dataBR(alvo.data) : '') : '⏳ em aberto' + (alvo.data ? ' · vence ' + BC_dataBR(alvo.data) : '')) : '⏳ a receber' + (alvo.data ? ' · ' + BC_dataBR(alvo.data) : '');
  const css = `<style>
    #pbModalBg .pb-card{background:#fff;border-radius:18px;max-width:600px;width:100%;margin:auto;box-shadow:0 20px 50px rgba(0,0,0,.25);overflow:hidden;font-family:inherit}
    #pbModalBg .pb-topo{padding:18px 20px 14px;border-bottom:1px solid #f1f5f9}
    #pbModalBg .pb-x{background:#f1f5f9;border:none;border-radius:50%;width:32px;height:32px;cursor:pointer;font-size:1rem;color:#475569}
    #pbModalBg .pb-conta{margin-top:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:10px 14px;display:flex;justify-content:space-between;align-items:center;gap:10px}
    #pbModalBg .pb-busca{display:flex;gap:8px;margin-top:12px}
    #pbModalBg .pb-busca input{flex:1;border:1px solid #cbd5e1;border-radius:10px;padding:9px 12px;font-size:.88rem;outline:none}
    #pbModalBg .pb-busca input:focus{border-color:#16a34a}
    #pbModalBg .pb-sec{background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:0 12px;cursor:pointer;font-size:.84rem;color:#334155;white-space:nowrap}
    #pbModalBg .pb-lista{max-height:52vh;overflow:auto;padding:6px 12px 12px}
    #pbModalBg .pb-item{display:flex;align-items:center;gap:12px;padding:10px;border-radius:12px;border:1px solid transparent}
    #pbModalBg .pb-item:hover{background:#f8fafc;border-color:#e2e8f0}
    #pbModalBg .pb-item.forte{background:#f0fdf4;border-color:#bbf7d0}
    #pbModalBg .pb-desc{font-weight:600;font-size:.86rem;color:#0f172a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #pbModalBg .pb-sub{font-size:.74rem;color:#94a3b8;margin-top:2px}
    #pbModalBg .pb-dif{color:#b45309}
    #pbModalBg .pb-ok{background:#16a34a;color:#fff;border:none;border-radius:999px;padding:7px 14px;font-weight:700;font-size:.8rem;cursor:pointer;white-space:nowrap}
    #pbModalBg .pb-ok:disabled{opacity:.5;cursor:default}
    #pbModalBg .pb-abas{display:flex;gap:6px;margin-top:12px}
    #pbModalBg .pb-aba{border:1px solid #e2e8f0;background:#fff;border-radius:999px;padding:6px 12px;font-size:.8rem;cursor:pointer;color:#475569;font-family:inherit}
    #pbModalBg .pb-aba.on{background:#0f172a;color:#fff;border-color:#0f172a;font-weight:700}
    #pbModalBg .pb-conc{font-size:.74rem;font-weight:700;color:#15803d;background:#dcfce7;border-radius:999px;padding:5px 10px;white-space:nowrap;max-width:180px;overflow:hidden;text-overflow:ellipsis}
    #pbModalBg .pb-link{background:none;border:none;color:#64748b;text-decoration:underline;cursor:pointer;font-size:.8rem;padding:8px 10px}
  </style>`;
  const linha = x => `<div class="pb-item${x.forte ? ' forte' : ''}">
      <div style="flex:1;min-width:0"><div class="pb-desc">${x.forte ? '⭐ ' : ''}${PB_esc(String(x.e.descricao || '').replace(/^📥\s*/, ''))}</div>
      <div class="pb-sub">${BC_dataBR(x.e.data)} · ${PB_esc(PB_bancoNome(x.e.contaId))}${x.meu ? '' : x.igual ? ' · <span style="color:#15803d">mesmo valor</span>' : ` · <span class="pb-dif">diferença ${fmt(Math.abs(x.v - alvo.valor))}</span>`}</div></div>
      <b style="color:${corV};white-space:nowrap;font-size:.92rem">${fmt(x.v)}</b>
      ${x.conc ? `<span class="pb-conc" title="Conciliado com ${PB_esc(x.conc)}">✅ ${PB_esc(x.conc)}</span>` : `<button class="pb-ok" ${PB_gravando ? 'disabled' : ''} onclick="PB_escolher('${String(x.e.id).replace(/'/g, "\\'")}')">Conciliar</button>`}</div>`;
  const nA = PB_lista(tipo, a, PB_busca, 'abertos').length, nC = PB_lista(tipo, a, PB_busca, 'conciliados').length;
  const aba = (k, rot) => `<button class="pb-aba${PB_aba === k ? ' on' : ''}" onclick="PB_setAba('${k}')">${rot}</button>`;
  const vazio = PB_busca ? 'Nada com essa busca.' : PB_aba === 'conciliados' ? 'Nenhum pagamento do banco já conciliado perto desta conta.' : `Nenhum pagamento com valor parecido (${fmt(alvo.valor)}) até 45 dias da data da conta.<br>Busque pelo nome ou valor, ou toque em 🔄 Atualizar para trazer o extrato novo.`;
  bg.innerHTML = css + `<div class="pb-card">
    <div class="pb-topo">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><div style="font-weight:800;font-size:1.08rem">🏦 Conciliar com o banco</div><button class="pb-x" onclick="PB_fechar()">✕</button></div>
      <div class="pb-conta"><div style="min-width:0"><div style="font-weight:700">${PB_esc(alvo.nome)}</div><div class="pb-sub">${PB_esc(sit)}${tipo === 'pagar' && a.mes ? ' · ' + PB_esc(a.mes) : ''}</div></div><b style="font-size:1.05rem;white-space:nowrap">${fmt(alvo.valor)}</b></div>
      <div class="pb-abas">${aba('abertos', '⏳ Para conciliar (' + nA + ')')}${aba('conciliados', '✅ Já conciliados (' + nC + ')')}${aba('todos', 'Todos')}</div>
      <div class="pb-busca"><input id="pbBusca" placeholder="🔎 buscar no que veio do banco (nome ou valor)" value="${PB_esc(PB_busca)}" oninput="PB_setBusca(this.value)"><button class="pb-sec" title="Trazer o extrato novo do banco" onclick="PB_trazerBanco()">🔄 Atualizar</button></div>
    </div>
    <div class="pb-lista">
      <div class="pb-sub" style="padding:6px 10px">${PB_busca ? 'Resultado da busca' : PB_todos ? 'Tudo do banco até 45 dias' : 'Valor parecido ou mesmo nome'} · ⭐ = nome e valor batem</div>
      ${lista.length ? lista.map(linha).join('') : `<p style="color:#94a3b8;font-size:.86rem;margin:16px 10px;line-height:1.5">${vazio}</p>`}
      ${PB_busca ? '' : `<button class="pb-link" onclick="PB_verTodos()">${PB_todos ? 'mostrar só os parecidos' : 'mostrar tudo do banco (até 45 dias)'}</button>`}
    </div></div>`;
}

// ── gravar ──
window.PB_escolher = async function (movId) {
  if (PB_gravando || !PB_ctx) return;
  const { tipo } = PB_ctx, a = PB_conta(tipo, PB_ctx.id, PB_ctx.mes); if (!a) return;
  const e = (BC_MOVS || []).find(m => m.id === movId); if (!e) return toast('Esse movimento do banco mudou: atualize.', '#ef4444');
  const r = a.r, alvo = PB_alvo(tipo, a), v = Math.round(Math.abs(BC_movContrib(e)) * 100) / 100, desc = String(e.descricao || '').replace(/^📥\s*/, '');
  const difere = Math.abs(v - alvo.valor) >= 0.02;
  PB_gravando = true;
  try {
    if (tipo === 'receber') {
      if (v > alvo.valor + 0.02) return toast(`O banco recebeu ${fmt(v)}, mais do que falta receber (${fmt(alvo.valor)}). Ajuste o lançamento no Receber antes.`, '#ef4444');
      if (!confirm(`Conciliar "${alvo.nome}" com a entrada do banco "${desc}" de ${BC_dataBR(e.data)} (${fmt(v)})?` + (difere ? `\n\nO banco mostra ${fmt(v)} de ${fmt(alvo.valor)} em aberto: entra como recebimento parcial e o resto continua a receber.` : ''))) return;
      const ligAntes = r.conciliadoMov;
      await CONC_conciliar(movId, 'receber|' + r.id, (difere || CONC_lancLinkado('receber', r.id)) ? v : undefined);
      if (!r.conciliadoMov || r.conciliadoMov === ligAntes) return;
      PB_fechar(); try { renderTabelaR(); } catch (err) {}
      return;
    }
    if (!alvo.pago) {
      const pagoAntes = Number(r.valorPago) || 0;
      if (pagoAntes > 0.005) {   // já tem parcial: concilia só o que falta (ou um pedaço dele)
        if (v > alvo.valor + 0.02) return toast(`O banco mostra ${fmt(v)}, mais do que falta pagar (${fmt(alvo.valor)}). Use 💰 Baixar.`, '#ef4444');
        if (!confirm(`Conciliar "${alvo.nome}" com o pagamento do banco "${desc}" de ${BC_dataBR(e.data)} (${fmt(v)})?`)) return;
        await CONC_conciliar(movId, 'pagar|' + r.id + '|' + a.mes, (difere || CONC_lancLinkado('pagar', r.id, a.mes)) ? v : undefined);
      } else {
        if (!confirm(`Conciliar "${alvo.nome}" com o pagamento do banco "${desc}" de ${BC_dataBR(e.data)} (${fmt(v)})?\n\nDá a baixa da conta com este pagamento.`
          + (difere ? `\n\nVale o valor do banco: a conta deste mês passa de ${fmt(alvo.valor)} para ${fmt(v)}.` : ''))) return;
        const valorAntes = r.valor, ajAntes = r.ajusteBanco;
        if (difere) { r.ajusteBanco = { de: Number(r.valor) || 0, para: v, movId, em: new Date().toISOString() }; r.valor = v; }
        await CONC_conciliar(movId, 'pagar|' + r.id + '|' + a.mes);
        if (!r.conciliadoMov && difere) { r.valor = valorAntes; if (ajAntes) r.ajusteBanco = ajAntes; else delete r.ajusteBanco; P_salvarStorage(); return; }
        if (difere && typeof AUD_log === 'function') AUD_log('pagar', 'meses', r.nome, 'Valor do mês ajustado ao do banco', valorAntes, v);
      }
      if (r.conciliadoMov === movId) PB_fechar();
      return;
    }
    // já paga: liga a baixa ao extrato — na conta do banco de onde saiu, com o valor e a data do banco
    if (!confirm(`Conciliar "${alvo.nome}" (paga) com o pagamento do banco "${desc}" de ${BC_dataBR(e.data)} (${fmt(v)})?`
      + (difere ? `\n\nVale o valor do banco: a conta deste mês passa de ${fmt(alvo.valor)} para ${fmt(v)}.` : '')
      + (r.contaBancariaId && r.contaBancariaId !== e.contaId ? `\n\nO pagamento saiu de ${PB_bancoNome(e.contaId)}: a baixa passa para essa conta.` : ''))) return;
    const antes = { valor: r.valor, valorPago: r.valorPago, dataPagamento: r.dataPagamento, contaBancariaId: r.contaBancariaId, ajusteBanco: r.ajusteBanco };
    if (difere) { r.ajusteBanco = { de: Number(r.valor) || 0, para: v, movId, em: new Date().toISOString() }; r.valor = v; r.valorPago = v; }
    r.dataPagamento = e.data; r.contaBancariaId = e.contaId;
    P_salvarStorage();
    const bid = BC_syncMovPagar(r, a.mes);
    const ok = await OF_ligarMov(bid, movId, { semConfirmar: true, semRender: true });
    if (!ok) { Object.assign(r, antes); if (antes.ajusteBanco === undefined) delete r.ajusteBanco; P_salvarStorage(); BC_syncMovPagar(r, a.mes); return; }
    if (difere && typeof AUD_log === 'function') AUD_log('pagar', 'meses', r.nome, 'Valor do mês ajustado ao do banco', antes.valor, v);
    toast('🔗 Conciliado: ' + alvo.nome + ' 💚'); PB_fechar();
    try { renderTabelaP(); } catch (err) {} try { if (typeof renderDashboardP === 'function') renderDashboardP(); } catch (err) {}
  } catch (err) { toast('Não consegui conciliar: ' + (err.message || err), '#ef4444'); }
  finally { PB_gravando = false; if (PB_ctx) PB_render(); }
};

if (typeof module !== 'undefined' && module.exports) module.exports = { PB_nomeBate, PB_ranquear };
