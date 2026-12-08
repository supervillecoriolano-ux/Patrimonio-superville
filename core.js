/* ============================================================
   SuperVille — Controle de Patrimônio v2
   core.js — núcleo compartilhado por todas as páginas
   ============================================================ */
(function () {
'use strict';

// ── Domínios permitidos ──
var DOMINIOS = ['supervillecoriolano-ux.github.io', 'localhost', '127.0.0.1'];
if (!DOMINIOS.some(function (d) { return location.hostname === d || location.hostname.endsWith('.' + d); })) {
  document.documentElement.innerHTML = '<body style="margin:0;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#111;color:#fff;text-align:center"><div><div style="font-size:56px">🔒</div><h1 style="color:#e74c3c">Acesso negado</h1><p style="color:#999">Sistema de uso exclusivo da SuperVille Supermercado.</p></div></body>';
  throw new Error('SV:DOMINIO');
}

// ── Firebase (mesmo projeto de sempre) ──
var FB = {
  apiKey: 'AIzaSyAx5JDvXmZUNEVp9bS84G80vhR9rWHoKnY',
  authDomain: 'patrimonio-99fe6.firebaseapp.com',
  projectId: 'patrimonio-99fe6',
  storageBucket: 'patrimonio-99fe6.firebasestorage.app',
  messagingSenderId: '994380572702',
  appId: '1:994380572702:web:db6255b447dae636c2e60f'
};
firebase.initializeApp(FB);
var db = firebase.firestore();

var SV = window.SV = { db: db, FB: FB, VERSAO: '2.0' };

// QR de devolução antigo (o que já está impresso no escritório continua valendo)
SV.QR_PREFIXO = 'SVQR-DEV:';
SV.QR_TOKEN_PADRAO = 'e0cee687-8a98-4f58-8fef-ac1137c7abf7';
SV.QR_HASH_PADRAO = '76cc61b9a8adb14cb07b92f3f6aa33dd8b7bb2ecdca0150b85743fe4bf1d2663';

SV.CATEGORIAS_PADRAO = ['Celular', 'Tablet', 'Notebook / Computador', 'Impressora', 'Rádio comunicador', 'Balança', 'Equipamento de loja', 'Eletrodoméstico', 'Móvel', 'Ferramenta', 'Veículo', 'Outro'];
SV.SETORES_PADRAO = ['Administrativo', 'Açougue', 'Comercial', 'Depósito', 'Diretoria', 'Financeiro', 'Frente de caixa', 'Hortifruti', 'Jurídico', 'Logística', 'Operações', 'Padaria', 'Prevenção', 'RH', 'TI'];
SV.MOTIVOS = ['Ronda', 'Inventário', 'Atendimento', 'Recebimento', 'Reunião', 'Uso no setor'];
SV.CATS_CARREGAR = ['Celular', 'Tablet', 'Rádio comunicador', 'Notebook / Computador'];

SV.CONFIG_PADRAO = {
  prazoPadrao: 12,
  exigirFoto: true,
  exigirQR: true,
  permitirAvulso: false,
  ntfyTopico: '',
  notificar: { retirada: true, devolucao: true, atraso: true, problema: true },
  qrHash: null,
  categorias: SV.CATEGORIAS_PADRAO.slice(),
  setores: SV.SETORES_PADRAO.slice()
};
SV.config = JSON.parse(JSON.stringify(SV.CONFIG_PADRAO));
SV.configExiste = false;

SV.ouvirConfig = function (cb) {
  return db.collection('config').doc('geral').onSnapshot(function (s) {
    var d = s.exists ? s.data() : {};
    SV.config = Object.assign({}, SV.CONFIG_PADRAO, d);
    SV.config.notificar = Object.assign({}, SV.CONFIG_PADRAO.notificar, d.notificar || {});
    if (!Array.isArray(SV.config.categorias) || !SV.config.categorias.length) SV.config.categorias = SV.CATEGORIAS_PADRAO.slice();
    if (!Array.isArray(SV.config.setores) || !SV.config.setores.length) SV.config.setores = SV.SETORES_PADRAO.slice();
    SV.configExiste = s.exists;
    if (cb) cb(SV.config);
  }, function (e) { console.warn('config', e); if (cb) cb(SV.config); });
};

// ── Utilidades ──
SV.esc = function (s) {
  return s == null ? '' : String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
};
SV.norm = function (s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); };
SV.pad = function (n) { var d = String(n == null ? '' : n).replace(/\D/g, ''); return d ? String(parseInt(d, 10)).padStart(3, '0') : ''; };
SV.fmtHora = function (ts) { return ts ? new Date(ts).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—'; };
SV.fmtData = function (ts) { return ts ? new Date(ts).toLocaleDateString('pt-BR') : '—'; };
SV.fmtDataHora = function (ts) { return ts ? SV.fmtData(ts) + ' ' + SV.fmtHora(ts) : '—'; };
SV.fmtDur = function (min) {
  min = Math.max(0, Math.round(min));
  var d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  if (d) return d + 'd ' + h + 'h';
  if (h) return h + 'h' + (m ? ' ' + m + 'min' : '');
  return m + 'min';
};
SV.desde = function (ts) { return SV.fmtDur((Date.now() - ts) / 60000); };
SV.quando = function (ts) {
  if (!ts) return '—';
  var d = new Date(ts), hoje = new Date(), ontem = new Date(Date.now() - 864e5);
  if (d.toDateString() === hoje.toDateString()) return 'Hoje ' + SV.fmtHora(ts);
  if (d.toDateString() === ontem.toDateString()) return 'Ontem ' + SV.fmtHora(ts);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + SV.fmtHora(ts);
};
SV.iniciais = function (nome) {
  var p = String(nome || '?').trim().split(/\s+/);
  return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
};
SV.primeiroNome = function (nome) { return String(nome || '').trim().split(/\s+/)[0] || ''; };
SV.sha256 = function (txt) {
  return crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt)).then(function (b) {
    return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
  });
};
SV.hashPin = function (colabId, pin) { return SV.sha256('svpin:' + colabId + ':' + pin); };
SV.pbkdf2 = function (senha, salt) {
  var enc = new TextEncoder();
  return crypto.subtle.importKey('raw', enc.encode(senha), 'PBKDF2', false, ['deriveBits']).then(function (k) {
    return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 100000, hash: 'SHA-256' }, k, 256);
  }).then(function (b) { return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''); });
};
SV.novoSalt = function () { var a = new Uint8Array(16); crypto.getRandomValues(a); return Array.from(a).map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''); };
// Primeiro acesso de administrador (a senha não fica no código, só o hash)
SV.ADMIN_PADRAO = { id: 'airton gabriel', nome: 'Airton Gabriel', salt: 'fbcf1629802732618447f95197652a7a', hash: 'f510bc667f2c08054dbacba801bdc3c9fd8cb8b1a0ea46ced1d60ed76b84e036' };
SV.idUsuario = function (u) { return SV.norm(u).trim().replace(/\s+/g, ' '); };
SV.urlBase = function () { return location.origin + location.pathname.replace(/[^/]*$/, ''); };
SV.param = function (n) { return new URLSearchParams(location.search).get(n); };
SV.ordenar = function (mapa) {
  return Object.keys(mapa).map(function (k) { return mapa[k]; }).sort(function (a, b) { return (parseInt(a.id, 10) || 0) - (parseInt(b.id, 10) || 0); });
};
SV.icone = function (cat) {
  return { 'Celular': '📱', 'Tablet': '📱', 'Notebook / Computador': '💻', 'Impressora': '🖨️', 'Rádio comunicador': '📻', 'Balança': '⚖️', 'Equipamento de loja': '🛒', 'Eletrodoméstico': '🔌', 'Móvel': '🪑', 'Ferramenta': '🔧', 'Veículo': '🚚' }[cat] || '📦';
};
SV.fotoOuIcone = function (p) {
  return p.thumb ? '<img src="' + p.thumb + '" alt="" loading="lazy">' : SV.icone(p.categoria);
};

