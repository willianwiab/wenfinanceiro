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
let PB_ctx = null, PB_busca = '', PB_gravando = false;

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
function PB_jaConciliada(tipo, a) { return !!(a.r.conciliadoMov || (typeof CONC_seloConciliado === 'function' && CONC_seloConciliado(tipo, a.r.id, tipo === 'pagar' ? a.mes : a.r.mes))); }
// dá para conciliar por aqui? (pagar: aberta ou paga; receber: só com saldo em aberto)
function PB_clicavel(tipo, a) {
  if (!a || PB_jaConciliada(tipo, a)) return false;
  if (tipo === 'receber') return (Number(a.r.saldo) || 0) > 0.005;
  return (Number(a.r.valor) || 0) > 0.005;
}
// linhas do extrato ainda soltas (importadas, sem ligação, não passagem, não ajuste da ligação)
function PB_movs(sinal) {
  const cix = BC_concilIndice();
  return (BC_MOVS || []).filter(e => OF_extratoLivre(e, cix) && !(typeof OF_mpDoMov === 'function' && OF_mpDoMov(e)) && !String(e.id).startsWith('mov_ligdif_')
    && Math.sign(BC_movContrib(e)) === sinal && Math.abs(BC_movContrib(e)) >= 0.01);
}
// PURO sobre (alvo, movs): ranqueia — nome + valor até 20% ou valor idêntico é "forte" (⭐)
function PB_ranquear(alvo, movs, busca) {
  const q = PB_norm(busca), qv = parseFloat(String(busca || '').replace(/\./g, '').replace(',', '.'));
  return movs.map(e => {
    const v = Math.round(Math.abs(BC_movContrib(e)) * 100) / 100, dif = alvo.valor > 0 ? Math.abs(v - alvo.valor) / alvo.valor : 1;
    const nome = PB_nomeBate(alvo.nome, e.descricao), igual = Math.abs(v - alvo.valor) < 0.02, dias = alvo.data ? PB_dias(e.data, alvo.data) : 0;
    return { e, v, dif, dias, nome, igual, forte: (nome && dif <= 0.2) || igual };
  }).filter(x => busca ? ((q && PB_norm(x.e.descricao).includes(q)) || (isFinite(qv) && Math.abs(x.v - qv) <= 0.5)) : x.dias <= 45)
    .sort((a, b) => (b.forte - a.forte) || (b.nome - a.nome) || (a.dif - b.dif) || (a.dias - b.dias)).slice(0, 40);
}
function PB_lista(tipo, a, busca) { return PB_ranquear(PB_alvo(tipo, a), PB_movs(tipo === 'pagar' ? -1 : 1), busca); }
function PB_achei(tipo, a) {
  try { const alvo = PB_alvo(tipo, a); if (!alvo.valor) return false; return PB_ranquear(alvo, PB_movs(tipo === 'pagar' ? -1 : 1), '').some(x => x.forte && x.dias <= 31 && x.dif <= 0.2); } catch (e) { return false; }
}

