/* ============================================================
   SuperVille — Controle de Patrimônio v2 — Painel administrativo
   ============================================================ */
(function () {
'use strict';
var db = SV.db, esc = SV.esc, auth = firebase.auth();
auth.languageCode = 'pt';
var P = {}, U = {}, C = [], N = [], usuario = null, adminNome = '', aba = 'painel';
var conteudo = document.getElementById('conteudo'), ouvintes = [], inicioSessao = Date.now(), fotos = {}, atualizar = function () { };
var g = function (i) { return document.getElementById(i); };
var val = function (i) { var e = g(i); return e ? String(e.value || '').trim() : ''; };
var chk = function (i) { var e = g(i); return !!(e && e.checked); };

function mostrar(t) { ['tela-login', 'tela-carregando', 'tela-admin'].forEach(function (x) { g(x).classList.toggle('oculto', x !== t); }); }
function erroLogin(msg) { mostrar('tela-login'); var e = g('login-erro'); e.textContent = msg; e.classList.remove('oculto'); }
function msgAuth(e) {
  var c = e && e.code;
  if (c === 'auth/invalid-credential' || c === 'auth/wrong-password' || c === 'auth/user-not-found' || c === 'auth/invalid-login-credentials') return 'Usuário ou senha incorretos.';
  if (c === 'auth/too-many-requests') return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.';
  if (c === 'auth/invalid-email') return 'Usuário inválido. Use letras minúsculas e números, sem espaço.';
  if (c === 'auth/operation-not-allowed') return 'O login por usuário e senha ainda não foi ativado no Firebase (Authentication → Método de login → E-mail/senha).';
  if (c === 'auth/network-request-failed') return 'Sem conexão com a internet.';
  if (c === 'auth/weak-password') return 'A senha precisa ter pelo menos 6 caracteres.';
  if (c === 'auth/email-already-in-use') return 'Este usuário já existe.';
  if (c === 'auth/requires-recent-login') return 'Por segurança, saia e entre novamente antes de trocar a senha.';
  return (e && e.message) || 'Erro desconhecido.';
}

// ============================================================
// LOGIN
// ============================================================
// Login por usuário: por baixo, vira um e-mail interno (ex: airton → airton@patrimonio.local)
var DOMINIO_LOGIN = 'patrimonio.local';
function limparUsuario(u) { return SV.norm(u).trim().replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, ''); }
function emailDe(u) { u = String(u || '').trim().toLowerCase(); return u.indexOf('@') > -1 ? u : limparUsuario(u) + '@' + DOMINIO_LOGIN; }
function usuarioDe(email) { email = String(email || '').toLowerCase(); var suf = '@' + DOMINIO_LOGIN; return email.slice(-suf.length) === suf ? email.slice(0, -suf.length) : email; }

auth.onAuthStateChanged(function (user) {
  if (!user) { pararOuvintes(); mostrar('tela-login'); verificarInstalacao(); return; }
  mostrar('tela-carregando');
  var email = String(user.email || '').toLowerCase();
  db.collection('admins').doc(email).get().then(function (d) {
    if (!d.exists) { auth.signOut(); erroLogin('O usuário "' + usuarioDe(email) + '" não está autorizado como administrador.'); return; }
    usuario = user; adminNome = d.data().nome || usuarioDe(email);
    g('adm-quem').textContent = adminNome;
    iniciar();
  }).catch(function (e) { auth.signOut(); erroLogin('Não foi possível verificar o acesso: ' + e.message); });
});
g('form-login').addEventListener('submit', function (e) {
  e.preventDefault();
  g('login-erro').classList.add('oculto');
  var pronto = SV.ocupado(g('l-entrar'), 'Entrando...');
  auth.signInWithEmailAndPassword(emailDe(val('l-usuario')), g('l-senha').value)
    .catch(function (err) { erroLogin(msgAuth(err)); }).then(pronto);
});

// Primeira configuração (só aparece enquanto não existe nenhum administrador)
function verificarInstalacao() {
  db.collection('config').doc('instalado').get().then(function (d) { g('l-primeiro').classList.toggle('oculto', d.exists); }).catch(function () { });
}
function previaUsuario(inp, aj) {
  var base = aj.textContent;
  inp.addEventListener('input', function () { var u = limparUsuario(inp.value); aj.innerHTML = u ? 'Para entrar, use: <b>' + esc(u) + '</b>' : esc(base); });
}
previaUsuario(g('p-usuario'), g('p-usuario').nextElementSibling);
g('l-primeiro').onclick = function () { g('form-login').classList.add('oculto'); g('form-primeiro').classList.remove('oculto'); };
g('p-voltar').onclick = function () { g('form-primeiro').classList.add('oculto'); g('form-login').classList.remove('oculto'); };
g('form-primeiro').addEventListener('submit', function (e) {
  e.preventDefault();
  var err = function (t) { var x = g('p-erro'); x.textContent = t; x.classList.remove('oculto'); };
  var nome = val('p-nome'), us = limparUsuario(val('p-usuario')), senha = g('p-senha').value;
  if (nome.length < 2) return err('Informe seu nome.');
  if (us.length < 3) return err('O usuário precisa ter pelo menos 3 letras ou números.');
  if (senha.length < 6) return err('A senha precisa ter pelo menos 6 caracteres.');
  if (senha !== g('p-senha2').value) return err('As senhas não conferem.');
  var email = emailDe(us), pronto = SV.ocupado(g('p-ok'), 'Criando...');
  var sec = firebase.apps.find(function (a) { return a.name === 'sec'; }) || firebase.initializeApp(SV.FB, 'sec');
  sec.auth().createUserWithEmailAndPassword(email, senha)
    .catch(function (x) { if (x.code === 'auth/email-already-in-use') return sec.auth().signInWithEmailAndPassword(email, senha); throw x; })
    .then(function () {
      var sdb = sec.firestore(), b = sdb.batch();
      b.set(sdb.collection('admins').doc(email), { nome: nome, criadoEm: Date.now(), criadoPor: 'primeira configuração' });
      b.set(sdb.collection('config').doc('instalado'), { em: Date.now(), por: email });
      return b.commit();
    })
    .then(function () { return sec.auth().signOut(); })
    .then(function () { return auth.signInWithEmailAndPassword(email, senha); })
    .catch(function (x) { pronto(); err(x && x.code === 'permission-denied' ? 'O sistema já foi configurado. Peça acesso a um administrador.' : msgAuth(x)); });
});
g('b-sair').onclick = function () { auth.signOut().then(function () { location.reload(); }); };

// ============================================================
// INÍCIO / OUVINTES
// ============================================================
function pararOuvintes() { ouvintes.forEach(function (f) { try { f(); } catch (e) { } }); ouvintes = []; }
function iniciar() {
  mostrar('tela-admin');
  db.collection('config').doc('instalado').get().then(function (d) {
    if (!d.exists) db.collection('config').doc('instalado').set({ em: Date.now(), por: usuario.email }).catch(function () { });
  }).catch(function () { });
  pararOuvintes();
  ouvintes.push(SV.ouvirConfig(function () { if (aba !== 'config') atualizar(); }));
  ouvintes.push(SV.ouvirPatrimonios(function (m) { P = m; atualizar(); }));
  ouvintes.push(SV.ouvirUsos(function (m) { U = m; atualizar(); }));
  ouvintes.push(db.collection('colaboradores').onSnapshot(function (s) {
    C = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }).sort(function (a, b) { return String(a.nome).localeCompare(String(b.nome), 'pt-BR'); });
    atualizar();
  }, SV.erroConexao));
  ouvintes.push(db.collection('notificacoes').orderBy('ts', 'desc').limit(150).onSnapshot(function (s) {
    N = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); });
    s.docChanges().forEach(function (ch) { if (ch.type === 'added') { var n = ch.doc.data(); if (n.ts > inicioSessao) alertar(n); } });
    var nl = N.filter(function (n) { return !n.lida; }).length, b = g('n-badge');
    b.textContent = nl > 99 ? '99+' : nl; b.classList.toggle('oculto', !nl);
    if (aba === 'notificacoes' || aba === 'painel') atualizar();
  }, SV.erroConexao));
  var h = (location.hash || '').replace('#', '');
  abrirAba(ABAS[h] ? h : 'painel');
  setInterval(function () { if (aba === 'painel' || aba === 'patrimonios') atualizar(); }, 30000);
}
document.querySelectorAll('.aba').forEach(function (b) { b.onclick = function () { abrirAba(b.dataset.aba); }; });
function abrirAba(nome) {
  aba = nome;
  document.querySelectorAll('.aba').forEach(function (b) { b.classList.toggle('ativa', b.dataset.aba === nome); });
  history.replaceState(null, '', '#' + nome);
  atualizar = function () { };
  ABAS[nome]();
  window.scrollTo(0, 0);
}

// Alertas em tempo real (painel aberto)
function alertar(n) {
  SV.toast(n.titulo, n.tipo === 'atraso' || n.tipo === 'problema' ? 'aviso' : '');
  try { if (localStorage.getItem('sv_som') !== '0') bip(n.tipo === 'atraso' || n.tipo === 'problema'); } catch (e) { }
  try {
    if (window.Notification && Notification.permission === 'granted' && localStorage.getItem('sv_notif') !== '0')
      new Notification(n.titulo, { body: n.texto, icon: 'icon-192.png', tag: n.patrimonioId || undefined });
  } catch (e) { }
}
var audioCtx = null;
function bip(forte) {
  var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  audioCtx = audioCtx || new AC();
  [0, 0.2].concat(forte ? [0.4] : []).forEach(function (t) {
    var o = audioCtx.createOscillator(), gn = audioCtx.createGain();
    o.frequency.value = forte ? 980 : 760; o.connect(gn); gn.connect(audioCtx.destination);
    gn.gain.setValueAtTime(0.18, audioCtx.currentTime + t); gn.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + t + 0.15);
    o.start(audioCtx.currentTime + t); o.stop(audioCtx.currentTime + t + 0.16);
  });
}