// ── Status ──
SV.STATUS = {
  disp: { t: 'Disponível', c: 'st-disp' },
  uso: { t: 'Em uso', c: 'st-uso' },
  atraso: { t: 'Atrasado', c: 'st-atraso' },
  manut: { t: 'Manutenção', c: 'st-manut' },
  baixa: { t: 'Baixado', c: 'st-baixa' },
  fixo: { t: 'Ativo', c: 'st-fixo' }
};
SV.atrasado = function (u) { return !!(u && u.prazo && Date.now() > u.prazo); };
SV.statusDe = function (p, u) {
  if (p.situacao === 'Baixado') return 'baixa';
  if (u) return SV.atrasado(u) ? 'atraso' : 'uso';
  if (p.situacao === 'Manutenção') return 'manut';
  return p.emprestavel ? 'disp' : 'fixo';
};
SV.pill = function (k) { var s = SV.STATUS[k] || SV.STATUS.fixo; return '<span class="pill ' + s.c + '">' + s.t + '</span>'; };
SV.placa = function (num, cls) { return '<span class="placa ' + (cls || '') + '">' + SV.esc(num) + '</span>'; };
SV.prazoHoras = function (p, colab) {
  if (colab && colab.semPrazo) return 0;
  if (p && p.prazoHoras !== undefined && p.prazoHoras !== null && p.prazoHoras !== '') return Number(p.prazoHoras) || 0;
  return Number(SV.config.prazoPadrao) || 0;
};
SV.textoPrazo = function (u) {
  if (!u.prazo) return 'Uso contínuo (sem prazo)';
  var falta = (u.prazo - Date.now()) / 60000;
  if (falta < 0) return 'Atrasado há ' + SV.fmtDur(-falta);
  return 'Devolver até ' + (new Date(u.prazo).toDateString() === new Date().toDateString() ? SV.fmtHora(u.prazo) : SV.fmtDataHora(u.prazo));
};