// ── selo da tabela (Pagar e Receber) ──
const PB_SELO_NAO = 'font-size:.66rem;font-weight:600;background:#f1f5f9;color:#94a3b8;padding:2px 8px;border-radius:20px;white-space:nowrap';
function PB_selo(tipo, r, mes) {
  const a = r ? { r, mes: tipo === 'pagar' ? mes : (r.mes || '') } : null;
  if (!PB_clicavel(tipo, a)) return `<span style="${PB_SELO_NAO}" title="Ainda não apareceu no extrato bancário importado">Não conciliado</span>`;
  const achei = PB_achei(tipo, a), id = String(r.id).replace(/'/g, "\\'"), mk = String(mes || '').replace(/'/g, "\\'");
  return `<button type="button" onclick="PB_abrir('${tipo}','${id}','${mk}')" title="Conciliar com o banco" style="${PB_SELO_NAO};border:none;cursor:pointer;font-family:inherit;${achei ? 'background:#fef3c7;color:#92400e' : 'color:#64748b'}">Não conciliado${achei ? ' · 🏦 achei' : ''} ›</button>`;
}

// ── janela ──
function PB_esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function PB_bancoNome(id) { const c = (typeof BC_CONTAS !== 'undefined' && BC_CONTAS[id]) || null; return c ? ((c.banco || '') + (c.nome ? ' · ' + c.nome : '')) : ''; }
window.PB_abrir = function (tipo, id, mes) {
  const a = PB_conta(tipo, id, mes); if (!a) return toast('Não achei esse lançamento.', '#ef4444');
  PB_ctx = { tipo, id: String(id), mes: tipo === 'pagar' ? mes : '' }; PB_busca = '';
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
window.PB_trazerBanco = function () { PB_fechar(); if (typeof CX_abrir === 'function') CX_abrir(); };
function PB_render() {
  const bg = document.getElementById('pbModalBg'); if (!bg || !PB_ctx) return;
  const { tipo } = PB_ctx, a = PB_conta(tipo, PB_ctx.id, PB_ctx.mes); if (!a) return PB_fechar();
  const alvo = PB_alvo(tipo, a), lista = PB_lista(tipo, a, PB_busca);
  const sit = tipo === 'pagar' ? (alvo.pago ? 'paga' + (alvo.data ? ' em ' + BC_dataBR(alvo.data) : '') : 'em aberto' + (alvo.data ? ' · vence ' + BC_dataBR(alvo.data) : '')) : 'a receber' + (alvo.data ? ' · ' + BC_dataBR(alvo.data) : '');
  const linha = x => `<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid #f1f5f9">
      <div style="flex:1;min-width:0"><div style="font-weight:600;font-size:.86rem">${x.forte ? '⭐ ' : ''}${PB_esc(String(x.e.descricao || '').replace(/^📥\s*/, ''))}</div>
      <div style="font-size:.74rem;color:#94a3b8">${BC_dataBR(x.e.data)} · ${PB_esc(PB_bancoNome(x.e.contaId))}${!x.igual ? ` · diferença ${fmt(Math.abs(x.v - alvo.valor))}` : ''}</div></div>
      <b style="color:${tipo === 'pagar' ? '#dc2626' : '#16a34a'};white-space:nowrap">${fmt(x.v)}</b>
      <button class="cx-btn prim" style="padding:5px 12px" ${PB_gravando ? 'disabled' : ''} onclick="PB_escolher('${String(x.e.id).replace(/'/g, "\\'")}')">Conciliar</button></div>`;
  bg.innerHTML = `<div style="background:#fff;border-radius:16px;max-width:640px;width:100%;padding:20px;margin:auto">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h2 style="margin:0;font-size:1.15rem">🏦 Conciliar com o banco</h2><button class="cx-btn" onclick="PB_fechar()">✕</button></div>
    <div style="margin:8px 0 12px;font-size:.88rem"><b>${PB_esc(alvo.nome)}</b> · ${fmt(alvo.valor)} <span style="color:#64748b">· ${PB_esc(sit)}${tipo === 'pagar' && a.mes ? ' · ' + PB_esc(a.mes) : ''}</span></div>
    <div style="display:flex;gap:8px;margin-bottom:8px"><input id="pbBusca" class="cx-sel" style="flex:1" placeholder="🔎 buscar no que veio do banco (nome ou valor)" value="${PB_esc(PB_busca)}" oninput="PB_setBusca(this.value)">
      <button class="cx-btn" title="Trazer o extrato novo do banco" onclick="PB_trazerBanco()">🔄 Atualizar</button></div>
    <div style="font-size:.76rem;color:#94a3b8;margin-bottom:4px">${PB_busca ? 'Resultado da busca' : 'Do banco, até 45 dias da data da conta'} · ⭐ = nome e valor batem</div>
    ${lista.length ? lista.map(linha).join('') : `<p style="color:#94a3b8;font-size:.86rem;margin:14px 0">${PB_busca ? 'Nada com essa busca.' : 'Nada do banco perto desta data. Busque pelo nome ou valor, ou toque em 🔄 Atualizar para trazer o extrato novo.'}</p>`}
  </div>`;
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
      await CONC_conciliar(movId, 'receber|' + r.id, difere ? v : undefined);
      if (!r.conciliadoMov) return;
      PB_fechar(); try { renderTabelaR(); } catch (err) {}
      return;
    }
    if (!alvo.pago) {
      const pagoAntes = Number(r.valorPago) || 0;
      if (pagoAntes > 0.005) {   // já tem parcial: concilia só o que falta (ou um pedaço dele)
        if (v > alvo.valor + 0.02) return toast(`O banco mostra ${fmt(v)}, mais do que falta pagar (${fmt(alvo.valor)}). Use 💰 Baixar.`, '#ef4444');
        if (!confirm(`Conciliar "${alvo.nome}" com o pagamento do banco "${desc}" de ${BC_dataBR(e.data)} (${fmt(v)})?`)) return;
        await CONC_conciliar(movId, 'pagar|' + r.id + '|' + a.mes, difere ? v : undefined);
      } else {
        if (!confirm(`Conciliar "${alvo.nome}" com o pagamento do banco "${desc}" de ${BC_dataBR(e.data)} (${fmt(v)})?\n\nDá a baixa da conta com este pagamento.`
          + (difere ? `\n\nVale o valor do banco: a conta deste mês passa de ${fmt(alvo.valor)} para ${fmt(v)}.` : ''))) return;
        const valorAntes = r.valor, ajAntes = r.ajusteBanco;
        if (difere) { r.ajusteBanco = { de: Number(r.valor) || 0, para: v, movId, em: new Date().toISOString() }; r.valor = v; }
        await CONC_conciliar(movId, 'pagar|' + r.id + '|' + a.mes);
        if (!r.conciliadoMov && difere) { r.valor = valorAntes; if (ajAntes) r.ajusteBanco = ajAntes; else delete r.ajusteBanco; P_salvarStorage(); return; }
        if (difere && typeof AUD_log === 'function') AUD_log('pagar', 'meses', r.nome, 'Valor do mês ajustado ao do banco', valorAntes, v);
      }
      if (r.conciliadoMov) PB_fechar();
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