function log(acao, pid, descricao, mudancas) {
  return db.collection('log').add({ acao: acao, patrimonioId: pid || '', descricao: descricao || '', mudancas: mudancas || null, admin: adminNome, email: usuario ? usuario.email : '', ts: Date.now() });
}
function lupa() { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>'; }
function opcoes(lista, atual) { return lista.map(function (x) { var v = Array.isArray(x) ? x[0] : x, t = Array.isArray(x) ? x[1] : x; return '<option value="' + esc(v) + '"' + (String(v) === String(atual) ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join(''); }
function sw(id, titulo, sub, marcado) { return '<label class="sw"><span class="sw-txt"><b>' + titulo + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</span><input type="checkbox" id="' + id + '"' + (marcado ? ' checked' : '') + '><span class="sw-bola"></span></label>'; }
function unicos(arr) { var s = {}; return arr.filter(function (x) { if (!x || s[x]) return false; s[x] = 1; return true; }); }
function baixarCSV(nome, linhas) {
  var csv = '﻿' + linhas.map(function (l) { return l.map(function (c) { c = c == null ? '' : String(c); return /[;"\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(';'); }).join('\r\n');
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = nome; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function proximoLivre(de) { for (var n = de || 1; n < 10000; n++) { if (!P[SV.pad(n)]) return SV.pad(n); } return ''; }
function patrimonioDe(pid) { return P[pid] || { id: pid, descricao: (U[pid] && U[pid].patrimonioDesc) || 'Patrimônio', categoria: '' }; }

// ============================================================
// ABAS
// ============================================================
var ABAS = {};

// ── PAINEL ──
ABAS.painel = function () {
  conteudo.innerHTML = '<div id="pn-banner"></div><div class="stats" id="pn-stats"></div>' +
    '<div class="tit-sec">Em uso agora <span class="cont" id="pn-cont">0</span></div><div class="uso-grid" id="pn-uso"></div>' +
    '<div class="tit-sec">Últimas notificações <button class="link" style="margin-left:auto;letter-spacing:0;text-transform:none" id="pn-vertodas">ver todas</button></div>' +
    '<div class="card" style="overflow:hidden"><div class="linhas" id="pn-not"></div></div>';
  g('pn-vertodas').onclick = function () { abrirAba('notificacoes'); };
  atualizar = function () {
    var lista = SV.ordenar(P);
    // banner de primeiro acesso
    g('pn-banner').innerHTML = !lista.length
      ? '<div class="banner"><div><b>👋 Bem-vindo ao novo sistema!</b><small>Ainda não há patrimônios aqui. Importe os aparelhos, usos e histórico do sistema antigo — leva menos de um minuto.</small></div><button class="btn btn-pri" id="pn-imp">Importar dados antigos</button></div>'
      : (!C.length ? '<div class="banner"><div><b>👥 Cadastre os colaboradores</b><small>Para retirar um aparelho, o colaborador escolhe o nome e digita o PIN. Cadastre quem vai usar.</small></div><button class="btn btn-pri" id="pn-col">Cadastrar colaboradores</button></div>' : '');
    if (g('pn-imp')) g('pn-imp').onclick = function () { abrirAba('config'); setTimeout(function () { var e = g('cfg-importar'); if (e) e.scrollIntoView({ behavior: 'smooth' }); }, 100); };
    if (g('pn-col')) g('pn-col').onclick = function () { abrirAba('colaboradores'); };

    var ativos = lista.filter(function (p) { return p.situacao !== 'Baixado'; }), c = { disp: 0, uso: 0, atraso: 0, manut: 0 };
    ativos.forEach(function (p) { var s = SV.statusDe(p, U[p.id]); if (c[s] !== undefined) c[s]++; });
    g('pn-stats').innerHTML = [[ativos.length, 'Patrimônios', ''], [ativos.filter(function (p) { return p.emprestavel; }).length, 'Emprestáveis', ''], [c.disp, 'Disponíveis', 'verde'], [c.uso, 'Em uso', 'azul'], [c.atraso, 'Atrasados', 'verm'], [c.manut, 'Manutenção', 'lar']]
      .map(function (i) { return '<div class="stat ' + i[2] + '"><div class="n">' + i[0] + '</div><div class="l">' + i[1] + '</div></div>'; }).join('');

    var usos = Object.keys(U).map(function (k) { return U[k]; }).sort(function (a, b) {
      var aa = SV.atrasado(a) ? 0 : 1, bb = SV.atrasado(b) ? 0 : 1; return aa - bb || a.inicio - b.inicio;
    });
    g('pn-cont').textContent = usos.length;
    var el = g('pn-uso');
    el.innerHTML = !usos.length ? '<div class="card vazio"><div class="ico">✅</div>Nenhum patrimônio em uso agora.</div>' : usos.map(function (u) {
      var p = patrimonioDe(u.patrimonioId), atr = SV.atrasado(u), cont = !u.prazo;
      return '<div class="uso-card' + (atr ? ' atraso' : cont ? ' continuo' : '') + '">' +
        '<div style="display:flex;align-items:center;gap:10px;justify-content:space-between">' + SV.placa(u.patrimonioId) + '<span style="flex:1;font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(p.descricao) + '</span>' + SV.pill(atr ? 'atraso' : 'uso') + '</div>' +
        '<div class="uso-pessoa"><div class="uso-foto" data-mov="' + esc(u.movId || '') + '">' + (fotos[u.movId] ? '<img src="' + fotos[u.movId] + '">' : '👤') + '</div><div><b>' + esc(u.nome) + '</b><small>' + esc(u.setor || '') + (u.avulso ? ' · sem cadastro' : '') + (u.legado ? ' · sistema antigo' : '') + '</small></div></div>' +
        '<div class="uso-meta"><div><label>Retirada</label><span>' + SV.quando(u.inicio) + '</span></div><div><label>' + (cont ? 'Prazo' : atr ? 'Atraso' : 'Devolver até') + '</label><span style="' + (atr ? 'color:var(--vermelho)' : '') + '">' + (cont ? 'Contínuo' : atr ? SV.fmtDur((Date.now() - u.prazo) / 6e4) : SV.fmtHora(u.prazo)) + '</span></div></div>' +
        (u.motivo ? '<div class="uso-motivo">📝 ' + esc(u.motivo) + '</div>' : '') +
        '<div style="display:flex;gap:6px"><button class="btn btn-sec btn-p" data-prazo="' + esc(u.patrimonioId) + '">⏱️ Prazo</button><button class="btn btn-preto btn-p" style="flex:1" data-receber="' + esc(u.patrimonioId) + '">📥 Receber devolução</button></div></div>';
    }).join('');
    el.querySelectorAll('[data-receber]').forEach(function (b) { b.onclick = function () { receberDevolucao(b.dataset.receber); }; });
    el.querySelectorAll('[data-prazo]').forEach(function (b) { b.onclick = function () { ajustarPrazo(b.dataset.prazo); }; });
    el.querySelectorAll('.uso-foto[data-mov]').forEach(function (f) {
      var mid = f.dataset.mov; if (!mid) return;
      f.onclick = function () { if (fotos[mid]) SV.verFoto(fotos[mid]); };
      if (fotos[mid] === undefined) {
        fotos[mid] = null;
        db.collection('movimentacoes').doc(mid).get().then(function (d) {
          fotos[mid] = (d.exists && d.data().foto) || '';
          if (fotos[mid]) document.querySelectorAll('.uso-foto[data-mov="' + mid + '"]').forEach(function (x) { x.innerHTML = '<img src="' + fotos[mid] + '">'; });
        }).catch(function () { fotos[mid] = ''; });
      }
    });
    var nl = g('pn-not');
    nl.innerHTML = N.length ? N.slice(0, 6).map(linhaNotif).join('') : '<div class="vazio">Nenhuma notificação ainda.</div>';
    ligarNotifs(nl);
  };
  atualizar();
};

function receberDevolucao(pid) {
  var u = U[pid]; if (!u) return;
  var p = patrimonioDe(pid);
  var m = SV.modal({ titulo: 'Receber devolução #' + pid, corpo:
    '<p style="margin-bottom:12px">Registrar que <b>' + esc(u.nome) + '</b> devolveu <b>' + esc(p.descricao) + '</b>' + (SV.atrasado(u) ? ' <span class="tag tag-verm">com atraso</span>' : '') + '.</p>' +
    sw('rd-pb', 'Devolvido com problema', 'Marque se o patrimônio voltou danificado ou com defeito.', false) +
    '<div class="campo" style="margin-top:12px"><label>Observação</label><textarea id="rd-obs" maxlength="300" placeholder="Opcional"></textarea></div>',
    rodape: '<button class="btn btn-sec" data-c>Cancelar</button><button class="btn btn-pri" data-ok>📥 Confirmar</button>' });
  m.q('[data-c]').onclick = m.fechar;
  m.q('[data-ok]').onclick = function () {
    var pronto = SV.ocupado(this);
    SV.registrarDevolucao(p, u, { via: 'admin', admin: adminNome, problema: chk('rd-pb'), obs: val('rd-obs') })
      .then(function () { m.fechar(); SV.toast('Devolução registrada.'); })
      .catch(function (e) { pronto(); SV.toast(e.message, 'erro'); });
  };
}
function ajustarPrazo(pid) {
  var u = U[pid]; if (!u) return;
  var m = SV.modal({ titulo: 'Prazo de #' + pid, corpo:
    '<p style="margin-bottom:6px">Com <b>' + esc(u.nome) + '</b> desde ' + SV.quando(u.inicio).toLowerCase() + '.</p><p class="ajuda" style="margin-bottom:14px">Situação atual: <b>' + esc(SV.textoPrazo(u)) + '</b></p>' +
    '<p class="rot">Estender a partir de agora:</p><div class="motivos">' + [1, 2, 4, 8, 12, 24].map(function (h) { return '<button class="chip" data-h="' + h + '">+' + h + 'h</button>'; }).join('') + '</div>' +
    '<button class="btn btn-claro btn-bloco" data-h="0" style="margin-top:6px">♾️ Tornar uso contínuo (sem prazo)</button>' });
  m.qa('[data-h]').forEach(function (b) {
    b.onclick = function () {
      var h = Number(b.dataset.h), prazo = h ? Date.now() + h * 36e5 : null;
      db.collection('usos').doc(pid).update({ prazo: prazo, atrasoNotificado: false }).then(function () {
        log('Prazo ajustado', pid, patrimonioDe(pid).descricao, { Prazo: { antes: SV.textoPrazo(u), depois: prazo ? 'até ' + SV.fmtDataHora(prazo) : 'contínuo' } });
        m.fechar(); SV.toast('Prazo atualizado.');
      }).catch(function (e) { SV.toast(e.message, 'erro'); });
    };
  });
}

// ── PATRIMÔNIOS ──
var fp = { q: '', cat: '', st: '', modo: 'lista' };
ABAS.patrimonios = function () {
  var cats = unicos(SV.config.categorias.concat(SV.ordenar(P).map(function (p) { return p.categoria; })));
  conteudo.innerHTML =
    '<div class="barra"><div class="busca">' + lupa() + '<input id="pt-q" type="search" placeholder="Buscar nº, descrição, modelo, série, setor..." value="' + esc(fp.q) + '"></div>' +
    '<select id="pt-cat"><option value="">Todas as categorias</option>' + opcoes(cats, fp.cat) + '</select>' +
    '<select id="pt-st">' + opcoes([['', 'Todos os status'], ['disp', 'Disponível'], ['uso', 'Em uso'], ['atraso', 'Atrasado'], ['manut', 'Manutenção'], ['fixo', 'Ativo (não emprestável)'], ['baixa', 'Baixado']], fp.st) + '</select>' +
    '<div class="segm"><button data-modo="lista">☰ Lista</button><button data-modo="placas">▦ Placas</button></div>' +
    '<button class="btn btn-pri" id="pt-novo">＋ Novo patrimônio</button></div>' +
    '<div class="barra" style="justify-content:space-between;margin-top:-4px"><small id="pt-cont" style="color:var(--suave)"></small>' +
    '<div style="display:flex;gap:6px"><button class="btn btn-sec btn-p" id="pt-csv">⬇️ Exportar planilha</button><button class="btn btn-sec btn-p" id="pt-etq">🏷️ Etiquetas QR</button></div></div>' +
    '<div id="pt-lista"></div>';
  g('pt-q').oninput = function () { fp.q = this.value; atualizar(); };
  g('pt-cat').onchange = function () { fp.cat = this.value; atualizar(); };
  g('pt-st').onchange = function () { fp.st = this.value; atualizar(); };
  document.querySelectorAll('[data-modo]').forEach(function (b) { b.onclick = function () { fp.modo = b.dataset.modo; atualizar(); }; });
  g('pt-novo').onclick = function () { abrirForm(null); };
  g('pt-csv').onclick = exportarPatrimonios;
  g('pt-etq').onclick = function () {
    var ids = filtrarP().map(function (p) { return p.id; });
    if (!ids.length) { SV.toast('Nenhum patrimônio na lista.', 'erro'); return; }
    window.open('etiqueta.html?ids=' + ids.join(','), '_blank');
  };
  atualizar = function () {
    document.querySelectorAll('[data-modo]').forEach(function (b) { b.classList.toggle('ativo', b.dataset.modo === fp.modo); });
    var lista = filtrarP(), el = g('pt-lista');
    g('pt-cont').textContent = lista.length + ' de ' + Object.keys(P).length + ' patrimônios';
    if (fp.modo === 'placas') { el.innerHTML = gradePlacas(); ligarPlacas(el); return; }
    if (!Object.keys(P).length) { el.innerHTML = '<div class="card vazio"><div class="ico">📦</div>Nenhum patrimônio cadastrado.<br><br><button class="btn btn-pri" id="pt-novo2">＋ Cadastrar o primeiro</button></div>'; g('pt-novo2').onclick = function () { abrirForm(null); }; return; }
    if (!lista.length) { el.innerHTML = '<div class="card vazio"><div class="ico">🔍</div>Nada encontrado com esses filtros.</div>'; return; }
    el.innerHTML = '<div class="card" style="overflow:hidden"><div class="linhas">' + lista.map(function (p) {
      var u = U[p.id], st = SV.statusDe(p, u);
      return '<div class="linha clic" data-ed="' + esc(p.id) + '"><div class="item-foto esconde-cel" style="width:44px;height:44px;font-size:22px">' + SV.fotoOuIcone(p) + '</div>' +
        SV.placa(p.id) + '<div class="linha-corpo"><div class="linha-tit">' + esc(p.descricao) + (p.emprestavel ? ' <span class="tag tag-verde esconde-cel">emprestável</span>' : '') + '</div>' +
        '<div class="linha-sub">' + esc([p.categoria, p.marcaModelo, p.setor].filter(Boolean).join(' · ')) + '</div>' +
        (u ? '<div class="linha-sub" style="color:var(--azul);font-weight:600">👤 ' + esc(u.nome) + ' · há ' + SV.desde(u.inicio) + '</div>' : '') + '</div>' +
        '<div class="linha-dir">' + SV.pill(st) + '<div class="esconde-cel" style="display:flex;gap:4px"><button class="btn btn-claro btn-p" data-dup="' + esc(p.id) + '" title="Duplicar">⧉</button><a class="btn btn-claro btn-p" href="patrimonio.html?id=' + esc(p.id) + '" target="_blank" title="Ver página">↗</a></div></div></div>';
    }).join('') + '</div></div>';
    el.querySelectorAll('[data-ed]').forEach(function (r) { r.onclick = function (e) { if (e.target.closest('[data-dup],a')) return; abrirForm(P[r.dataset.ed]); }; });
    el.querySelectorAll('[data-dup]').forEach(function (b) { b.onclick = function () { duplicar(P[b.dataset.dup]); }; });
  };
  atualizar();
};
function filtrarP() {
  var q = SV.norm(fp.q.trim()), num = /^\d+$/.test(q) ? SV.pad(q) : null;
  return SV.ordenar(P).filter(function (p) {
    var st = SV.statusDe(p, U[p.id]);
    if (fp.cat && p.categoria !== fp.cat) return false;
    if (fp.st ? st !== fp.st : st === 'baixa') return false;
    if (!q) return true;
    if (num && p.id === num) return true;
    var u = U[p.id];
    return SV.norm([p.id, p.descricao, p.categoria, p.marcaModelo, p.serie, p.imei, p.setor, p.responsavel, p.obs, u && u.nome].join(' ')).indexOf(q) > -1;
  });
}
function gradePlacas() {
  var nums = Object.keys(P).map(function (k) { return parseInt(k, 10) || 0; }), max = Math.max.apply(null, [100].concat(nums)), h = '';
  for (var n = 0; n <= max; n++) {
    var id = SV.pad(n), p = P[id];
    if (!p) { h += '<button class="pl livre" data-livre="' + id + '" title="Placa ' + id + ' livre — cadastrar">' + id + '</button>'; continue; }
    var st = SV.statusDe(p, U[p.id]);
    var cls = 'usada' + (st === 'uso' ? ' uso' : st === 'atraso' ? ' uso atraso' : p.emprestavel ? ' emp' : '') + (st === 'manut' ? ' manut' : '') + (st === 'baixa' ? ' baixa' : '');
    h += '<button class="pl ' + cls + '" data-ed="' + id + '" title="' + esc(id + ' — ' + p.descricao + ' (' + SV.STATUS[st].t + ')') + '">' + id + '</button>';
  }
  var livres = (max + 1) - Object.keys(P).filter(function (k) { return parseInt(k, 10) <= max; }).length;
  return '<div class="card card-pad"><p class="desc" style="margin-bottom:12px">Toque numa placa <b>livre</b> (tracejada) para cadastrar, ou numa <b>usada</b> para editar. <b>' + livres + '</b> placas livres de 000 a ' + SV.pad(max) + '.</p>' +
    '<div class="placas-grid">' + h + '</div><div class="legenda"><span><i style="background:var(--verde)"></i>Emprestável disponível</span><span><i style="background:var(--azul)"></i>Em uso</span><span><i style="background:var(--vermelho)"></i>Atrasado</span><span><i style="border:1.5px dashed #C6CDC9"></i>Livre</span></div></div>';
}
function ligarPlacas(el) {
  el.querySelectorAll('[data-livre]').forEach(function (b) { b.onclick = function () { abrirForm(null, { id: b.dataset.livre }); }; });
  el.querySelectorAll('[data-ed]').forEach(function (b) { b.onclick = function () { abrirForm(P[b.dataset.ed]); }; });
}
function exportarPatrimonios() {
  var linhas = [['Número', 'Descrição', 'Categoria', 'Marca/Modelo', 'Nº série', 'IMEI', 'Setor', 'Responsável', 'Estado', 'Situação', 'Emprestável', 'Prazo (h)', 'Aquisição', 'Valor (R$)', 'Status agora', 'Com quem', 'Observações']];
  filtrarP().forEach(function (p) {
    var u = U[p.id];
    linhas.push([p.id, p.descricao, p.categoria, p.marcaModelo, p.serie, p.imei, p.setor, p.responsavel, p.estado, p.situacao, p.emprestavel ? 'Sim' : 'Não',
      p.emprestavel ? SV.prazoHoras(p) || 'Sem prazo' : '', p.aquisicao ? p.aquisicao.split('-').reverse().join('/') : '', p.valor != null ? String(p.valor).replace('.', ',') : '',
      SV.STATUS[SV.statusDe(p, u)].t, u ? u.nome : '', p.obs]);
  });
  baixarCSV('patrimonios-superville-' + new Date().toISOString().slice(0, 10) + '.csv', linhas);
}
function duplicar(p) {
  var c = Object.assign({}, p);
  ['id', 'numero', 'serie', 'imei', 'thumb', 'temFoto', 'criadoEm', 'criadoPor', 'atualizadoEm', 'atualizadoPor', 'origem'].forEach(function (k) { delete c[k]; });
  c.id = proximoLivre(); abrirForm(null, c);
  SV.toast('Copiado de #' + p.id + '. Ajuste o número, série e IMEI.');
}

var CAMPOS_P = { descricao: 'Descrição', categoria: 'Categoria', marcaModelo: 'Marca/Modelo', serie: 'Nº série', imei: 'IMEI', setor: 'Setor', responsavel: 'Responsável', estado: 'Estado', situacao: 'Situação', emprestavel: 'Emprestável', prazoHoras: 'Prazo', aquisicao: 'Aquisição', valor: 'Valor', obs: 'Observações' };
var CATS_IMEI = ['Celular', 'Tablet'];
function abrirForm(orig, preset) {
  var novo = !orig;
  var d = Object.assign({ categoria: SV.config.categorias[0] || 'Outro', descricao: '', emprestavel: false, estado: 'Bom', situacao: 'Ativo', prazoHoras: null }, preset || {}, orig || {});
  if (novo && !d.id) d.id = proximoLivre();
  var fotoNova, thumbNova; // undefined = sem mudança | null = remover | dataURL = nova
  var cats = unicos(SV.config.categorias.concat([d.categoria]));
  var prazoOps = [['', 'Padrão do sistema (' + (Number(SV.config.prazoPadrao) ? SV.config.prazoPadrao + 'h' : 'sem prazo') + ')'], ['0', 'Sem prazo (uso contínuo)'], ['2', '2 horas'], ['4', '4 horas'], ['8', '8 horas'], ['12', '12 horas'], ['24', '24 horas'], ['48', '48 horas'], ['72', '72 horas']];
  var pz = d.prazoHoras == null ? '' : String(d.prazoHoras);
  if (!prazoOps.some(function (o) { return o[0] === pz; })) prazoOps.push([pz, pz + ' horas']);

  var m = SV.modal({ titulo: novo ? 'Novo patrimônio' : 'Editar patrimônio #' + d.id, classe: 'largo', fecharFora: false });
  m.set(
    '<div id="f-erro" class="erro-form oculto"></div>' +
    '<div class="lin2"><div class="campo"><label>Nº da placa <span class="obr">*</span></label><input id="f-num" inputmode="numeric" maxlength="4" value="' + esc(d.id) + '"><div class="ajuda" id="f-num-aj"></div></div>' +
    '<div class="campo"><label>Categoria <span class="obr">*</span></label><select id="f-cat">' + opcoes(cats, d.categoria) + '</select></div></div>' +
    '<div class="campo"><label>Descrição <span class="obr">*</span></label><input id="f-desc" maxlength="80" placeholder="Ex: Celular da Prevenção, Balança do checkout 3, Notebook do RH" value="' + esc(d.descricao) + '"></div>' +
    '<div class="lin2"><div class="campo"><label>Marca / Modelo</label><input id="f-mod" maxlength="80" placeholder="Ex: Samsung Galaxy A15" value="' + esc(d.marcaModelo) + '"></div>' +
    '<div class="campo"><label>Nº de série</label><input id="f-serie" maxlength="60" value="' + esc(d.serie) + '"></div></div>' +
    '<div class="campo" id="f-imei-box"><label>IMEI</label><input id="f-imei" inputmode="numeric" maxlength="17" value="' + esc(d.imei) + '"></div>' +
    '<div class="lin2"><div class="campo"><label>Setor / Local</label><input id="f-setor" list="dl-setores" maxlength="60" value="' + esc(d.setor) + '"></div>' +
    '<div class="campo"><label>Responsável</label><input id="f-resp" maxlength="60" value="' + esc(d.responsavel) + '"></div></div>' +
    '<datalist id="dl-setores">' + SV.config.setores.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist>' +
    '<div class="lin2"><div class="campo"><label>Estado de conservação</label><select id="f-est">' + opcoes(['Novo', 'Bom', 'Regular', 'Ruim'], d.estado) + '</select></div>' +
    '<div class="campo"><label>Situação</label><select id="f-sit">' + opcoes([['Ativo', 'Ativo'], ['Manutenção', 'Em manutenção'], ['Baixado', 'Baixado (fora de uso)']], d.situacao) + '</select></div></div>' +
    '<div class="card card-pad" style="margin-bottom:14px;padding-top:4px;padding-bottom:4px;box-shadow:none">' +
    sw('f-emp', '🔄 Pode ser retirado por colaboradores', 'Ativa os botões Retirar/Devolver (ex: celulares, rádios, ferramentas).', d.emprestavel) +
    '<div class="campo" id="f-prazo-box" style="margin:4px 0 12px"><label>Prazo de devolução</label><select id="f-prazo">' + opcoes(prazoOps, pz) + '</select>' +
    '<div class="ajuda">Colaboradores marcados como "uso contínuo" nunca têm prazo, independente desta opção.</div></div></div>' +
    '<div class="lin2"><div class="campo"><label>Data de aquisição</label><input id="f-aq" type="date" value="' + esc(d.aquisicao) + '"></div>' +
    '<div class="campo"><label>Valor (R$)</label><input id="f-valor" inputmode="decimal" placeholder="0,00" value="' + (d.valor != null ? esc(String(d.valor).replace('.', ',')) : '') + '"></div></div>' +
    '<div class="campo"><label>Foto</label><div class="foto-form"><div class="prev" id="f-prev">' + (d.thumb ? '<img src="' + d.thumb + '">' : SV.icone(d.categoria)) + '</div>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap"><label class="btn btn-sec btn-p" style="cursor:pointer">📷 Tirar / escolher<input type="file" id="f-foto" accept="image/*" style="display:none"></label>' +
    '<button class="btn btn-claro btn-p' + (d.thumb ? '' : ' oculto') + '" id="f-foto-x">Remover</button></div></div></div>' +
    '<div class="campo"><label>Observações</label><textarea id="f-obs" maxlength="500" placeholder="Acessórios, avarias, nº de nota fiscal...">' + esc(d.obs) + '</textarea></div>',
    (novo ? '' : '<button class="btn btn-perigo esq" data-del>🗑️</button><button class="btn btn-sec" data-dup>⧉ Duplicar</button>') +
    '<button class="btn btn-sec" data-c>Cancelar</button>' + (novo ? '<button class="btn btn-sec" data-mais>Salvar e cadastrar outro</button>' : '') +
    '<button class="btn btn-pri" data-ok>💾 Salvar</button>');

  function ajCat() { g('f-imei-box').classList.toggle('oculto', CATS_IMEI.indexOf(g('f-cat').value) < 0); if (!d.thumb && fotoNova === undefined) g('f-prev').textContent = SV.icone(g('f-cat').value); }
  function ajEmp() { g('f-prazo-box').classList.toggle('oculto', !chk('f-emp')); }
  function ajNum() {
    var n = SV.pad(val('f-num')), aj = g('f-num-aj');
    if (!n) { aj.textContent = ''; return; }
    if (P[n] && (!orig || n !== orig.id)) { aj.innerHTML = '<span style="color:var(--vermelho)">⚠️ Já usada: ' + esc(P[n].descricao) + '</span>'; }
    else aj.innerHTML = orig && n === orig.id ? '' : '<span style="color:var(--verde-esc)">✓ Placa livre</span>';
  }
  g('f-cat').onchange = function () {
    ajCat();
    if (novo && CATS_IMEI.indexOf(g('f-cat').value) > -1 && !chk('f-emp')) { g('f-emp').checked = true; ajEmp(); }
  };
  g('f-emp').onchange = ajEmp;
  g('f-num').oninput = ajNum;
  g('f-num').onblur = function () { var n = SV.pad(this.value); if (n) this.value = n; ajNum(); };
  ajCat(); ajEmp(); ajNum();
  g('f-foto').onchange = function () {
    var f = this.files && this.files[0]; if (!f) return;
    g('f-prev').innerHTML = '<span class="spin spin-p"></span>';
    Promise.all([SV.comprimir(f, 1000, 0.72), SV.comprimir(f, 220, 0.7)]).then(function (r) {
      fotoNova = r[0]; thumbNova = r[1];
      g('f-prev').innerHTML = '<img src="' + thumbNova + '">'; g('f-foto-x').classList.remove('oculto');
    }).catch(function () { SV.toast('Não foi possível ler a imagem.', 'erro'); g('f-prev').textContent = SV.icone(g('f-cat').value); });
  };
  g('f-foto-x').onclick = function () { fotoNova = null; thumbNova = null; g('f-prev').textContent = SV.icone(g('f-cat').value); this.classList.add('oculto'); };
  m.q('[data-c]').onclick = m.fechar;
  if (m.q('[data-dup]')) m.q('[data-dup]').onclick = function () { m.fechar(); duplicar(orig); };
  if (m.q('[data-del]')) m.q('[data-del]').onclick = function () { excluirPatrimonio(orig, m); };
  m.q('[data-ok]').onclick = function () { salvar(this, false); };
  if (m.q('[data-mais]')) m.q('[data-mais]').onclick = function () { salvar(this, true); };

  function erro(msg) { var e = g('f-erro'); e.textContent = msg; e.classList.remove('oculto'); m.corpo.scrollTop = 0; }

  function salvar(btn, continuar) {
    var num = SV.pad(val('f-num')), desc = val('f-desc');
    if (!num) return erro('Informe o número da placa.');
    if (!desc) return erro('Informe a descrição do patrimônio.');
    var renum = !novo && num !== orig.id;
    if ((novo || renum) && P[num]) return erro('A placa #' + num + ' já está cadastrada (' + P[num].descricao + ').');
    if (renum && U[orig.id]) return erro('Não é possível trocar o número enquanto o patrimônio está em uso.');
    var vtxt = val('f-valor').replace(/\./g, '').replace(',', '.'), valor = vtxt ? Number(vtxt) : null;
    if (vtxt && isNaN(valor)) return erro('Valor inválido. Use o formato 1.234,56');
    var emp = chk('f-emp'), cat = g('f-cat').value;
    var dados = {
      numero: num, descricao: desc, categoria: cat, marcaModelo: val('f-mod'), serie: val('f-serie'),
      imei: CATS_IMEI.indexOf(cat) > -1 ? val('f-imei') : '', setor: val('f-setor'), responsavel: val('f-resp'),
      estado: g('f-est').value, situacao: g('f-sit').value, emprestavel: emp,
      prazoHoras: emp && g('f-prazo').value !== '' ? Number(g('f-prazo').value) : null,
      aquisicao: val('f-aq'), valor: valor, obs: val('f-obs'),
      atualizadoEm: Date.now(), atualizadoPor: adminNome
    };
    if (fotoNova === null) { dados.thumb = null; dados.temFoto = false; }
    else if (typeof fotoNova === 'string') { dados.thumb = thumbNova; dados.temFoto = true; }
    else if (novo) { dados.thumb = null; dados.temFoto = false; }
    if (novo) { dados.criadoEm = Date.now(); dados.criadoPor = adminNome; }

    var mud = null;
    if (!novo) {
      mud = {};
      Object.keys(CAMPOS_P).forEach(function (k) {
        var a = orig[k], b = dados[k];
        if (k === 'emprestavel') { a = a ? 'Sim' : 'Não'; b = b ? 'Sim' : 'Não'; }
        a = a == null ? '' : String(a); b = b == null ? '' : String(b);
        if (a !== b) mud[CAMPOS_P[k]] = { antes: a || '—', depois: b || '—' };
      });
      if (renum) mud['Número'] = { antes: orig.id, depois: num };
      if (fotoNova !== undefined) mud['Foto'] = { antes: orig.temFoto ? 'tinha' : '—', depois: fotoNova ? 'nova foto' : 'removida' };
    }
    var pronto = SV.ocupado(btn);
    var refNovo = db.collection('patrimonios').doc(num), fotoRef = function (id) { return db.collection('patrimonios_fotos').doc(id); };
    var prep = Promise.resolve(), batch = db.batch();
    if (renum) {
      var base = Object.assign({}, orig); delete base.id;
      batch.set(refNovo, Object.assign(base, dados));
      batch.delete(db.collection('patrimonios').doc(orig.id));
      if (orig.temFoto) {
        batch.delete(fotoRef(orig.id));
        if (fotoNova === undefined) prep = fotoRef(orig.id).get().then(function (fd) { if (fd.exists) batch.set(fotoRef(num), fd.data()); });
      }
    } else batch.set(refNovo, dados, { merge: true });
    if (typeof fotoNova === 'string') batch.set(fotoRef(num), { foto: fotoNova });
    else if (fotoNova === null && !renum) batch.delete(fotoRef(num));
    batch.set(db.collection('log').doc(), { acao: novo ? 'Cadastro' : renum ? 'Edição e troca de número' : 'Edição', patrimonioId: num, descricao: desc, mudancas: mud, admin: adminNome, email: usuario.email, ts: Date.now() });
    prep.then(function () { return batch.commit(); }).then(function () {
      SV.toast(novo ? 'Patrimônio #' + num + ' cadastrado!' : 'Patrimônio #' + num + ' atualizado.');
      m.fechar();
      if (continuar) {
        var prox = proximoLivre(parseInt(num, 10) + 1); if (prox === num) prox = proximoLivre(parseInt(num, 10) + 2);
        abrirForm(null, { id: prox, categoria: dados.categoria, descricao: dados.descricao, marcaModelo: dados.marcaModelo, setor: dados.setor, responsavel: dados.responsavel, estado: dados.estado, situacao: dados.situacao, emprestavel: dados.emprestavel, prazoHoras: dados.prazoHoras, aquisicao: dados.aquisicao, valor: dados.valor });
      }
    }).catch(function (e) { pronto(); erro('Erro ao salvar: ' + e.message); });
  }
}
function excluirPatrimonio(p, modal) {
  if (U[p.id]) { SV.toast('Não é possível excluir: o patrimônio está em uso.', 'erro'); return; }
  SV.confirmar('Excluir definitivamente o patrimônio <b>#' + esc(p.id) + ' — ' + esc(p.descricao) + '</b>?<br><br><small style="color:var(--suave)">Dica: para manter o registro, edite e mude a Situação para <b>Baixado</b>. O histórico de movimentações é mantido nos dois casos.</small>', { titulo: 'Excluir patrimônio', ok: 'Excluir', perigo: true })
    .then(function (ok) {
      if (!ok) return;
      var b = db.batch();
      b.delete(db.collection('patrimonios').doc(p.id));
      if (p.temFoto) b.delete(db.collection('patrimonios_fotos').doc(p.id));
      b.set(db.collection('log').doc(), { acao: 'Exclusão', patrimonioId: p.id, descricao: p.descricao, mudancas: null, admin: adminNome, email: usuario.email, ts: Date.now() });
      b.commit().then(function () { if (modal) modal.fechar(); SV.toast('Patrimônio #' + p.id + ' excluído.'); }).catch(function (e) { SV.toast(e.message, 'erro'); });
    });
}

// ── COLABORADORES ──
var fc = { q: '', f: 'ativos' };
ABAS.colaboradores = function () {
  conteudo.innerHTML = '<div class="barra"><div class="busca">' + lupa() + '<input id="cl-q" type="search" placeholder="Buscar nome ou setor..." value="' + esc(fc.q) + '"></div>' +
    '<select id="cl-f">' + opcoes([['ativos', 'Ativos'], ['inativos', 'Inativos'], ['todos', 'Todos']], fc.f) + '</select>' +
    '<button class="btn btn-pri" id="cl-novo">＋ Novo colaborador</button></div>' +
    '<p class="ajuda" style="margin:-4px 0 12px">Para retirar ou devolver, o colaborador escolhe o próprio nome e digita o PIN de 4 números. Marque <b>uso contínuo</b> para quem fica com o aparelho o tempo todo (sem prazo de 12h).</p>' +
    '<div id="cl-lista"></div>';
  g('cl-q').oninput = function () { fc.q = this.value; atualizar(); };
  g('cl-f').onchange = function () { fc.f = this.value; atualizar(); };
  g('cl-novo').onclick = function () { abrirColab(null); };
  atualizar = function () {
    var q = SV.norm(fc.q), comUso = {};
    Object.keys(U).forEach(function (k) { if (U[k].colaboradorId) comUso[U[k].colaboradorId] = k; });
    var lista = C.filter(function (c) {
      if (fc.f === 'ativos' && c.ativo === false) return false;
      if (fc.f === 'inativos' && c.ativo !== false) return false;
      return !q || SV.norm(c.nome + ' ' + c.setor + ' ' + (c.matricula || '')).indexOf(q) > -1;
    });
    var el = g('cl-lista');
    if (!C.length) { el.innerHTML = '<div class="card vazio"><div class="ico">👥</div>Nenhum colaborador cadastrado.<br><br><button class="btn btn-pri" id="cl-novo2">＋ Cadastrar o primeiro</button></div>'; g('cl-novo2').onclick = function () { abrirColab(null); }; return; }
    if (!lista.length) { el.innerHTML = '<div class="card vazio">Ninguém encontrado.</div>'; return; }
    el.innerHTML = '<div class="card" style="overflow:hidden"><div class="linhas">' + lista.map(function (c) {
      var pid = comUso[c.id];
      return '<div class="linha clic" data-id="' + c.id + '"><span class="avatar"' + (c.ativo === false ? ' style="background:#B8C1BC"' : '') + '>' + esc(SV.iniciais(c.nome)) + '</span>' +
        '<div class="linha-corpo"><div class="linha-tit">' + esc(c.nome) +
        (c.semPrazo ? ' <span class="tag tag-verde">♾️ uso contínuo</span>' : '') + (!c.pinHash ? ' <span class="tag tag-lar">sem PIN</span>' : '') + (c.ativo === false ? ' <span class="tag">inativo</span>' : '') + '</div>' +
        '<div class="linha-sub">' + esc([c.setor, c.matricula ? 'Matrícula ' + c.matricula : ''].filter(Boolean).join(' · ')) + '</div></div>' +
        '<div class="linha-dir">' + (pid ? '<span class="tag tag-azul">com #' + esc(pid) + '</span>' : '') + '</div></div>';
    }).join('') + '</div></div>';
    el.querySelectorAll('[data-id]').forEach(function (r) { r.onclick = function () { abrirColab(C.find(function (c) { return c.id === r.dataset.id; })); }; });
  };
  atualizar();
};
function abrirColab(orig) {
  var novo = !orig, d = Object.assign({ nome: '', setor: '', matricula: '', semPrazo: false, ativo: true }, orig || {});
  var m = SV.modal({ titulo: novo ? 'Novo colaborador' : 'Editar colaborador', fecharFora: false });
  m.set('<div id="c-erro" class="erro-form oculto"></div>' +
    '<div class="campo"><label>Nome completo <span class="obr">*</span></label><input id="c-nome" maxlength="80" value="' + esc(d.nome) + '"></div>' +
    '<div class="lin2"><div class="campo"><label>Setor <span class="obr">*</span></label><input id="c-setor" list="dl-set-c" maxlength="60" value="' + esc(d.setor) + '"></div>' +
    '<div class="campo"><label>Matrícula</label><input id="c-mat" maxlength="20" placeholder="Opcional" value="' + esc(d.matricula) + '"></div></div>' +
    '<datalist id="dl-set-c">' + SV.config.setores.map(function (s) { return '<option value="' + esc(s) + '">'; }).join('') + '</datalist>' +
    '<div class="campo"><label>PIN (4 números) ' + (novo ? '<span class="obr">*</span>' : '') + '</label><input id="c-pin" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="' + (novo ? 'Ex: 2580' : (d.pinHash ? 'Deixe em branco para manter o atual' : 'Sem PIN definido')) + '">' +
    '<div class="ajuda">O colaborador usa o PIN para retirar e devolver. Não use datas de nascimento. O PIN fica guardado de forma protegida (não é possível ver depois, só trocar).</div></div>' +
    sw('c-sp', '♾️ Uso contínuo', 'Fica com o aparelho o tempo todo — sem prazo de devolução e sem alerta de atraso.', d.semPrazo) +
    sw('c-at', 'Ativo', 'Desative quem saiu da empresa (some da lista de retirada).', d.ativo !== false),
    (novo ? '' : '<button class="btn btn-perigo esq" data-del>🗑️</button>') + '<button class="btn btn-sec" data-c>Cancelar</button><button class="btn btn-pri" data-ok>💾 Salvar</button>');
  m.q('[data-c]').onclick = m.fechar;
  function erro(t) { var e = g('c-erro'); e.textContent = t; e.classList.remove('oculto'); }
  m.q('[data-ok]').onclick = function () {
    var nome = val('c-nome'), setor = val('c-setor'), pin = val('c-pin');
    if (nome.length < 3) return erro('Informe o nome completo.');
    if (!setor) return erro('Informe o setor.');
    if (pin && !/^\d{4}$/.test(pin)) return erro('O PIN deve ter exatamente 4 números.');
    if (novo && !pin) return erro('Defina um PIN de 4 números.');
    var dup = C.find(function (c) { return c.id !== d.id && SV.norm(c.nome) === SV.norm(nome); });
    if (dup) return erro('Já existe um colaborador com esse nome.');
    var ref = novo ? db.collection('colaboradores').doc() : db.collection('colaboradores').doc(orig.id);
    var dados = { nome: nome, setor: setor, matricula: val('c-mat'), semPrazo: chk('c-sp'), ativo: chk('c-at'), atualizadoEm: Date.now() };
    if (novo) dados.criadoEm = Date.now();
    var pronto = SV.ocupado(this);
    (pin ? SV.hashPin(ref.id, pin) : Promise.resolve(null)).then(function (h) {
      if (h) dados.pinHash = h;
      return ref.set(dados, { merge: true });
    }).then(function () { m.fechar(); SV.toast(novo ? nome + ' cadastrado(a)!' : 'Colaborador atualizado.'); })
      .catch(function (e) { pronto(); erro('Erro ao salvar: ' + e.message); });
  };
  if (m.q('[data-del]')) m.q('[data-del]').onclick = function () {
    var emUso = Object.keys(U).some(function (k) { return U[k].colaboradorId === orig.id; });
    if (emUso) { SV.toast('Este colaborador está com um patrimônio. Receba a devolução antes.', 'erro'); return; }
    SV.confirmar('Excluir <b>' + esc(orig.nome) + '</b>? O histórico dele é mantido.<br><small style="color:var(--suave)">Dica: você também pode apenas desativar.</small>', { titulo: 'Excluir colaborador', ok: 'Excluir', perigo: true })
      .then(function (ok) { if (ok) db.collection('colaboradores').doc(orig.id).delete().then(function () { m.fechar(); SV.toast('Colaborador excluído.'); }).catch(function (e) { SV.toast(e.message, 'erro'); }); });
  };
}

// ── HISTÓRICO ──
var fh = { sub: 'mov', per: '7', tipo: '', q: '' }, H = null, L = null;
ABAS.historico = function () {
  conteudo.innerHTML = '<div class="barra"><div class="segm"><button data-sub="mov">Movimentações</button><button data-sub="alt">Alterações</button></div></div>' +
    '<div class="barra" id="hs-barra"></div><div id="hs-lista"></div>';
  document.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { fh.sub = b.dataset.sub; montarSub(); }; });
  montarSub();
};
function montarSub() {
  document.querySelectorAll('[data-sub]').forEach(function (b) { b.classList.toggle('ativo', b.dataset.sub === fh.sub); });
  var barra = g('hs-barra');
  if (fh.sub === 'mov') {
    barra.innerHTML = '<select id="hs-per">' + opcoes([['1', 'Hoje'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['90', 'Últimos 90 dias'], ['0', 'Tudo (últimos 2.000)']], fh.per) + '</select>' +
      '<select id="hs-tipo">' + opcoes([['', 'Todos os tipos'], ['ret', 'Retiradas'], ['dev', 'Devoluções'], ['atraso', 'Com atraso'], ['problema', 'Com problema']], fh.tipo) + '</select>' +
      '<div class="busca">' + lupa() + '<input id="hs-q" type="search" placeholder="Nome, nº ou descrição..." value="' + esc(fh.q) + '"></div>' +
      '<button class="btn btn-sec btn-p" id="hs-csv">⬇️ Exportar</button>';
    g('hs-per').onchange = function () { fh.per = this.value; H = null; carregarMov(); };
    g('hs-tipo').onchange = function () { fh.tipo = this.value; renderMov(); };
    g('hs-q').oninput = function () { fh.q = this.value; renderMov(); };
    g('hs-csv').onclick = exportarMov;
    H = null; carregarMov();
  } else {
    barra.innerHTML = '<p class="ajuda">Cadastros, edições e exclusões feitas por administradores (últimas 300).</p>';
    carregarAlt();
  }
}
function carregarMov() {
  var el = g('hs-lista'); el.innerHTML = '<div class="carregando"><div class="spin"></div></div>';
  var q = db.collection('movimentacoes');
  if (fh.per !== '0') { var ini = new Date(); ini.setHours(0, 0, 0, 0); ini = ini.getTime() - (Number(fh.per) - 1) * 864e5; q = q.where('ts', '>=', ini); }
  q.orderBy('ts', 'desc').limit(2000).get().then(function (s) {
    H = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); }); renderMov();
  }).catch(function (e) { el.innerHTML = '<div class="aviso aviso-verm">Erro ao carregar: ' + esc(e.message) + '</div>'; });
}
function filtrarMov() {
  var q = SV.norm(fh.q.trim()), num = /^\d+$/.test(q) ? SV.pad(q) : null;
  return (H || []).filter(function (r) {
    var dev = String(r.tipo).indexOf('Devolu') === 0;
    if (fh.tipo === 'ret' && r.tipo !== 'Retirada') return false;
    if (fh.tipo === 'dev' && !dev) return false;
    if (fh.tipo === 'atraso' && !r.atraso) return false;
    if (fh.tipo === 'problema' && !r.problema) return false;
    if (!q) return true;
    if (num && r.patrimonioId === num) return true;
    return SV.norm([r.patrimonioId, r.patrimonioDesc, r.nome, r.setor, r.motivo, r.obs].join(' ')).indexOf(q) > -1;
  });
}
function renderMov() {
  var el = g('hs-lista'); if (!H) return;
  var lista = filtrarMov();
  if (!lista.length) { el.innerHTML = '<div class="card vazio"><div class="ico">📋</div>Nenhuma movimentação no período.</div>'; return; }
  el.innerHTML = '<p class="ajuda" style="margin-bottom:8px">' + lista.length + ' registro(s)</p><div class="card" style="overflow:hidden"><div class="linhas">' + lista.map(function (r) {
    var ret = r.tipo === 'Retirada', dev = String(r.tipo).indexOf('Devolu') === 0;
    var tag = ret ? '<span class="tag tag-azul">📤 Retirada</span>' : dev ? '<span class="tag tag-verde">📥 ' + esc(r.tipo) + '</span>' : '<span class="tag">' + esc(r.tipo) + '</span>';
    var extra = (r.atraso ? ' <span class="tag tag-verm">atraso</span>' : '') + (r.problema ? ' <span class="tag tag-lar">problema</span>' : '') + (r.legado ? ' <span class="tag">antigo</span>' : '');
    var det = [r.setor, r.motivo, r.obs, r.recebidoPor ? 'recebido por ' + r.recebidoPor : ''].filter(Boolean).join(' · ');
    return '<div class="linha">' + (r.foto ? '<img class="thumb" src="' + r.foto + '" data-foto="' + r.id + '">' : '<div class="ico-n">' + (ret ? '📤' : dev ? '📥' : '•') + '</div>') +
      '<div class="linha-corpo"><div class="linha-tit">' + SV.placa(r.patrimonioId || '?') + ' ' + esc(r.nome || '—') + ' ' + tag + extra + '</div>' +
      '<div class="linha-sub">' + esc(r.patrimonioDesc || '') + (det ? ' · ' + esc(det) : '') + '</div></div>' +
      '<div class="linha-dir"><span>' + SV.fmtDataHora(r.ts) + '</span>' + (r.duracaoMin != null ? '<span>⏱ ' + SV.fmtDur(r.duracaoMin) + '</span>' : '') + '</div></div>';
  }).join('') + '</div></div>';
  el.querySelectorAll('[data-foto]').forEach(function (i) {
    i.onclick = function () { var r = H.find(function (x) { return x.id === i.dataset.foto; }); SV.verFoto(r.foto, esc(r.nome) + ' — #' + esc(r.patrimonioId) + ' — ' + SV.fmtDataHora(r.ts)); };
  });
}
function exportarMov() {
  var linhas = [['Data', 'Hora', 'Patrimônio', 'Descrição', 'Tipo', 'Nome', 'Setor', 'Motivo', 'Observação', 'Duração', 'Atraso', 'Problema', 'Recebido por']];
  filtrarMov().forEach(function (r) {
    linhas.push([SV.fmtData(r.ts), SV.fmtHora(r.ts), r.patrimonioId, r.patrimonioDesc, r.tipo, r.nome, r.setor, r.motivo, r.obs, r.duracaoMin != null ? SV.fmtDur(r.duracaoMin) : '', r.atraso ? 'Sim' : '', r.problema ? 'Sim' : '', r.recebidoPor]);
  });
  baixarCSV('historico-patrimonio-' + new Date().toISOString().slice(0, 10) + '.csv', linhas);
}
function carregarAlt() {
  var el = g('hs-lista'); el.innerHTML = '<div class="carregando"><div class="spin"></div></div>';
  db.collection('log').orderBy('ts', 'desc').limit(300).get().then(function (s) {
    if (s.empty) { el.innerHTML = '<div class="card vazio">Nenhuma alteração registrada ainda.</div>'; return; }
    el.innerHTML = '<div class="card" style="overflow:hidden"><div class="linhas">' + s.docs.map(function (d) {
      var r = d.data(), mud = r.mudancas ? Object.keys(r.mudancas).map(function (k) { var v = r.mudancas[k]; return '<div>' + esc(k) + ': <s style="color:var(--vermelho)">' + esc(v.antes) + '</s> → <b style="color:var(--verde-esc)">' + esc(v.depois) + '</b></div>'; }).join('') : '';
      return '<div class="linha"><div class="ico-n">✏️</div><div class="linha-corpo"><div class="linha-tit">' + (r.patrimonioId ? SV.placa(r.patrimonioId) + ' ' : '') + esc(r.acao) + ' <span style="font-weight:500;color:var(--suave)">' + esc(r.descricao || '') + '</span></div>' +
        '<div class="linha-sub" style="white-space:normal">' + mud + '<div>por ' + esc(r.admin || r.email || '—') + '</div></div></div><div class="linha-dir">' + SV.fmtDataHora(r.ts) + '</div></div>';
    }).join('') + '</div></div>';
  }).catch(function (e) { el.innerHTML = '<div class="aviso aviso-verm">Erro: ' + esc(e.message) + '</div>'; });
}

// ── NOTIFICAÇÕES ──
var ICO_N = { retirada: ['📤', 'var(--azul-cl)'], devolucao: ['📥', 'var(--verde-cl)'], atraso: ['⏰', 'var(--vermelho-cl)'], problema: ['⚠️', 'var(--laranja-cl)'], sistema: ['ℹ️', 'var(--cinza-cl)'] };
function linhaNotif(n) {
  var i = ICO_N[n.tipo] || ICO_N.sistema;
  return '<div class="linha clic' + (n.lida ? '' : ' nao-lida') + '" data-n="' + n.id + '"><div class="ico-n" style="background:' + i[1] + '">' + i[0] + '</div>' +
    '<div class="linha-corpo"><div class="linha-tit">' + esc(n.titulo) + '</div><div class="linha-sub" style="white-space:normal">' + esc(n.texto) + '</div></div>' +
    '<div class="linha-dir">' + SV.quando(n.ts) + '</div></div>';
}
function ligarNotifs(el) {
  el.querySelectorAll('[data-n]').forEach(function (r) {
    r.onclick = function () { var n = N.find(function (x) { return x.id === r.dataset.n; }); if (n && !n.lida) db.collection('notificacoes').doc(n.id).update({ lida: true }).catch(function () { }); };
  });
}
ABAS.notificacoes = function () {
  conteudo.innerHTML = '<div class="barra" style="justify-content:space-between"><p class="ajuda" style="margin:0">Toque numa notificação para marcar como lida.</p><div style="display:flex;gap:6px">' +
    '<button class="btn btn-sec btn-p" id="nt-lidas">✓ Marcar todas como lidas</button><button class="btn btn-claro btn-p" id="nt-limpar">🗑️ Apagar lidas</button></div></div>' +
    '<div class="card" style="overflow:hidden"><div class="linhas" id="nt-lista"></div></div>';
  g('nt-lidas').onclick = function () {
    var b = db.batch(), n = 0; N.forEach(function (x) { if (!x.lida) { b.update(db.collection('notificacoes').doc(x.id), { lida: true }); n++; } });
    if (n) b.commit().catch(function (e) { SV.toast(e.message, 'erro'); });
  };
  g('nt-limpar').onclick = function () {
    var lidas = N.filter(function (x) { return x.lida; }); if (!lidas.length) { SV.toast('Nenhuma notificação lida para apagar.'); return; }
    SV.confirmar('Apagar ' + lidas.length + ' notificação(ões) já lida(s)?', { ok: 'Apagar', perigo: true }).then(function (ok) {
      if (!ok) return; var b = db.batch(); lidas.forEach(function (x) { b.delete(db.collection('notificacoes').doc(x.id)); }); b.commit().catch(function (e) { SV.toast(e.message, 'erro'); });
    });
  };
  atualizar = function () { var el = g('nt-lista'); el.innerHTML = N.length ? N.map(linhaNotif).join('') : '<div class="vazio"><div class="ico">🔔</div>Nenhuma notificação.</div>'; ligarNotifs(el); };
  atualizar();
};

// ── CONFIGURAÇÕES ──
ABAS.config = function () {
  var c = SV.config, nf = c.notificar;
  var permNav = !window.Notification ? 'Este navegador não suporta notificações.' : Notification.permission === 'granted' ? '✅ Ativadas neste navegador.' : Notification.permission === 'denied' ? '⛔ Bloqueadas — libere nas configurações do navegador.' : 'Ainda não ativadas.';
  var som = localStorage.getItem('sv_som') !== '0', notifNav = localStorage.getItem('sv_notif') !== '0';
  conteudo.innerHTML = '<div class="cfg-grid">' +
    // Regras
    '<div class="card card-pad"><h3>🔄 Retirada e devolução</h3><p class="desc">Regras para quem retira patrimônios emprestáveis.</p>' +
    '<div class="campo"><label>Prazo padrão de devolução (horas)</label><input id="cf-prazo" type="number" min="0" max="720" value="' + esc(c.prazoPadrao) + '"><div class="ajuda">Use 0 para sem prazo. Pode ser alterado por patrimônio, e colaboradores de "uso contínuo" nunca têm prazo.</div></div>' +
    sw('cf-foto', '📸 Exigir foto na retirada', 'Selfie de quem está retirando (fica só para o admin).', c.exigirFoto) +
    sw('cf-qr', '📷 Exigir QR Code na devolução', 'Obriga ir ao escritório e escanear o QR de devolução.', c.exigirQR) +
    sw('cf-av', '✍️ Permitir retirada sem cadastro', 'A pessoa digita nome e setor (sem PIN). Útil na transição.', c.permitirAvulso) +
    '<button class="btn btn-pri" id="cf-s1" style="margin-top:12px">💾 Salvar regras</button></div>' +
    // ntfy
    '<div class="card card-pad"><h3>📲 Notificações no celular</h3><p class="desc">Receba avisos no seu celular mesmo com o sistema fechado, pelo app gratuito <b>ntfy</b>.</p>' +
    '<ol class="passo-a-passo" style="margin-bottom:12px"><li>Instale o app <b>ntfy</b> (Play Store / App Store).</li><li>Toque em <b>+</b> e inscreva-se no tópico abaixo.</li><li>Toque em <b>Enviar teste</b> para conferir.</li></ol>' +
    '<div class="campo"><label>Tópico</label><div class="add-linha"><input class="inp" id="cf-topico" placeholder="Ex: superville-patrimonio-x7k2" value="' + esc(c.ntfyTopico) + '"><button class="btn btn-claro" id="cf-gerar">Gerar</button></div>' +
    '<div class="ajuda">Quem souber o nome do tópico recebe os avisos — use um nome difícil (o botão Gerar cria um). Deixe vazio para desativar.</div></div>' +
    sw('cf-n-ret', '📤 Retiradas', '', nf.retirada) + sw('cf-n-dev', '📥 Devoluções', '', nf.devolucao) + sw('cf-n-atr', '⏰ Atrasos', '', nf.atraso) + sw('cf-n-pb', '⚠️ Devolução com problema', '', nf.problema) +
    '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn btn-pri" id="cf-s2">💾 Salvar</button><button class="btn btn-sec" id="cf-teste">🔔 Enviar teste</button></div></div>' +
    // navegador
    '<div class="card card-pad"><h3>🖥️ Avisos neste navegador</h3><p class="desc">Com o painel admin aberto (ex: computador do escritório), aparece um aviso e toca um som a cada retirada, devolução ou atraso.</p>' +
    '<p style="font-size:14px;margin-bottom:10px">' + permNav + '</p>' +
    (window.Notification && Notification.permission === 'default' ? '<button class="btn btn-preto" id="cf-perm" style="margin-bottom:10px">Ativar avisos do navegador</button>' : '') +
    sw('cf-nav', 'Mostrar avisos do navegador', '', notifNav) + sw('cf-som', '🔊 Tocar som', '', som) + '</div>' +
    // QR
    '<div class="card card-pad"><h3>🔳 QR Code de devolução</h3><p class="desc">O QR que já está impresso no escritório continua valendo. Gere um novo apenas se achar que alguém copiou o código.</p>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn btn-preto" href="qr-devolucao.html" target="_blank">🖨️ Imprimir QR</a><button class="btn btn-perigo" id="cf-novoqr">Gerar novo QR</button></div></div>' +
    // listas
    '<div class="card card-pad"><h3>🏷️ Categorias e setores</h3><p class="desc">Opções que aparecem nos cadastros.</p>' +
    '<p class="rot">Categorias</p><div class="chip-ed" id="cf-cats"></div><div class="add-linha" style="margin-bottom:16px"><input class="inp" id="cf-cat-n" placeholder="Nova categoria"><button class="btn btn-claro" id="cf-cat-a">Adicionar</button></div>' +
    '<p class="rot">Setores</p><div class="chip-ed" id="cf-sets"></div><div class="add-linha"><input class="inp" id="cf-set-n" placeholder="Novo setor"><button class="btn btn-claro" id="cf-set-a">Adicionar</button></div>' +
    '<button class="btn btn-pri" id="cf-s3" style="margin-top:14px">💾 Salvar listas</button></div>' +
    // admins
    '<div class="card card-pad"><h3>🔐 Administradores</h3><p class="desc">Quem pode entrar no painel com e-mail e senha.</p><div class="linhas" id="cf-adms" style="margin-bottom:12px"><div class="carregando" style="padding:14px"><div class="spin spin-p"></div></div></div>' +
    '<details><summary class="link" style="cursor:pointer">＋ Adicionar administrador</summary><div style="margin-top:12px">' +
    '<div class="campo"><label>Nome</label><input id="ad-nome" maxlength="60"></div><div class="campo"><label>Usuário</label><input id="ad-email" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off" placeholder="Ex: maria"><div class="ajuda">Letras minúsculas e números, sem espaço.</div></div>' +
    '<div class="campo"><label>Senha inicial (mín. 6)</label><input id="ad-senha" type="text" autocomplete="off"><div class="ajuda">Passe o usuário e a senha para a pessoa. Ela pode trocar a senha depois em Minha conta.</div></div>' +
    '<button class="btn btn-pri" id="ad-add">Adicionar</button></div></details></div>' +
    // conta
    '<div class="card card-pad"><h3>👤 Minha conta</h3><p class="desc">Usuário: <b>' + esc(usuarioDe(usuario.email)) + '</b></p>' +
    '<div class="campo"><label>Senha atual</label><input id="mc-atual" type="password" autocomplete="current-password"></div>' +
    '<div class="lin2"><div class="campo"><label>Nova senha</label><input id="mc-nova" type="password" autocomplete="new-password"></div><div class="campo"><label>Repetir</label><input id="mc-rep" type="password" autocomplete="new-password"></div></div>' +
    '<button class="btn btn-sec" id="mc-ok">Alterar senha</button></div>' +
    // importação
    '<div class="card card-pad" id="cfg-importar"><h3>📥 Importar do sistema antigo</h3><p class="desc">Traz os celulares (dados.js + cadastrados no admin antigo, com as edições), os usos em andamento e o histórico de movimentações. Pode rodar mais de uma vez: o que já existe não é duplicado nem sobrescrito.</p>' +
    '<button class="btn btn-preto" id="imp-ok">Importar agora</button><div class="log-imp oculto" id="imp-log"></div></div>' +
    '</div>';

  // salvar regras
  g('cf-s1').onclick = function () {
    var pz = Number(val('cf-prazo')); if (isNaN(pz) || pz < 0) { SV.toast('Prazo inválido.', 'erro'); return; }
    salvarCfg(this, { prazoPadrao: pz, exigirFoto: chk('cf-foto'), exigirQR: chk('cf-qr'), permitirAvulso: chk('cf-av') }, 'Regras de retirada/devolução');
  };
  g('cf-gerar').onclick = function () { g('cf-topico').value = 'superville-patrimonio-' + Math.random().toString(36).slice(2, 8) + Math.random().toString(36).slice(2, 6); };
  g('cf-s2').onclick = function () {
    var t = val('cf-topico').replace(/[^A-Za-z0-9_-]/g, '');
    g('cf-topico').value = t;
    salvarCfg(this, { ntfyTopico: t, notificar: { retirada: chk('cf-n-ret'), devolucao: chk('cf-n-dev'), atraso: chk('cf-n-atr'), problema: chk('cf-n-pb') } }, 'Notificações');
  };
  g('cf-teste').onclick = function () {
    var t = val('cf-topico').replace(/[^A-Za-z0-9_-]/g, '');
    if (!t) { SV.toast('Informe o tópico primeiro.', 'erro'); return; }
    fetch('https://ntfy.sh/', { method: 'POST', body: JSON.stringify({ topic: t, title: '🔔 Teste — Patrimônio SuperVille', message: 'As notificações estão funcionando!', tags: ['white_check_mark'] }) })
      .then(function (r) { SV.toast(r.ok ? 'Teste enviado! Confira o app ntfy.' : 'O ntfy recusou o envio (' + r.status + ').', r.ok ? '' : 'erro'); })
      .catch(function () { SV.toast('Não foi possível enviar o teste.', 'erro'); });
  };
  if (g('cf-perm')) g('cf-perm').onclick = function () { Notification.requestPermission().then(function () { abrirAba('config'); }); };
  g('cf-nav').onchange = function () { localStorage.setItem('sv_notif', this.checked ? '1' : '0'); };
  g('cf-som').onchange = function () { localStorage.setItem('sv_som', this.checked ? '1' : '0'); if (this.checked) bip(); };
  g('cf-novoqr').onclick = novoQR;

  // listas
  var cats = c.categorias.slice(), sets = c.setores.slice();
  function chips(id, arr) {
    var el = g(id);
    el.innerHTML = arr.map(function (x, i) { return '<span>' + esc(x) + '<button data-i="' + i + '" aria-label="Remover">×</button></span>'; }).join('');
    el.querySelectorAll('button').forEach(function (b) { b.onclick = function () { arr.splice(Number(b.dataset.i), 1); chips(id, arr); }; });
  }
  function add(inp, id, arr) { var v = val(inp); if (!v) return; if (arr.some(function (x) { return SV.norm(x) === SV.norm(v); })) { SV.toast('Já existe.'); return; } arr.push(v); arr.sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); }); g(inp).value = ''; chips(id, arr); }
  chips('cf-cats', cats); chips('cf-sets', sets);
  g('cf-cat-a').onclick = function () { add('cf-cat-n', 'cf-cats', cats); };
  g('cf-set-a').onclick = function () { add('cf-set-n', 'cf-sets', sets); };
  g('cf-cat-n').onkeydown = function (e) { if (e.key === 'Enter') add('cf-cat-n', 'cf-cats', cats); };
  g('cf-set-n').onkeydown = function (e) { if (e.key === 'Enter') add('cf-set-n', 'cf-sets', sets); };
  g('cf-s3').onclick = function () { if (!cats.length) { SV.toast('Mantenha ao menos uma categoria.', 'erro'); return; } salvarCfg(this, { categorias: cats, setores: sets }, 'Categorias e setores'); };

  // admins
  function carregarAdms() {
    db.collection('admins').get().then(function (s) {
      g('cf-adms').innerHTML = s.docs.map(function (d) {
        var eu = d.id === String(usuario.email).toLowerCase();
        return '<div class="linha" style="padding:8px 0"><span class="avatar" style="width:32px;height:32px;font-size:12px">' + esc(SV.iniciais(d.data().nome || d.id)) + '</span><div class="linha-corpo"><div class="linha-tit">' + esc(d.data().nome || d.id) + (eu ? ' <span class="tag">você</span>' : '') + '</div><div class="linha-sub">Usuário: ' + esc(usuarioDe(d.id)) + '</div></div>' +
          (eu ? '' : '<button class="btn btn-claro btn-p" data-rm="' + esc(d.id) + '">Remover</button>') + '</div>';
      }).join('');
      g('cf-adms').querySelectorAll('[data-rm]').forEach(function (b) {
        b.onclick = function () {
          SV.confirmar('Remover o acesso de <b>' + esc(usuarioDe(b.dataset.rm)) + '</b> ao painel?', { ok: 'Remover', perigo: true }).then(function (ok) {
            if (ok) db.collection('admins').doc(b.dataset.rm).delete().then(function () { log('Administrador removido', '', usuarioDe(b.dataset.rm)); carregarAdms(); }).catch(function (e) { SV.toast(e.message, 'erro'); });
          });
        };
      });
    }).catch(function (e) { g('cf-adms').innerHTML = '<div class="aviso aviso-verm">' + esc(e.message) + '</div>'; });
  }
  carregarAdms();
  previaUsuario(g('ad-email'), g('ad-email').nextElementSibling);
  g('ad-add').onclick = function () {
    var nome = val('ad-nome'), us = limparUsuario(val('ad-email')), email = emailDe(us), senha = g('ad-senha').value;
    if (!nome || us.length < 3) { SV.toast('Informe o nome e um usuário com pelo menos 3 letras ou números.', 'erro'); return; }
    var pronto = SV.ocupado(this, 'Adicionando...');
    var sec = firebase.apps.find(function (a) { return a.name === 'sec'; }) || firebase.initializeApp(SV.FB, 'sec');
    var criar = senha.length >= 6
      ? sec.auth().createUserWithEmailAndPassword(email, senha).catch(function (e) {
        if (e.code !== 'auth/email-already-in-use') throw e;
        SV.toast('Esse usuário já existia: o acesso foi liberado de novo com a senha antiga dele.', 'aviso');
      })
      : Promise.reject({ code: 'auth/weak-password' });
    criar.then(function () { return sec.auth().signOut(); })
      .then(function () { return db.collection('admins').doc(email).set({ nome: nome, criadoEm: Date.now(), criadoPor: adminNome }); })
      .then(function () { log('Administrador adicionado', '', us); SV.toast(nome + ' agora é administrador (usuário: ' + us + ').'); ['ad-nome', 'ad-email', 'ad-senha'].forEach(function (i) { g(i).value = ''; }); carregarAdms(); })
      .catch(function (e) { SV.toast(msgAuth(e), 'erro'); }).then(pronto);
  };

  // senha
  g('mc-ok').onclick = function () {
    var at = g('mc-atual').value, nv = g('mc-nova').value;
    if (nv.length < 6) { SV.toast('A nova senha precisa ter pelo menos 6 caracteres.', 'erro'); return; }
    if (nv !== g('mc-rep').value) { SV.toast('As senhas não conferem.', 'erro'); return; }
    var pronto = SV.ocupado(this, 'Alterando...');
    usuario.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(usuario.email, at))
      .then(function () { return usuario.updatePassword(nv); })
      .then(function () { SV.toast('Senha alterada!'); ['mc-atual', 'mc-nova', 'mc-rep'].forEach(function (i) { g(i).value = ''; }); })
      .catch(function (e) { SV.toast(msgAuth(e), 'erro'); }).then(pronto);
  };

  g('imp-ok').onclick = function () { importarAntigo(this); };
};
function salvarCfg(btn, dados, nome) {
  var pronto = SV.ocupado(btn);
  db.collection('config').doc('geral').set(dados, { merge: true })
    .then(function () { log('Configuração alterada', '', nome); SV.toast('Salvo!'); })
    .catch(function (e) { SV.toast('Erro: ' + e.message, 'erro'); }).then(pronto);
}
function novoQR() {
  SV.confirmar('Gerar um <b>novo QR Code de devolução</b>?<br><br>O QR antigo <b>para de funcionar na hora</b> e você precisará imprimir e fixar o novo no escritório.', { titulo: 'Novo QR de devolução', ok: 'Gerar novo', perigo: true }).then(function (ok) {
    if (!ok) return;
    var tk = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
    SV.sha256(SV.QR_PREFIXO + tk).then(function (h) {
      var b = db.batch();
      b.set(db.collection('config').doc('privado'), { qrToken: tk, atualizadoEm: Date.now() }, { merge: true });
      b.set(db.collection('config').doc('geral'), { qrHash: h }, { merge: true });
      return b.commit();
    }).then(function () { log('Novo QR de devolução gerado', '', ''); SV.toast('Novo QR gerado. Imprima e fixe no escritório.'); window.open('qr-devolucao.html', '_blank'); })
      .catch(function (e) { SV.toast(e.message, 'erro'); });
  });
}

// ============================================================
// IMPORTAÇÃO DO SISTEMA ANTIGO
// ============================================================
var BASE_ANTIGA = [
  { id: '001', equipamento: 'Celular', modelo: 'Samsung Galaxy A15', imei: '353410790381481', serie: 'RZ8N803WZYB', setor: 'Prevenção', responsavel: 'José Arthur', dataCadastro: '02/04/2026', observacoes: 'Aparelho com capa preta. Sem avarias.' },
  { id: '002', equipamento: 'Celular', modelo: 'Samsung Galaxy A15', imei: '353410790381499', serie: 'RZ8N803WZYC', setor: 'Operações', responsavel: 'Mariana Costa', dataCadastro: '02/04/2026', observacoes: 'Aparelho com película protetora.' },
  { id: '003', equipamento: 'Celular', modelo: 'Motorola Moto G54', imei: '490154203237518', serie: 'ZY226WPNRD', setor: 'Logística', responsavel: 'Carlos Eduardo', dataCadastro: '03/04/2026', observacoes: 'Aparelho com capa transparente.' },
  { id: '004', equipamento: 'Celular', modelo: 'Motorola Moto G54', imei: '490154203237526', serie: 'ZY226WPNRE', setor: 'Administrativo', responsavel: 'Fernanda Lima', dataCadastro: '03/04/2026', observacoes: 'Aparelho sem acessórios.' },
  { id: '005', equipamento: 'Celular', modelo: 'iPhone 13', imei: '357284991823764', serie: 'DNPXQ2XLMN', setor: 'Diretoria', responsavel: 'Roberto Alves', dataCadastro: '04/04/2026', observacoes: 'Capa couro marrom.' },
  { id: '006', equipamento: 'Celular', modelo: 'iPhone 13', imei: '357284991823772', serie: 'DNPXQ2XLMO', setor: 'Comercial', responsavel: 'Amanda Souza', dataCadastro: '04/04/2026', observacoes: 'Capa azul. Chip Vivo corporativo.' },
  { id: '007', equipamento: 'Celular', modelo: 'Xiaomi Redmi Note 13', imei: '861742052384920', serie: 'XM2023A0071', setor: 'TI', responsavel: 'Lucas Martins', dataCadastro: '05/04/2026', observacoes: 'Tela trincada. Em assistência técnica.' },
  { id: '008', equipamento: 'Celular', modelo: 'Samsung Galaxy A55', imei: '354891073628450', serie: 'R58R502ABCD', setor: 'RH', responsavel: 'Patrícia Nunes', dataCadastro: '06/04/2026', observacoes: 'Capa cinza. Chip TIM corporativo.' },
  { id: '009', equipamento: 'Celular', modelo: 'Samsung Galaxy A55', imei: '354891073628468', serie: 'R58R502ABCE', setor: 'Financeiro', responsavel: 'Thiago Barbosa', dataCadastro: '07/04/2026', observacoes: 'Aparelho novo. Não alocado.' },
  { id: '010', equipamento: 'Celular', modelo: 'Motorola Edge 30', imei: '862104053719284', serie: 'ZY22BQKPW1', setor: 'Jurídico', responsavel: 'Beatriz Ferreira', dataCadastro: '08/04/2026', observacoes: 'Película 3D. Chip Claro corporativo.' }
];
function importarAntigo(btn) {
  var el = g('imp-log'); el.classList.remove('oculto'); el.textContent = '';
  var w = function (t) { el.textContent += t + '\n'; el.scrollTop = el.scrollHeight; };
  var pronto = SV.ocupado(btn, 'Importando...');
  var col = function (n) { return db.collection(n).get().catch(function (e) { w('  (não foi possível ler ' + n + ': ' + e.message + ')'); return { docs: [], forEach: function () { } }; }); };
  var mapa = {}, ov = {}, existentes = {}, usosExist = {}, cont = { p: 0, u: 0, h: 0 };
  var agora = Date.now();

  async function commitEmLotes(ops) {
    for (var i = 0; i < ops.length; i += 400) {
      var b = db.batch(); ops.slice(i, i + 400).forEach(function (o) { b.set(o[0], o[1]); }); await b.commit();
    }
  }
  (async function () {
    w('Lendo dados do sistema antigo...');
    var r = await Promise.all([col('patrimonios_extra'), col('patrimonios_override'), col('usos_ativos'), col('patrimonios'), col('usos')]);
    r[1].forEach(function (d) { ov[d.id] = d.data(); });
    r[3].forEach(function (d) { existentes[d.id] = 1; });
    r[4].forEach(function (d) { usosExist[d.id] = 1; });
    BASE_ANTIGA.forEach(function (p) { if (!(ov[p.id] && ov[p.id].excluido)) mapa[p.id] = Object.assign({}, p, ov[p.id] || {}); });
    r[0].forEach(function (d) { var p = d.data(); if (p.id && !mapa[p.id]) mapa[p.id] = Object.assign({}, p, ov[p.id] || {}); });
    w('Encontrados ' + Object.keys(mapa).length + ' patrimônios no sistema antigo.');

    var ops = [];
    Object.keys(mapa).forEach(function (id0) {
      var id = SV.pad(id0), o = mapa[id0];
      if (!id || existentes[id]) return;
      var equip = o.equipamento || 'Celular';
      ops.push([db.collection('patrimonios').doc(id), {
        numero: id, descricao: equip, categoria: /celular|smartphone|telefone/i.test(equip) ? 'Celular' : 'Outro',
        marcaModelo: o.modelo || '', serie: o.serie || '', imei: o.imei || '', setor: o.setor || '', responsavel: o.responsavel || '',
        estado: 'Bom', situacao: o.statusManual === 'Manutenção' ? 'Manutenção' : 'Ativo', emprestavel: true, prazoHoras: null,
        aquisicao: '', valor: null, obs: [o.observacoes, o.cor].filter(Boolean).join(' · '), thumb: null, temFoto: false,
        criadoEm: agora, criadoPor: adminNome, atualizadoEm: agora, atualizadoPor: adminNome, origem: 'sistema antigo', dataCadastroAntigo: o.dataCadastro || ''
      }]);
      cont.p++;
    });
    await commitEmLotes(ops);
    w('✓ ' + cont.p + ' patrimônio(s) importado(s)' + (Object.keys(existentes).length ? ' (os já existentes foram mantidos)' : '') + '.');

    ops = [];
    var pzH = Number(SV.config.prazoPadrao) || 12;
    r[2].forEach(function (d) {
      var u = d.data(), id = SV.pad(d.id);
      if (!id || usosExist[id] || !(mapa[d.id] || existentes[id])) return;
      var ini = u.ts || agora;
      ops.push([db.collection('usos').doc(id), {
        patrimonioId: id, patrimonioDesc: (mapa[d.id] && mapa[d.id].equipamento) || 'Celular', colaboradorId: null,
        nome: u.nome || '?', setor: u.setor || '', motivo: u.motivo || '', inicio: ini, prazo: ini + pzH * 36e5,
        movId: null, avulso: true, legado: true, atrasoNotificado: ini + pzH * 36e5 < agora
      }]);
      cont.u++;
    });
    await commitEmLotes(ops);
    w('✓ ' + cont.u + ' uso(s) em andamento importado(s). Esses podem ser devolvidos só com o QR (sem PIN).');

    w('Importando histórico de movimentações...');
    var ids = Object.keys(mapa);
    for (var i = 0; i < ids.length; i++) {
      var s = await db.collection('historico').doc(ids[i]).collection('movimentacoes').get().catch(function () { return { docs: [] }; });
      ops = s.docs.map(function (d) {
        var h = d.data(), t = String(h.tipo || ''), pid = SV.pad(ids[i]);
        var tipo = t === 'Retirada' ? 'Retirada' : t.indexOf('Aguardando') > -1 ? 'Liberação de atraso' : t.indexOf('Devolu') === 0 ? 'Devolução' : (t || 'Registro');
        return [db.collection('movimentacoes').doc('legado_' + pid + '_' + d.id), {
          tipo: tipo, patrimonioId: pid, patrimonioDesc: mapa[ids[i]].equipamento || 'Celular', colaboradorId: null,
          nome: h.nome || '', setor: h.setor || '', motivo: h.motivo || '', obs: '', atraso: /atraso/i.test(t) && tipo === 'Devolução',
          problema: false, ts: h.ts || 0, legado: true
        }];
      });
      await commitEmLotes(ops); cont.h += ops.length;
    }
    w('✓ ' + cont.h + ' registro(s) de histórico importado(s) (sem CPF — por segurança o CPF não é trazido).');

    if (!SV.configExiste) {
      var b = db.batch();
      b.set(db.collection('config').doc('geral'), Object.assign({}, SV.CONFIG_PADRAO, { qrHash: SV.QR_HASH_PADRAO }), { merge: true });
      b.set(db.collection('config').doc('privado'), { qrToken: SV.QR_TOKEN_PADRAO }, { merge: true });
      await b.commit();
      w('✓ Configurações iniciais criadas (QR de devolução antigo mantido).');
    }
    await log('Importação do sistema antigo', '', cont.p + ' patrimônios, ' + cont.u + ' usos, ' + cont.h + ' movimentações');
    w('\n🎉 Concluído! Próximo passo: cadastre os colaboradores na aba Colaboradores.');
    SV.toast('Importação concluída!');
  })().catch(function (e) { w('❌ Erro: ' + e.message); SV.toast('Erro na importação: ' + e.message, 'erro'); }).then(pronto);
}

})();