// ── Toast ──
SV.toast = function (msg, tipo) {
  var box = document.querySelector('.toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; document.body.appendChild(box); }
  var t = document.createElement('div');
  t.className = 'toast' + (tipo ? ' ' + tipo : '');
  t.textContent = msg;
  box.appendChild(t);
  requestAnimationFrame(function () { t.classList.add('ver'); });
  setTimeout(function () { t.classList.remove('ver'); setTimeout(function () { t.remove(); }, 300); }, tipo === 'erro' ? 4500 : 3000);
};

// ── Modal ──
SV.modal = function (o) {
  o = o || {};
  var fundo = document.createElement('div');
  fundo.className = 'modal-fundo';
  fundo.innerHTML = '<div class="modal ' + (o.classe || '') + '" role="dialog" aria-modal="true"><div class="modal-topo"><h3></h3><button class="modal-x" aria-label="Fechar">×</button></div><div class="modal-corpo"></div><div class="modal-rodape"></div></div>';
  document.body.appendChild(fundo);
  document.body.style.overflow = 'hidden';
  var el = fundo.querySelector('.modal'), corpo = fundo.querySelector('.modal-corpo'), rodape = fundo.querySelector('.modal-rodape');
  var aoFechar = [], fechado = false;
  var api = {
    el: el, corpo: corpo, rodape: rodape,
    titulo: function (t) { fundo.querySelector('h3').textContent = t; return api; },
    set: function (htmlCorpo, htmlRodape) { corpo.innerHTML = htmlCorpo || ''; rodape.innerHTML = htmlRodape || ''; corpo.scrollTop = 0; return api; },
    q: function (sel) { return el.querySelector(sel); },
    qa: function (sel) { return el.querySelectorAll(sel); },
    carregando: function (txt) { api.set('<div class="carregando"><div class="spin"></div><span>' + SV.esc(txt || 'Carregando...') + '</span></div>'); },
    aoFechar: function (fn) { aoFechar.push(fn); return api; },
    fechar: function () {
      if (fechado) return; fechado = true;
      aoFechar.forEach(function (fn) { try { fn(); } catch (e) { } });
      document.removeEventListener('keydown', esc);
      fundo.classList.remove('aberto');
      setTimeout(function () { fundo.remove(); if (!document.querySelector('.modal-fundo')) document.body.style.overflow = ''; }, 200);
    }
  };
  function esc(e) { if (e.key === 'Escape' && fundo === Array.from(document.querySelectorAll('.modal-fundo')).pop()) api.fechar(); }
  document.addEventListener('keydown', esc);
  fundo.querySelector('.modal-x').onclick = api.fechar;
  if (o.fecharFora !== false) fundo.addEventListener('mousedown', function (e) { if (e.target === fundo) api.fechar(); });
  api.titulo(o.titulo || '');
  if (o.corpo !== undefined) api.set(o.corpo, o.rodape);
  requestAnimationFrame(function () { fundo.classList.add('aberto'); });
  return api;
};
SV.confirmar = function (msg, o) {
  o = o || {};
  return new Promise(function (res) {
    var ok = false;
    var m = SV.modal({ titulo: o.titulo || 'Confirmar', corpo: '<p style="font-size:15px;line-height:1.5">' + msg + '</p>',
      rodape: '<button class="btn btn-sec" data-n>Cancelar</button><button class="btn ' + (o.perigo ? 'btn-perigo' : 'btn-pri') + '" data-s>' + SV.esc(o.ok || 'Confirmar') + '</button>' });
    m.aoFechar(function () { res(ok); });
    m.q('[data-n]').onclick = m.fechar;
    m.q('[data-s]').onclick = function () { ok = true; m.fechar(); };
  });
};
SV.verFoto = function (src, legenda) {
  SV.modal({ titulo: 'Foto', corpo: '<img class="foto-grande" src="' + src + '" alt="">' + (legenda ? '<p style="margin-top:12px;color:var(--suave);font-size:14px">' + legenda + '</p>' : '') });
};
SV.ocupado = function (btn, txt) {
  if (!btn) return function () { };
  var orig = btn.innerHTML; btn.disabled = true;
  btn.innerHTML = '<span class="spin spin-p" style="border-top-color:currentColor"></span> ' + SV.esc(txt || 'Salvando...');
  return function () { btn.disabled = false; btn.innerHTML = orig; };
};

// ── Imagens ──
SV.comprimir = function (fonte, max, qual) {
  max = max || 800; qual = qual || 0.72;
  return new Promise(function (res, rej) {
    var img = new Image(), url = typeof fonte === 'string' ? fonte : URL.createObjectURL(fonte);
    img.onload = function () {
      var k = Math.min(1, max / Math.max(img.width, img.height));
      var c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      if (typeof fonte !== 'string') URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', qual));
    };
    img.onerror = rej;
    img.src = url;
  });
};

// ── Câmera ──
SV.Camera = function (video, lado) { this.video = video; this.lado = lado || 'user'; this.stream = null; };
SV.Camera.prototype.ligar = function () {
  var self = this;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('Este navegador não permite usar a câmera.'));
  return navigator.mediaDevices.getUserMedia({ video: { facingMode: self.lado, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false })
    .then(function (st) {
      self.stream = st;
      self.video.setAttribute('playsinline', ''); self.video.muted = true;
      self.video.srcObject = st;
      var p = self.video.play(); if (p && p.catch) p.catch(function () { });
      return new Promise(function (r) { var n = 0, t = setInterval(function () { if (self.video.videoWidth > 0 || ++n > 50) { clearInterval(t); r(); } }, 100); });
    });
};
SV.Camera.prototype.foto = function (max) {
  max = max || 480;
  var v = this.video, w = v.videoWidth || 320, h = v.videoHeight || 240, k = Math.min(1, max / Math.max(w, h));
  var c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  var ctx = c.getContext('2d');
  if (this.lado === 'user') { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(v, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
};
SV.Camera.prototype.desligar = function () { if (this.stream) { this.stream.getTracks().forEach(function (t) { t.stop(); }); this.stream = null; } };
SV.erroCamera = function (e) {
  var n = e && e.name;
  if (n === 'NotAllowedError') return 'Permissão da câmera negada. Libere a câmera nas configurações do navegador.';
  if (n === 'NotFoundError') return 'Nenhuma câmera encontrada neste aparelho.';
  if (n === 'NotReadableError') return 'A câmera está sendo usada por outro aplicativo.';
  return 'Não foi possível abrir a câmera. ' + ((e && e.message) || '');
};

// Leitor de QR (câmera traseira). aoLer(texto) → Promise<boolean> (true = parar)
SV.leitorQR = function (video, aoLer) {
  var cam = new SV.Camera(video, 'environment'), ativo = true, ocupado = false, raf, ultimo = 0;
  var cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
  function loop() {
    if (!ativo) return;
    if (!ocupado && video.readyState >= 2 && video.videoWidth && Date.now() - ultimo > 120) {
      ultimo = Date.now();
      var k = Math.min(1, 720 / video.videoWidth);
      cv.width = (video.videoWidth * k) | 0; cv.height = (video.videoHeight * k) | 0;
      ctx.drawImage(video, 0, 0, cv.width, cv.height);
      var img = ctx.getImageData(0, 0, cv.width, cv.height);
      var r = window.jsQR ? jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' }) : null;
      if (r && r.data) {
        ocupado = true;
        Promise.resolve(aoLer(r.data)).then(function (parar) {
          if (parar) api.parar(); else setTimeout(function () { ocupado = false; }, 1200);
        });
      }
    }
    raf = requestAnimationFrame(loop);
  }
  var api = {
    parar: function () { ativo = false; cancelAnimationFrame(raf); cam.desligar(); },
    pronto: cam.ligar().then(loop)
  };
  return api;
};

// ── Notificações ──
SV.push = function (titulo, texto, tags, prioridade) {
  var t = String(SV.config.ntfyTopico || '').trim();
  if (!t) return Promise.resolve();
  return fetch('https://ntfy.sh/', {
    method: 'POST',
    body: JSON.stringify({ topic: t, title: titulo, message: texto, tags: tags || [], priority: prioridade || 3, click: SV.urlBase() + 'admin.html' })
  }).catch(function (e) { console.warn('ntfy', e); });
};
// tipo: retirada | devolucao | atraso | problema | sistema
SV.notificar = function (tipo, titulo, texto, pid, o) {
  o = o || {};
  var n = { tipo: tipo, titulo: titulo, texto: texto, patrimonioId: pid || '', ts: Date.now(), lida: false };
  var p = (o.id ? db.collection('notificacoes').doc(o.id).set(n) : db.collection('notificacoes').add(n)).catch(function (e) { console.warn('notif', e); });
  if (o.push !== false && SV.config.notificar && SV.config.notificar[tipo]) SV.push(titulo, texto, o.tags, o.prioridade);
  return p;
};

// Verifica atrasos (qualquer tela aberta faz isso — sem servidor)
var _ultUsos = {}, _emCurso = {};
SV.verificarAtrasos = function (usos) {
  if (usos) _ultUsos = usos;
  var agora = Date.now();
  Object.keys(_ultUsos).forEach(function (pid) {
    var u = _ultUsos[pid];
    if (!u || !u.prazo || u.prazo > agora || u.atrasoNotificado || _emCurso[pid]) return;
    _emCurso[pid] = 1;
    var ref = db.collection('usos').doc(pid);
    var titulo = '⏰ #' + pid + ' em atraso';
    var texto = (u.nome || '?') + (u.setor ? ' (' + u.setor + ')' : '') + ' não devolveu ' + (u.patrimonioDesc || 'o patrimônio') + '. Prazo era ' + SV.fmtHora(u.prazo) + '.';
    db.runTransaction(function (tx) {
      return tx.get(ref).then(function (s) {
        if (!s.exists || s.data().atrasoNotificado || s.data().inicio !== u.inicio) return false;
        tx.update(ref, { atrasoNotificado: true });
        tx.set(db.collection('notificacoes').doc('atraso_' + pid + '_' + u.inicio), { tipo: 'atraso', titulo: titulo, texto: texto, patrimonioId: pid, ts: Date.now(), lida: false });
        return true;
      });
    }).then(function (ok) {
      if (ok && SV.config.notificar.atraso) SV.push(titulo, texto, ['alarm_clock'], 4);
    }).catch(function (e) { console.warn('atraso', e); })
      .then(function () { delete _emCurso[pid]; });
  });
};
setInterval(function () { SV.verificarAtrasos(); }, 60000);

// ── Ouvintes de dados ──
SV.ouvirPatrimonios = function (cb, erro) {
  return db.collection('patrimonios').onSnapshot(function (s) {
    var m = {}; s.forEach(function (d) { m[d.id] = Object.assign({ id: d.id }, d.data()); }); cb(m);
  }, erro || SV.erroConexao);
};
SV.ouvirUsos = function (cb, erro) {
  return db.collection('usos').onSnapshot(function (s) {
    var m = {}; s.forEach(function (d) { m[d.id] = d.data(); }); cb(m); SV.verificarAtrasos(m);
  }, erro || SV.erroConexao);
};
SV.erroConexao = function (e) {
  console.error(e);
  SV.toast(e && e.code === 'permission-denied' ? 'Sem permissão para acessar os dados.' : 'Falha de conexão. Verifique a internet.', 'erro');
};

// ── Aparelho fixado (modo "este aparelho") ──
SV.meuAparelho = function () { try { return localStorage.getItem('sv_aparelho') || ''; } catch (e) { return ''; } };
SV.fixarAparelho = function (id) { try { if (id) localStorage.setItem('sv_aparelho', id); else localStorage.removeItem('sv_aparelho'); } catch (e) { } };

// Instalação como app (Android)
SV.pedidoInstalar = null;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); SV.pedidoInstalar = e; });

SV.dicaTelaInicial = function () {
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  var m = SV.modal({ titulo: '📲 Atalho na tela inicial', corpo:
    '<div class="aviso aviso-verde">✅ Pronto! Este celular ficou identificado. Ao abrir o sistema, ele já mostra os botões de <b>Retirar</b> e <b>Devolver</b>.</div>' +
    '<p style="font-weight:700;margin-bottom:8px">Para criar o atalho:</p>' +
    (ios
      ? '<ol class="passo-a-passo"><li>Abra esta página no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> (quadrado com seta).</li><li>Escolha <b>Adicionar à Tela de Início</b>.</li></ol>'
      : '<ol class="passo-a-passo"><li>No <b>Chrome</b>, toque nos <b>3 pontinhos ⋮</b>.</li><li>Escolha <b>Adicionar à tela inicial</b> ou <b>Instalar app</b>.</li><li>Confirme em <b>Adicionar</b>.</li></ol>'),
    rodape: (SV.pedidoInstalar ? '<button class="btn btn-pri" data-i>📲 Instalar agora</button>' : '') + '<button class="btn btn-sec" data-f>Entendi</button>' });
  m.q('[data-f]').onclick = m.fechar;
  var bi = m.q('[data-i]');
  if (bi) bi.onclick = function () { SV.pedidoInstalar.prompt(); SV.pedidoInstalar.userChoice.finally(function () { SV.pedidoInstalar = null; m.fechar(); }); };
};

// ── Teclado de PIN ──
SV.tecladoPin = function (m, o) {
  var pin = '';
  m.set(
    (o.topo || '') +
    '<p class="fx-perg" style="text-align:center">' + SV.esc(o.titulo) + '</p>' +
    '<div class="pin-pontos"><i></i><i></i><i></i><i></i></div><div class="pin-msg"></div>' +
    '<div class="teclado">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button class="tecla" data-k="' + n + '">' + n + '</button>'; }).join('') +
    '<button class="tecla fn" data-k="v">' + (o.voltar ? '← Voltar' : '') + '</button><button class="tecla" data-k="0">0</button><button class="tecla fn" data-k="x">⌫</button></div>' +
    (o.rodapeTxt ? '<p class="ajuda" style="text-align:center;margin-top:14px">' + o.rodapeTxt + '</p>' : ''), '');
  var pontos = m.q('.pin-pontos'), msg = m.q('.pin-msg'), trav = false;
  function desenhar() { Array.from(pontos.children).forEach(function (i, k) { i.classList.toggle('ch', k < pin.length); }); }
  function tecla(k) {
    if (trav) return;
    if (k === 'v') { if (o.voltar) { limpar(); o.voltar(); } return; }
    if (k === 'x') { pin = pin.slice(0, -1); desenhar(); return; }
    if (pin.length >= 4) return;
    pin += k; msg.textContent = ''; desenhar();
    if (pin.length === 4) {
      trav = true;
      Promise.resolve(o.verificar(pin)).then(function (ok) {
        if (ok) { limpar(); o.ok(pin); return; }
        pontos.classList.add('erro'); msg.textContent = 'PIN incorreto. Tente novamente.';
        if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
        setTimeout(function () { pontos.classList.remove('erro'); pin = ''; desenhar(); trav = false; }, 450);
      });
    }
  }
  m.qa('.tecla').forEach(function (b) { b.onclick = function () { tecla(b.dataset.k); }; });
  function teclado(e) { if (/^\d$/.test(e.key)) tecla(e.key); else if (e.key === 'Backspace') tecla('x'); }
  document.addEventListener('keydown', teclado);
  function limpar() { document.removeEventListener('keydown', teclado); }
  m.aoFechar(limpar);
};

function cabecalhoItem(p) {
  return '<div class="fx-item">' + SV.placa(p.id) + '<div><b>' + SV.esc(p.descricao) + '</b><small>' + SV.esc(p.marcaModelo || p.categoria || '') + '</small></div></div>';
}
function passos(total, atual) {
  var h = '<div class="passos">'; for (var i = 1; i <= total; i++) h += '<i class="' + (i <= atual ? 'ok' : '') + '"></i>'; return h + '</div>';
}

// ============================================================
// RETIRADA
// ============================================================
SV.abrirRetirada = function (p) {
  var cfg = SV.config, m = SV.modal({ titulo: 'Retirar #' + p.id, fecharFora: false });
  var st = { colab: null, avulso: null, foto: null, motivo: '' }, cam = null, colabs = [];
  m.aoFechar(function () { if (cam) cam.desligar(); });
  m.carregando();

  db.collection('colaboradores').where('ativo', '==', true).get().then(function (s) {
    colabs = s.docs.map(function (d) { return Object.assign({ id: d.id }, d.data()); })
      .sort(function (a, b) { return String(a.nome).localeCompare(String(b.nome), 'pt-BR'); });
    passoQuem();
  }).catch(function (e) { m.set('<div class="aviso aviso-verm">Erro ao carregar colaboradores: ' + SV.esc(e.message) + '</div>'); });

  function nPassos() { return (st.colab && st.colab.pinHash) ? 3 : 2; }

  function passoQuem() {
    if (cam) { cam.desligar(); cam = null; }
    st.colab = null; st.avulso = null;
    m.set(passos(3, 1) + cabecalhoItem(p) +
      '<p class="fx-perg">Quem está retirando?</p>' +
      '<div class="busca" style="margin-bottom:0"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg><input id="fx-busca" placeholder="Digite seu nome..." autocomplete="off"></div>' +
      '<div class="lista-nomes" id="fx-lista"></div>' +
      (cfg.permitirAvulso ? '<button class="btn btn-claro btn-bloco" id="fx-avulso">Não estou na lista</button>' : ''), '');
    var inp = m.q('#fx-busca'), lista = m.q('#fx-lista');
    function render() {
      var q = SV.norm(inp.value);
      var f = colabs.filter(function (c) { return !q || SV.norm(c.nome).indexOf(q) > -1 || SV.norm(c.setor).indexOf(q) > -1; });
      lista.innerHTML = f.length ? f.map(function (c) {
        return '<button class="nome-btn" data-id="' + c.id + '"><span class="avatar">' + SV.esc(SV.iniciais(c.nome)) + '</span><span><b>' + SV.esc(c.nome) + '</b><small>' + SV.esc(c.setor || '') + (c.semPrazo ? ' · uso contínuo' : '') + '</small></span></button>';
      }).join('') : '<div class="vazio-p">' + (colabs.length ? 'Ninguém encontrado com esse nome.' : 'Nenhum colaborador cadastrado ainda.<br>Peça ao administrador para cadastrar você.') + '</div>';
      lista.querySelectorAll('.nome-btn').forEach(function (b) {
        b.onclick = function () {
          st.colab = colabs.find(function (c) { return c.id === b.dataset.id; });
          if (st.colab.pinHash) passoPin(); else passoDetalhes();
        };
      });
    }
    inp.oninput = render; render();
    if (!('ontouchstart' in window)) setTimeout(function () { inp.focus(); }, 250);
    var ba = m.q('#fx-avulso'); if (ba) ba.onclick = passoAvulso;
  }

  function passoAvulso() {
    m.set(passos(2, 1) + cabecalhoItem(p) + '<p class="fx-perg">Seus dados</p>' +
      '<div class="campo"><label>Nome completo <span class="obr">*</span></label><input id="fx-nome" autocomplete="name"></div>' +
      '<div class="campo"><label>Setor <span class="obr">*</span></label><select id="fx-setor"><option value="">Selecione...</option>' +
      cfg.setores.map(function (s) { return '<option>' + SV.esc(s) + '</option>'; }).join('') + '</select></div>',
      '<button class="btn btn-sec esq" data-v>← Voltar</button><button class="btn btn-pri" data-c>Continuar</button>');
    m.q('[data-v]').onclick = passoQuem;
    m.q('[data-c]').onclick = function () {
      var nome = m.q('#fx-nome').value.trim(), setor = m.q('#fx-setor').value;
      if (nome.length < 3 || !setor) { SV.toast('Informe nome e setor.', 'erro'); return; }
      st.avulso = { nome: nome, setor: setor }; passoDetalhes();
    };
  }

  function passoPin() {
    SV.tecladoPin(m, {
      topo: passos(3, 2) + cabecalhoItem(p),
      titulo: 'Olá, ' + SV.primeiroNome(st.colab.nome) + '! Digite seu PIN',
      voltar: passoQuem,
      rodapeTxt: 'Esqueceu o PIN? Fale com o administrador.',
      verificar: function (pin) { return SV.hashPin(st.colab.id, pin).then(function (h) { return h === st.colab.pinHash; }); },
      ok: passoDetalhes
    });
  }

  function passoDetalhes() {
    var horas = SV.prazoHoras(p, st.colab);
    var nome = st.colab ? st.colab.nome : st.avulso.nome;
    var prazoTxt = horas > 0 ? 'Devolver até <b>' + (new Date(Date.now() + horas * 36e5).toDateString() === new Date().toDateString() ? SV.fmtHora(Date.now() + horas * 36e5) : SV.fmtDataHora(Date.now() + horas * 36e5)) + '</b> (' + horas + 'h)' : '<b>Uso contínuo</b> — sem prazo de devolução';
    m.set(passos(nPassos(), nPassos()) + cabecalhoItem(p) +
      '<div class="aviso aviso-azul">👤 <div><b>' + SV.esc(nome) + '</b><br>' + prazoTxt + '</div></div>' +
      '<div class="campo"><label>Motivo <small style="color:var(--suave);font-weight:500">(opcional)</small></label>' +
      '<div class="motivos">' + SV.MOTIVOS.map(function (x) { return '<button class="chip" data-m="' + SV.esc(x) + '">' + SV.esc(x) + '</button>'; }).join('') + '</div>' +
      '<input id="fx-motivo" maxlength="150" placeholder="Ou escreva o motivo..." value="' + SV.esc(st.motivo) + '"></div>' +
      (cfg.exigirFoto ? '<div class="campo"><label>📸 Foto do rosto <span class="obr">*</span></label>' +
        '<div class="cam-area" id="fx-cam"><div class="cam-msg">Toque em <b>Abrir câmera</b> e tire uma selfie.</div></div>' +
        '<div class="cam-botoes" id="fx-cam-bt"></div></div>' : '') +
      '<p class="lgpd">🔒 Ao confirmar, você autoriza o registro do seu nome, horário' + (cfg.exigirFoto ? ' e foto' : '') + ' exclusivamente para controle interno de patrimônio da SuperVille (LGPD — Lei 13.709/2018). Os dados ficam restritos à administração.</p>',
      '<button class="btn btn-sec esq" data-v>← Voltar</button><button class="btn btn-pri" data-ok>✅ Confirmar retirada</button>');

    var inpM = m.q('#fx-motivo');
    m.qa('[data-m]').forEach(function (b) {
      b.onclick = function () { m.qa('[data-m]').forEach(function (x) { x.classList.remove('ativo'); }); b.classList.add('ativo'); inpM.value = b.dataset.m; };
    });
    m.q('[data-v]').onclick = function () { st.motivo = inpM.value; passoQuem(); };
    if (cfg.exigirFoto) montarCamera();
    m.q('[data-ok]').onclick = function () { st.motivo = inpM.value.trim(); confirmar(this); };
  }

  function montarCamera() {
    var area = m.q('#fx-cam'), bt = m.q('#fx-cam-bt');
    function estado(s) {
      if (s === 'inicio') bt.innerHTML = '<button class="btn btn-preto" data-a>📷 Abrir câmera</button>';
      if (s === 'ao-vivo') bt.innerHTML = '<button class="btn btn-pri" data-t>📸 Tirar foto</button>';
      if (s === 'feita') bt.innerHTML = '<button class="btn btn-claro" data-r>🔄 Tirar outra</button>';
      var a = bt.querySelector('[data-a]'), t = bt.querySelector('[data-t]'), r = bt.querySelector('[data-r]');
      if (a) a.onclick = abrir;
      if (t) t.onclick = function () { st.foto = cam.foto(480); cam.desligar(); cam = null; area.innerHTML = '<img src="' + st.foto + '" alt="Foto">'; estado('feita'); };
      if (r) r.onclick = function () { st.foto = null; abrir(); };
    }
    function abrir() {
      area.innerHTML = '<video class="espelho" autoplay playsinline muted></video>';
      bt.innerHTML = '<button class="btn btn-claro" disabled>Abrindo...</button>';
      cam = new SV.Camera(area.querySelector('video'), 'user');
      cam.ligar().then(function () { estado('ao-vivo'); }).catch(function (e) {
        area.innerHTML = '<div class="cam-msg">' + SV.esc(SV.erroCamera(e)) + '</div>'; estado('inicio');
      });
    }
    if (st.foto) { area.innerHTML = '<img src="' + st.foto + '" alt="Foto">'; estado('feita'); } else estado('inicio');
  }

  function confirmar(btn) {
    if (cfg.exigirFoto && !st.foto) { SV.toast('Tire a foto do rosto para continuar.', 'erro'); return; }
    var pronto = SV.ocupado(btn, 'Registrando...');
    var nome = st.colab ? st.colab.nome : st.avulso.nome;
    var setor = st.colab ? (st.colab.setor || '') : st.avulso.setor;
    var verif = st.colab
      ? db.collection('usos').where('colaboradorId', '==', st.colab.id).get().then(function (q) {
        var outro = q.docs.find(function (d) { return d.id !== p.id; });
        if (outro) throw new Error('Você já está com o patrimônio #' + outro.id + '. Devolva antes de retirar outro.');
      })
      : Promise.resolve();
    var horas = SV.prazoHoras(p, st.colab), inicio, movRef = db.collection('movimentacoes').doc(), usoRef = db.collection('usos').doc(p.id);
    verif.then(function () {
      inicio = Date.now();
      var prazo = horas > 0 ? inicio + horas * 36e5 : null;
      var uso = { patrimonioId: p.id, patrimonioDesc: p.descricao || '', colaboradorId: st.colab ? st.colab.id : null, nome: nome, setor: setor, motivo: st.motivo, inicio: inicio, prazo: prazo, movId: movRef.id, avulso: !st.colab, atrasoNotificado: false };
      var mov = { tipo: 'Retirada', patrimonioId: p.id, patrimonioDesc: p.descricao || '', colaboradorId: uso.colaboradorId, nome: nome, setor: setor, motivo: st.motivo, foto: st.foto || null, ts: inicio, prazo: prazo };
      return db.runTransaction(function (tx) {
        return tx.get(usoRef).then(function (s) {
          if (s.exists) throw new Error('Este patrimônio acabou de ser retirado por outra pessoa.');
          tx.set(usoRef, uso); tx.set(movRef, mov);
        });
      }).then(function () { return prazo; });
    }).then(function (prazo) {
      SV.notificar('retirada', '📤 #' + p.id + ' retirado', nome + (setor ? ' (' + setor + ')' : '') + ' retirou ' + (p.descricao || '') + (st.motivo ? ' — ' + st.motivo : '') + (prazo ? '. Devolver até ' + SV.fmtHora(prazo) : '. Uso contínuo'), p.id, { tags: ['outbox_tray'] });
      if (navigator.vibrate) navigator.vibrate(80);
      m.set('<div class="sucesso"><div class="ico">✅</div><h3>Retirada registrada!</h3><p>' + SV.esc(SV.primeiroNome(nome)) + ', o patrimônio <b>#' + SV.esc(p.id) + '</b> está com você.<br>' +
        (prazo ? 'Devolva até <b>' + SV.fmtHora(prazo) + '</b>' + (new Date(prazo).toDateString() !== new Date().toDateString() ? ' de ' + SV.fmtData(prazo) : '') + '.' : 'Uso contínuo — sem prazo de devolução.') + '</p></div>',
        '<button class="btn btn-pri btn-bloco" data-f>Fechar</button>');
      m.q('[data-f]').onclick = m.fechar;
    }).catch(function (e) { pronto(); SV.toast(e.message || 'Erro ao registrar.', 'erro'); });
  }
};

// ============================================================
// DEVOLUÇÃO
// ============================================================
SV.abrirDevolucao = function (p, uso) {
  var cfg = SV.config, m = SV.modal({ titulo: 'Devolver #' + p.id, fecharFora: false });
  var leitor = null, colab = null, st = { problema: false, obs: '' };
  m.aoFechar(function () { if (leitor) leitor.parar(); });
  m.carregando();

  var carregar = (uso.colaboradorId && !uso.avulso)
    ? db.collection('colaboradores').doc(uso.colaboradorId).get().then(function (d) { if (d.exists) colab = Object.assign({ id: d.id }, d.data()); }).catch(function () { })
    : Promise.resolve();
  carregar.then(function () {
    var total = (cfg.exigirQR ? 1 : 0) + (colab && colab.pinHash ? 1 : 0) + 1;
    var n = 0;
    function prox() { n++; return passos(total, n); }
    function depoisQR() { if (colab && colab.pinHash) passoPin(); else passoFinal(); }

    function passoQR() {
      var px = prox();
      m.set(px + cabecalhoItem(p) +
        '<p class="fx-perg">Escaneie o QR Code de devolução</p>' +
        '<p class="ajuda" style="margin:-6px 0 12px">Vá até o escritório e aponte a câmera para o QR Code fixado na parede.</p>' +
        '<div class="cam-area" id="fx-qr"><div class="cam-msg">Abrindo câmera...</div></div>' +
        '<div class="qr-msg" id="fx-qr-msg"></div><div class="cam-botoes" id="fx-qr-bt"></div>', '');
      var area = m.q('#fx-qr'), msg = m.q('#fx-qr-msg'), bt = m.q('#fx-qr-bt');
      var alvo = cfg.qrHash || SV.QR_HASH_PADRAO;
      function abrir() {
        bt.innerHTML = '';
        area.innerHTML = '<video autoplay playsinline muted></video><div class="mira"></div>';
        if (!window.jsQR) { area.innerHTML = '<div class="cam-msg">Leitor de QR não carregou. Recarregue a página.</div>'; return; }
        leitor = SV.leitorQR(area.querySelector('video'), function (txt) {
          return SV.sha256(String(txt).trim()).then(function (h) {
            if (h === alvo) {
              if (navigator.vibrate) navigator.vibrate(80);
              leitor.parar(); leitor = null;
              area.innerHTML = '<div class="cam-msg" style="color:#7EE0A8;font-size:18px;font-weight:800">✅ QR Code validado!</div>';
              setTimeout(depoisQR, 500);
              return true;
            }
            msg.textContent = '⚠️ Este não é o QR Code de devolução.';
            return false;
          });
        });
        leitor.pronto.catch(function (e) {
          area.innerHTML = '<div class="cam-msg">' + SV.esc(SV.erroCamera(e)) + '</div>';
          bt.innerHTML = '<button class="btn btn-preto">📷 Tentar novamente</button>';
          bt.querySelector('button').onclick = abrir;
        });
      }
      abrir();
    }

    function passoPin() {
      SV.tecladoPin(m, {
        topo: prox() + cabecalhoItem(p),
        titulo: SV.primeiroNome(colab.nome) + ', confirme com seu PIN',
        rodapeTxt: 'Somente quem retirou pode devolver. Em caso de problema, procure o administrador.',
        verificar: function (pin) { return SV.hashPin(colab.id, pin).then(function (h) { return h === colab.pinHash; }); },
        ok: passoFinal
      });
    }

    function passoFinal() {
      var atraso = SV.atrasado(uso);
      m.set(passos(total, total) + cabecalhoItem(p) +
        (atraso ? '<div class="aviso aviso-verm">⏰ <div>Devolução com atraso de <b>' + SV.fmtDur((Date.now() - uso.prazo) / 6e4) + '</b>. Ficará registrado no histórico.</div></div>' : '') +
        '<p class="fx-perg">Como está o patrimônio?</p>' +
        '<div class="opcoes"><button class="opcao ativo" data-o="ok"><span>👍</span>Tudo certo</button><button class="opcao" data-o="pb"><span>⚠️</span>Com problema</button></div>' +
        '<div class="campo oculto" id="fx-obs-box"><label>O que aconteceu? <span class="obr">*</span></label><textarea id="fx-obs" maxlength="300" placeholder="Ex: tela trincada, não liga, bateria fraca..."></textarea></div>',
        '<button class="btn btn-pri btn-bloco" data-ok>↩️ Confirmar devolução</button>');
      m.qa('[data-o]').forEach(function (b) {
        b.onclick = function () {
          st.problema = b.dataset.o === 'pb';
          m.qa('[data-o]').forEach(function (x) { x.classList.toggle('ativo', x === b); x.classList.toggle('ruim', x === b && st.problema); });
          m.q('#fx-obs-box').classList.toggle('oculto', !st.problema);
        };
      });
      m.q('[data-ok]').onclick = function () {
        st.obs = (m.q('#fx-obs').value || '').trim();
        if (st.problema && st.obs.length < 3) { SV.toast('Descreva o problema.', 'erro'); return; }
        var pronto = SV.ocupado(this, 'Registrando...');
        SV.registrarDevolucao(p, uso, { problema: st.problema, obs: st.obs, via: 'qr' }).then(function () {
          if (navigator.vibrate) navigator.vibrate(80);
          var carregar = SV.CATS_CARREGAR.indexOf(p.categoria) > -1;
          m.set('<div class="sucesso"><div class="ico">' + (carregar ? '🔋' : '✅') + '</div><h3>Devolução registrada!</h3><p>Obrigado, ' + SV.esc(SV.primeiroNome(uso.nome)) + '!' +
            (carregar ? '<br><br><b style="color:var(--texto)">Coloque o aparelho para carregar agora</b>, para que fique pronto para o próximo colaborador. ⚡' : '') + '</p></div>',
            '<button class="btn btn-pri btn-bloco" data-f>Fechar</button>');
          m.q('[data-f]').onclick = m.fechar;
        }).catch(function (e) { pronto(); SV.toast(e.message || 'Erro ao registrar.', 'erro'); });
      };
    }

    if (cfg.exigirQR) passoQR(); else depoisQR();
  });
};

// Usada pela devolução normal e pelo admin ("receber devolução")
SV.registrarDevolucao = function (p, uso, o) {
  o = o || {};
  var agora = Date.now(), ref = db.collection('usos').doc(p.id), movRef = db.collection('movimentacoes').doc();
  var atraso = !!(uso.prazo && agora > uso.prazo);
  var mov = {
    tipo: o.via === 'admin' ? 'Devolução (admin)' : 'Devolução',
    patrimonioId: p.id, patrimonioDesc: p.descricao || uso.patrimonioDesc || '',
    colaboradorId: uso.colaboradorId || null, nome: uso.nome || '', setor: uso.setor || '',
    obs: o.obs || '', problema: !!o.problema, atraso: atraso,
    duracaoMin: Math.round((agora - uso.inicio) / 60000), inicio: uso.inicio || null,
    ts: agora, via: o.via || 'qr', recebidoPor: o.admin || null
  };
  return db.runTransaction(function (tx) {
    return tx.get(ref).then(function (s) {
      if (!s.exists) throw new Error('Este patrimônio já foi devolvido.');
      if (s.data().inicio !== uso.inicio) throw new Error('O registro mudou. Atualize a página.');
      tx.delete(ref); tx.set(movRef, mov);
    });
  }).then(function () {
    var dur = SV.fmtDur(mov.duracaoMin);
    var tit = (o.problema ? '⚠️ #' : '📥 #') + p.id + ' devolvido' + (o.problema ? ' com problema' : atraso ? ' com atraso' : '');
    var txt = uso.nome + ' devolveu ' + mov.patrimonioDesc + ' após ' + dur + (o.via === 'admin' ? ' (recebido por ' + (o.admin || 'admin') + ')' : '') + (o.obs ? '. Obs: ' + o.obs : '');
    SV.notificar(o.problema ? 'problema' : 'devolucao', tit, txt, p.id, { tags: [o.problema ? 'warning' : 'inbox_tray'], prioridade: o.problema ? 4 : 3 });
  });
};

// ============================================================
// MIGRAÇÃO AUTOMÁTICA DO SISTEMA ANTIGO
// Roda sozinha na primeira vez que qualquer tela abrir. Não duplica nem sobrescreve.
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
SV.migrarAntigo = function (o) {
  o = o || {};
  var w = o.log || function (t) { console.log('[migração] ' + t); };
  var por = o.por || 'migração automática';
  var cont = { p: 0, u: 0, h: 0, falhas: 0 };
  var col = function (n) { return db.collection(n).get().catch(function (e) { cont.falhas++; w('  (não foi possível ler ' + n + ': ' + e.message + ')'); return { docs: [], forEach: function () { } }; }); };
  var mapa = {}, ov = {}, existentes = {}, usosExist = {}, agora = Date.now();
  function lotes(ops) {
    var p = Promise.resolve();
    for (var i = 0; i < ops.length; i += 400) (function (fatia) {
      p = p.then(function () { var b = db.batch(); fatia.forEach(function (x) { b.set(x[0], x[1]); }); return b.commit(); });
    })(ops.slice(i, i + 400));
    return p;
  }
  w('Lendo dados do sistema antigo...');
  return Promise.all([col('patrimonios_extra'), col('patrimonios_override'), col('usos_ativos'), col('patrimonios'), col('usos'), db.collection('config').doc('geral').get()]).then(function (r) {
    r[1].forEach(function (d) { ov[d.id] = d.data(); });
    r[3].forEach(function (d) { existentes[d.id] = 1; });
    r[4].forEach(function (d) { usosExist[d.id] = 1; });
    BASE_ANTIGA.forEach(function (p) { if (!(ov[p.id] && ov[p.id].excluido)) mapa[p.id] = Object.assign({}, p, ov[p.id] || {}); });
    r[0].forEach(function (d) { var p = d.data(); if (p.id && !mapa[p.id]) mapa[p.id] = Object.assign({}, p, ov[p.id] || {}); });
    w('Encontrados ' + Object.keys(mapa).length + ' patrimônios no sistema antigo.');
    var ops = [];
    Object.keys(mapa).forEach(function (id0) {
      var id = SV.pad(id0), x = mapa[id0];
      if (!id || existentes[id]) return;
      var equip = x.equipamento || 'Celular';
      ops.push([db.collection('patrimonios').doc(id), {
        numero: id, descricao: equip, categoria: /celular|smartphone|telefone/i.test(equip) ? 'Celular' : 'Outro',
        marcaModelo: x.modelo || '', serie: x.serie || '', imei: x.imei || '', setor: x.setor || '', responsavel: x.responsavel || '',
        estado: 'Bom', situacao: x.statusManual === 'Manutenção' ? 'Manutenção' : 'Ativo', emprestavel: true, prazoHoras: null,
        aquisicao: '', valor: null, obs: [x.observacoes, x.cor].filter(Boolean).join(' · '), thumb: null, temFoto: false,
        criadoEm: agora, criadoPor: por, atualizadoEm: agora, atualizadoPor: por, origem: 'sistema antigo', dataCadastroAntigo: x.dataCadastro || ''
      }]);
      cont.p++;
    });
    var pzH = Number(SV.config.prazoPadrao) || 12, opsU = [];
    r[2].forEach(function (d) {
      var u = d.data(), id = SV.pad(d.id);
      if (!id || usosExist[id] || !(mapa[d.id] || existentes[id])) return;
      var ini = u.ts || agora;
      opsU.push([db.collection('usos').doc(id), {
        patrimonioId: id, patrimonioDesc: (mapa[d.id] && mapa[d.id].equipamento) || 'Celular', colaboradorId: null,
        nome: u.nome || '?', setor: u.setor || '', motivo: u.motivo || '', inicio: ini, prazo: ini + pzH * 36e5,
        movId: null, avulso: true, legado: true, atrasoNotificado: ini + pzH * 36e5 < agora
      }]);
      cont.u++;
    });
    var cfgOps = [];
    if (!r[5].exists) {
      cfgOps.push([db.collection('config').doc('geral'), Object.assign({}, SV.CONFIG_PADRAO, { qrHash: SV.QR_HASH_PADRAO })]);
      cfgOps.push([db.collection('config').doc('privado'), { qrToken: SV.QR_TOKEN_PADRAO }]);
    }
    return lotes(ops.concat(opsU, cfgOps)).then(function () {
      w('✓ ' + cont.p + ' patrimônio(s) e ' + cont.u + ' uso(s) em andamento trazidos.');
      w('Trazendo histórico de movimentações...');
      var p = Promise.resolve();
      Object.keys(mapa).forEach(function (id0) {
        p = p.then(function () {
          return db.collection('historico').doc(id0).collection('movimentacoes').get().catch(function () { cont.falhas++; return { docs: [] }; }).then(function (s) {
            var pid = SV.pad(id0);
            var hops = s.docs.map(function (d) {
              var h = d.data(), t = String(h.tipo || '');
              var tipo = t === 'Retirada' ? 'Retirada' : t.indexOf('Aguardando') > -1 ? 'Liberação de atraso' : t.indexOf('Devolu') === 0 ? 'Devolução' : (t || 'Registro');
              return [db.collection('movimentacoes').doc('legado_' + pid + '_' + d.id), {
                tipo: tipo, patrimonioId: pid, patrimonioDesc: mapa[id0].equipamento || 'Celular', colaboradorId: null,
                nome: h.nome || '', setor: h.setor || '', motivo: h.motivo || '', obs: '', atraso: /atraso/i.test(t) && tipo === 'Devolução',
                problema: false, ts: h.ts || 0, legado: true
              }];
            });
            cont.h += hops.length;
            return lotes(hops);
          });
        });
      });
      return p;
    }).then(function () {
      w('✓ ' + cont.h + ' registro(s) de histórico trazidos (o CPF não é copiado).');
      return cont;
    });
  });
};
var _migracao = null;
SV.autoMigrar = function () {
  if (_migracao) return _migracao;
  _migracao = db.collection('config').doc('migrado').get().then(function (d) {
    if (d.exists) return null;
    return SV.migrarAntigo().then(function (c) {
      if (c.falhas) { _migracao = null; return c; } // tenta de novo na próxima abertura
      return db.collection('config').doc('migrado').set({ em: Date.now(), resultado: c }).then(function () { return c; });
    });
  }).catch(function (e) { console.warn('migração', e); _migracao = null; return null; });
  return _migracao;
};
SV.autoMigrar();

})();
