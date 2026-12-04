/* TriggerPressure – lecteur de fichier de séance (.xlsx). Tout se passe dans le navigateur : le fichier n'est envoyé nulle part. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = null;           // séance chargée
  var view = null;        // [t0, t1] affichés
  var charts = [];
  /* Disciplines séparées en précision et vitesse : le type de tir découle de la discipline choisie */
  var DISC = {
    p10: { g: 500, m: 'prec', d: '10 m', label: 'précision 10 m' },
    p25p: { g: 1000, m: 'prec', d: '25 m', label: 'précision 25 m' },
    v10: { g: 500, m: 'vit', d: '10 m', label: 'vitesse 10 m' },
    p25v: { g: 1000, m: 'vit', d: '25 m', label: 'vitesse 25 m' }
  };
  var disc = 'p10';
  try {
    var sd = localStorage.getItem('tp-disc');
    if (sd === 'pvo') sd = 'p25v';
    if (sd === 'p25') sd = localStorage.getItem('tp-mode') === 'vit' ? 'p25v' : 'p25p';   // anciens réglages
    if (DISC[sd]) disc = sd;
  } catch (e) {}
  var mode = DISC[disc].m;
  function judged(s) { return s.ok != null; }
  function anyJudged() { return S.shots.some(function (x) { return x.ok != null; }); }
  /* Libellés du verdict selon le type de tir */
  function OKL() { return mode === 'prec' ? 'Lâcher commencé bras sur la cible' : 'Appui commencé pendant la montée du bras'; }
  function KOL() { return mode === 'prec' ? 'Lâcher commencé trop tôt' : 'Appui commencé trop tard (bras déjà en position)'; }
  function bandLeg() { return anyJudged() ? '<span><i class="band ok"></i>' + OKL() + '</span><span><i class="band ko"></i>' + KOL() + '</span><span><i class="zone"></i>Zone de tir du bras (± tolérance)</span>' : '<span><i class="band"></i>Durée du lâcher (index au-dessus de ' + fmt(S.seuil, 0) + ' g jusqu’au tir)</span>'; }

  var COLORS = { pression_index_g: '#c8322a', angle_bras_deg: '#7a8794', vitesse_bras_deg_s: '#0f6e8c',
    paume_g: '#6a3fb5', majeur_g: '#1f7a3d', annulaire_g: '#d06a00', auriculaire_g: '#b0285e',
    bras_lateral_deg: '#0f6e8c', vitesse_laterale_bras_deg_s: '#7fb7c9',
    tete_avant_arriere_deg: '#c8322a', tete_cote_deg: '#1f7a3d', tete_rotation_deg: '#6a3fb5', vitesse_pression_index_g_s: '#b0285e', var_paume_g_s: '#6a3fb5', var_majeur_g_s: '#1f7a3d', var_annulaire_g_s: '#d06a00', var_auriculaire_g_s: '#b0285e' };
  var LABELS = { pression_index_g: 'Pression index (g)', angle_bras_deg: 'Angle du bras (°)', vitesse_bras_deg_s: 'Vitesse du bras (°/s)',
    paume_g: 'Paume (g)', majeur_g: 'Majeur (g)', annulaire_g: 'Annulaire (g)', auriculaire_g: 'Auriculaire (g)',
    bras_lateral_deg: 'Bras latéral (°)', vitesse_laterale_bras_deg_s: 'Vitesse latérale (°/s)',
    tete_avant_arriere_deg: 'Tête avant/arrière (°)', tete_cote_deg: 'Tête sur le côté (°)', tete_rotation_deg: 'Tête rotation (°)', vitesse_pression_index_g_s: 'Variation de la pression index (g/s) : positive quand l’index appuie, négative quand il relâche', var_paume_g_s: 'Paume (g/s)', var_majeur_g_s: 'Majeur (g/s)', var_annulaire_g_s: 'Annulaire (g/s)', var_auriculaire_g_s: 'Auriculaire (g/s)' };
  var CHARTS = [
    { id: 'c-trig', grp: 'index', title: 'Queue de détente (index)', left: ['pression_index_g'], right: [], thirds: true },
    { id: 'c-dpdt', grp: 'index', title: 'Variation de la pression de l’index (grammes par seconde)', left: ['vitesse_pression_index_g_s'], right: [] },
    { id: 'c-grip', grp: 'crosse', title: 'Pression sur la crosse', left: ['paume_g', 'majeur_g', 'annulaire_g', 'auriculaire_g'], right: [] },
    { id: 'c-gripv', grp: 'crosse', title: 'Variation de la pression sur la crosse (grammes par seconde)', left: ['var_paume_g_s', 'var_majeur_g_s', 'var_annulaire_g_s', 'var_auriculaire_g_s'], right: [], zero: true },
    { id: 'c-arm', grp: 'bras', title: 'Bras', left: ['angle_bras_deg'], right: ['vitesse_bras_deg_s'] },
    { id: 'c-index', grp: 'bras', title: 'Queue de détente et bras', left: ['pression_index_g'], right: ['angle_bras_deg', 'vitesse_bras_deg_s'] },
    { id: 'c-move', grp: 'bras', title: 'Mouvements du bras et de la tête', left: ['bras_lateral_deg', 'tete_avant_arriere_deg', 'tete_cote_deg', 'tete_rotation_deg'], right: ['vitesse_laterale_bras_deg_s'] }
  ];

  function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(v) { if (v === '' || v == null) return NaN; if (typeof v === 'number') return v; var n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? NaN : n; }
  function fmt(v, d) { return isNaN(v) ? '–' : v.toFixed(d == null ? 1 : d).replace('.', ','); }
  function msg(t, err) { var m = $('lx-msg'); m.textContent = t; m.className = 'lx-msg' + (err ? ' err' : ''); }

  /* ---------- Lecture du fichier ---------- */
  function rows(wb, name) {
    var key = wb.SheetNames.filter(function (n) { return n.toLowerCase() === name.toLowerCase(); })[0];
    if (!key) return null;
    return XLSX.utils.sheet_to_json(wb.Sheets[key], { header: 1, defval: '', raw: true });
  }
  function parse(buf, fname) {
    var wb = XLSX.read(buf, { type: 'array' });
    var mes = rows(wb, 'Mesures');
    if (!mes || mes.length < 3) throw new Error('Ce fichier ne contient pas de feuille « Mesures » : ce n’est pas un export de séance TriggerPressure.');
    var head = mes[0].map(function (h) { return String(h).trim(); });
    var it = head.indexOf('temps_s');
    if (it < 0) throw new Error('La feuille « Mesures » n’a pas de colonne temps_s.');
    var cols = {};
    head.forEach(function (h, j) { if (h) cols[h] = []; });
    for (var i = 1; i < mes.length; i++) {
      var r = mes[i]; if (r[it] === '' || r[it] == null) continue;
      head.forEach(function (h, j) { if (h) cols[h].push(h === 'hors_etalonnage' ? r[j] : num(r[j])); });
    }
    var info = [], simulated = false;
    var lis = rows(wb, 'Lisez-moi') || [];
    lis.forEach(function (r) {
      var a = String(r[0] || '').trim(), c = String(r[2] == null ? '' : r[2]).trim(), u = String(r[1] || '').trim();
      if (/^attention$/i.test(a) && /simul/i.test(c)) simulated = true;
      if (/^(date|source|durée|nombre de mesures|fréquence|nombre de tirs|verdicts|pression moyenne)/i.test(a) && c) info.push([a, c + (u && u !== '' ? ' ' + u : '')]);
    });
    var shots = [];
    var mark = cols.repere_tir || cols.tir;
    if (mark) mark.forEach(function (v, i) { if (v === 1) shots.push({ t: cols.temps_s[i] }); });
    var tirs = rows(wb, 'Tirs'), dep = rows(wb, 'Deplacements'), par = rows(wb, 'Parametres'), eta = rows(wb, 'Etalonnage');
    if (tirs && tirs.length > 1) {
      var ti = tirs[0].indexOf('t_depart_s');
      if (ti >= 0) shots = tirs.slice(1).filter(function (r) { return r[ti] !== ''; }).map(function (r) { return { t: num(r[ti]) }; });
    }
    /* vitesse de variation des pressions (g/s) : pente centrée sur environ 0,05 s, puis lissage léger */
    function rate(src) {
      var Pi = cols[src], Ti = cols.temps_s, nn = Ti.length, fs = nn > 1 ? (nn - 1) / (Ti[nn - 1] - Ti[0]) : 100, kk = Math.max(1, Math.round(0.025 * fs)), raw = [];
      for (var q = 0; q < nn; q++) { var a0 = Math.max(0, q - kk), a1 = Math.min(nn - 1, q + kk); raw.push(a1 > a0 && !isNaN(Pi[a0]) && !isNaN(Pi[a1]) ? (Pi[a1] - Pi[a0]) / (Ti[a1] - Ti[a0]) : NaN); }
      return raw.map(function (v, q) { var sm = 0, c = 0; for (var z = Math.max(0, q - 1); z <= Math.min(nn - 1, q + 1); z++) if (!isNaN(raw[z])) { sm += raw[z]; c++; } return c ? sm / c : NaN; });
    }
    if (cols.pression_index_g) cols.vitesse_pression_index_g_s = rate('pression_index_g');
    ['paume_g', 'majeur_g', 'annulaire_g', 'auriculaire_g'].forEach(function (k) { if (cols[k]) cols['var_' + k + '_s'] = rate(k); });
    var seuil = 50;
    if (par) par.forEach(function (r) { if (String(r[0]).trim() === 'debut_appui_g' && !isNaN(num(r[1]))) seuil = num(r[1]); });
    var P = cols.pression_index_g, T = cols.temps_s;
    shots.forEach(function (sh) {
      if (!P) return;
      var lo = 0, hi = T.length - 1; while (lo < hi) { var m = (lo + hi) >> 1; if (T[m] < sh.t) lo = m + 1; else hi = m; }
      var i = lo; while (i < T.length - 1 && !(P[i] > seuil)) i++;          // le repère peut précéder d'une mesure le franchissement
      if (!(P[i] > seuil)) return;
      var j = i; while (j > 0 && P[j - 1] > seuil && T[i] - T[j - 1] < 10) j--;
      sh.a = T[j]; sh.d = sh.t - T[j];
    });
    return { name: fname, cols: cols, info: info, simulated: simulated, shots: shots, seuil: seuil, tirs: tirs, dep: dep, par: par, eta: eta };
  }
  /* Précision : le bras monte au-dessus de la cible puis redescend doucement.
     Le lâcher doit commencer quand le bras est déjà revenu près de sa position de tir (à moins de « tol » degrés) et y reste.
     Vitesse : le bras arrive par le bas ; le tireur commence à appuyer pendant la montée, avant d'être en position de tir. */
  var tol = 1; try { var tv = parseFloat(localStorage.getItem('tp-tol')); if (tv > 0) tol = tv; } catch (e) {}
  function verdicts() {
    var T = S.cols.temps_s, AA = S.cols.angle_bras_deg;
    S.shots.forEach(function (sh) {
      sh.ok = null; if (!AA || sh.a == null) return;
      var it = idxAt(sh.t), ia = idxAt(sh.a); if (isNaN(AA[it]) || isNaN(AA[ia])) return;
      var ref = AA[it], j = it;
      while (j > 0 && Math.abs(AA[j - 1] - ref) <= tol && sh.t - T[j - 1] <= 5) j--;   // entrée du bras dans la zone de tir
      sh.arr = T[j]; sh.dA = AA[ia] - ref; sh.ref = ref;
      var pos = function () { return 'bras à ' + fmt(Math.abs(sh.dA), 1) + '° ' + (sh.dA > 0 ? 'au-dessus' : 'en dessous') + ' de sa position de tir'; };
      if (mode === 'prec') {
        sh.ok = sh.a >= sh.arr - 1e-9;
        sh.why = sh.ok ? 'bras sur la cible' : 'lâcher commencé ' + fmt(sh.arr - sh.a, 2) + ' s trop tôt, ' + pos();
      } else {
        sh.ok = sh.a < sh.arr - 1e-9;
        sh.why = sh.ok ? 'appui commencé ' + fmt(sh.arr - sh.a, 2) + ' s avant la position de tir, ' + pos() : 'appui commencé ' + fmt(sh.a - sh.arr, 2) + ' s après l’arrivée en position : temps perdu';
      }
    });
  }
  function has(c) { var a = S.cols[c]; if (!a) return false; for (var i = 0; i < a.length; i++) if (!isNaN(a[i])) return true; return false; }

  /* ---------- Graphiques ---------- */
  function idxAt(t) { var a = S.cols.temps_s, lo = 0, hi = a.length - 1; while (lo < hi) { var m = (lo + hi) >> 1; if (a[m] < t) lo = m + 1; else hi = m; } return lo; }
  function range(keys, i0, i1) {
    var mn = Infinity, mx = -Infinity;
    keys.forEach(function (k) { var a = S.cols[k]; for (var i = i0; i <= i1; i++) { var v = a[i]; if (!isNaN(v)) { if (v < mn) mn = v; if (v > mx) mx = v; } } });
    if (mn === Infinity) return [0, 1];
    if (mn === mx) { mn -= 1; mx += 1; }
    var p = (mx - mn) * 0.06; return [mn - p, mx + p];
  }
  function ticks(a, b, n) {
    var step = Math.pow(10, Math.floor(Math.log10((b - a) / n))), e = (b - a) / n / step;
    step *= e >= 5 ? 5 : e >= 2 ? 2 : 1;
    var out = []; for (var v = Math.ceil(a / step) * step; v <= b + 1e-9; v += step) out.push(+v.toFixed(10)); return out;
  }
  function draw(ch, hoverT) {
    var cv = ch.canvas, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    var L = 52, R = ch.right.length ? 52 : 14, T = 34, B = 26, pw = W - L - R, ph = H - T - B;
    var i0 = idxAt(view[0]), i1 = Math.min(S.cols.temps_s.length - 1, idxAt(view[1]));
    var yl = range(ch.left, i0, i1), yr = ch.right.length ? range(ch.right, i0, i1) : null;
    if (ch.left.indexOf('vitesse_pression_index_g_s') >= 0 && yl[1] > 0 && yl[0] < -1.3 * yl[1]) { yl[0] = -1.3 * yl[1]; ch.cut = true; } else ch.cut = false;
    var minG = ch.left.indexOf('pression_index_g') >= 0 ? DISC[disc].g : null;
    if (minG != null && yl[1] < minG * 1.08) yl[1] = minG * 1.08;
    var X = function (t) { return L + (t - view[0]) / (view[1] - view[0]) * pw; };
    var Y = function (v, r) { return T + ph - (v - r[0]) / (r[1] - r[0]) * ph; };
    g.font = '11px Inter, Arial, sans-serif'; g.fillStyle = '#5a6676'; g.strokeStyle = '#d5dbe3'; g.lineWidth = 1;
    ticks(yl[0], yl[1], 5).forEach(function (v) { var y = Math.round(Y(v, yl)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.stroke(); g.textAlign = 'right'; g.fillText(String(v).replace('.', ','), L - 6, y + 4); });
    if (yr) ticks(yr[0], yr[1], 5).forEach(function (v) { g.textAlign = 'left'; g.fillText(String(v).replace('.', ','), L + pw + 6, Y(v, yr) + 4); });
    ticks(view[0], view[1], 8).forEach(function (t) { g.textAlign = 'center'; g.fillText(String(t).replace('.', ',') + ' s', X(t), H - 8); });
    g.save(); g.beginPath(); g.rect(L, T, pw, ph); g.clip();
    S.shots.forEach(function (s) {
      if (s.a != null && s.a < view[1] && s.t > view[0]) { g.fillStyle = judged(s) ? (s.ok ? 'rgba(31,122,61,.18)' : 'rgba(200,50,42,.18)') : 'rgba(242,163,58,.13)'; g.fillRect(X(s.a), T, X(s.t) - X(s.a), ph); }
      if (s.t < view[0] || s.t > view[1]) return; g.strokeStyle = '#f2a33a'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X(s.t), T); g.lineTo(X(s.t), T + ph); g.stroke(); g.setLineDash([]);
    });
    if ((ch.zero || ch.left.indexOf('vitesse_pression_index_g_s') >= 0) && yl[0] < 0 && yl[1] > 0) { var y0z = Math.round(Y(0, yl)) + 0.5; g.strokeStyle = '#1b2430'; g.lineWidth = 1; g.beginPath(); g.moveTo(L, y0z); g.lineTo(L + pw, y0z); g.stroke(); }
    if (minG != null && ch.thirds) {
      [[0, 1 / 3, 'rgba(15,110,140,.05)'], [1 / 3, 2 / 3, 'rgba(15,110,140,.10)'], [2 / 3, 1, 'rgba(15,110,140,.16)']].forEach(function (b, q) {
        var y0 = Y(minG * b[1], yl), y1 = Y(minG * b[0], yl); g.fillStyle = b[2]; g.fillRect(L, y0, pw, y1 - y0);
        if (q < 2) { var yy = Math.round(y0) + 0.5; g.strokeStyle = '#0f6e8c'; g.lineWidth = 1; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(L, yy); g.lineTo(L + pw, yy); g.stroke(); g.setLineDash([]); }
        g.fillStyle = '#0f6e8c'; g.font = '600 11px Inter, Arial, sans-serif'; g.textAlign = 'right'; g.fillText((q + 1) + (q ? 'e' : 'er') + ' tiers', L + pw - 6, (y0 + y1) / 2 + 4);
      });
      g.textAlign = 'left'; g.fillStyle = '#0f6e8c'; g.font = '11px Inter, Arial, sans-serif';
      g.fillText(fmt(minG / 3, 0) + ' g', L + 6, Y(minG / 3, yl) - 4); g.fillText(fmt(2 * minG / 3, 0) + ' g', L + 6, Y(2 * minG / 3, yl) - 4);
    }
    if (minG != null) {
      var ym = Math.round(Y(minG, yl)) + 0.5; g.strokeStyle = '#c8322a'; g.lineWidth = 1.2; g.setLineDash([8, 5]); g.beginPath(); g.moveTo(L, ym); g.lineTo(L + pw, ym); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#c8322a'; g.font = '600 11px Inter, Arial, sans-serif'; g.textAlign = 'left'; g.fillText('Poids de détente minimum ' + DISC[disc].label + ' : ' + minG + ' g', L + 6, ym - 5);
    }
    /* zone de tir du bras (position au tir ± tolérance), depuis l'entrée du bras dans la zone */
    var axA = ch.left.indexOf('angle_bras_deg') >= 0 ? yl : ch.right.indexOf('angle_bras_deg') >= 0 ? yr : null;
    if (axA) S.shots.forEach(function (s) {
      if (s.ref == null || s.t < view[0] || s.arr > view[1]) return;
      var x0 = X(Math.min(s.arr, s.a)), x1 = X(s.t), ya = Y(s.ref + tol, axA), yb = Y(s.ref - tol, axA);
      g.strokeStyle = '#1f7a3d'; g.lineWidth = 1.2; g.setLineDash([2, 3]); g.strokeRect(x0, ya, x1 - x0, yb - ya); g.setLineDash([]);
    });
    var step = Math.max(1, Math.floor((i1 - i0) / (pw * 2)));
    [[ch.left, yl], [ch.right, yr]].forEach(function (p) {
      p[0].forEach(function (k) {
        var a = S.cols[k], t = S.cols.temps_s; g.strokeStyle = COLORS[k] || '#333'; g.lineWidth = k === 'angle_bras_deg' ? 1.2 : 1.8; g.beginPath(); var pen = false;
        for (var i = i0; i <= i1; i += step) { var v = a[i]; if (isNaN(v)) { pen = false; continue; } var x = X(t[i]), y = Y(v, p[1]); if (pen) g.lineTo(x, y); else { g.moveTo(x, y); pen = true; } }
        g.stroke();
      });
    });
    if (hoverT != null && hoverT >= view[0] && hoverT <= view[1]) { g.strokeStyle = '#1b2430'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(hoverT), T); g.lineTo(X(hoverT), T + ph); g.stroke(); }
    if (ch.sel) { g.fillStyle = 'rgba(15,110,140,.15)'; var a1 = Math.min(ch.sel[0], ch.sel[1]), b1 = Math.max(ch.sel[0], ch.sel[1]); g.fillRect(a1, T, b1 - a1, ph); }
    if (ch.cut) { g.fillStyle = '#5a6676'; g.font = 'italic 11px Inter, Arial, sans-serif'; g.textAlign = 'left'; g.fillText('Relâchement après le tir : courbe coupée pour garder l’appui lisible', L + 6, T + ph - 6); }
    g.restore();
    /* étiquettes des tirs : numéro, instant et durée du lâcher */
    g.font = '600 11px Inter, Arial, sans-serif'; g.textAlign = 'center';
    var lastX = -1e9;
    S.shots.forEach(function (s, k) {
      if (s.t < view[0] || s.t > view[1]) return;
      var x = X(s.t), l1 = 'Tir ' + (k + 1) + ' · ' + fmt(s.t, 2) + ' s', l2 = s.d != null ? 'lâcher ' + fmt(s.d, 2) + ' s' : ''; if (judged(s)) l2 = (s.ok ? '✓ ' : '✗ ') + l2;
      var w = Math.max(g.measureText(l1).width, g.measureText(l2).width);
      if (x - w / 2 < lastX + 4) return; lastX = x + w / 2;
      x = Math.min(Math.max(x, L + w / 2), L + pw - w / 2);
      g.fillStyle = '#b86a00'; g.fillText(l1, x, 12); if (l2) { g.fillStyle = judged(s) ? (s.ok ? '#1f7a3d' : '#c8322a') : '#5a6676'; g.font = '11px Inter, Arial, sans-serif'; g.fillText(l2, x, 26); g.font = '600 11px Inter, Arial, sans-serif'; }
    });
    ch.geo = { L: L, pw: pw };
    var rd = ch.read;
    if (hoverT != null) { var j = idxAt(hoverT); rd.innerHTML = '<b>' + fmt(S.cols.temps_s[j], 2) + ' s</b> · ' + ch.left.concat(ch.right).map(function (k) { return '<span style="color:' + COLORS[k] + '">' + LABELS[k].replace(/ \(.*/, '') + ' ' + fmt(S.cols[k][j], 1) + '</span>'; }).join(' · '); }
    else rd.textContent = 'Survolez le graphique pour lire les valeurs. Glissez pour zoomer, double-cliquez pour tout revoir.';
  }
  function redraw(h) { charts.forEach(function (c) { draw(c, h); }); if (h == null) drawSpec(); $('lx-view').textContent = 'Affiché : ' + fmt(view[0], 2) + ' s à ' + fmt(view[1], 2) + ' s'; }
  function tAt(ch, e) { var r = ch.canvas.getBoundingClientRect(), x = e.clientX - r.left; return view[0] + (x - ch.geo.L) / ch.geo.pw * (view[1] - view[0]); }
  function setView(a, b) { var t = S.cols.temps_s, mn = t[0], mx = t[t.length - 1]; a = Math.max(mn, a); b = Math.min(mx, b); if (b - a < 0.2) return; view = [a, b]; redraw(); }
  function build() {
    ['index', 'crosse', 'bras'].forEach(function (g) { $('lx-c-' + g).innerHTML = ''; }); charts = [];
    CHARTS.forEach(function (c) {
      var left = c.left.filter(has), right = c.right.filter(has); if (!left.length && !right.length) return;
      var d = document.createElement('div'); d.className = 'card lx-chart';
      d.innerHTML = '<h3>' + c.title + '</h3><div class="lx-leg">' + left.concat(right).map(function (k) { return '<span><i style="background:' + COLORS[k] + '"></i>' + LABELS[k] + (right.indexOf(k) >= 0 ? ' — axe de droite' : '') + '</span>'; }).join('') + (left.indexOf('pression_index_g') >= 0 ? '<span><i class="minw"></i>Poids de détente minimum</span>' : '') + (c.thirds ? '<span><i class="thirds"></i>Tiers du poids de détente</span>' : '') + (S.shots.length ? '<span><i class="dash"></i>Repère de tir</span>' + bandLeg() : '') + '</div><canvas></canvas><p class="lx-read"></p>';
      $('lx-c-' + c.grp).appendChild(d);
      var ch = { canvas: d.querySelector('canvas'), read: d.querySelector('.lx-read'), left: left, right: right, sel: null, thirds: !!c.thirds, zero: !!c.zero };
      charts.push(ch);
      var down = null;
      ch.canvas.addEventListener('mousemove', function (e) { if (down != null) { var r = ch.canvas.getBoundingClientRect(); ch.sel = [down, e.clientX - r.left]; } redraw(tAt(ch, e)); });
      ch.canvas.addEventListener('mouseleave', function () { redraw(); });
      ch.canvas.addEventListener('mousedown', function (e) { var r = ch.canvas.getBoundingClientRect(); down = e.clientX - r.left; });
      window.addEventListener('mouseup', function (e) {
        if (down == null) return; var r = ch.canvas.getBoundingClientRect(), up = e.clientX - r.left;
        if (Math.abs(up - down) > 8) { var a = view[0] + (Math.min(up, down) - ch.geo.L) / ch.geo.pw * (view[1] - view[0]), b = view[0] + (Math.max(up, down) - ch.geo.L) / ch.geo.pw * (view[1] - view[0]); ch.sel = null; down = null; setView(a, b); }
        else { ch.sel = null; down = null; redraw(); }
      });
      ch.canvas.addEventListener('dblclick', function () { setView(-1e9, 1e9); });
      ch.canvas.addEventListener('touchmove', function (e) { var tt = e.touches[0]; redraw(tAt(ch, tt)); e.preventDefault(); }, { passive: false });
    });
  }

  /* ---------- Graphique spécifique : début du lâcher et position du bras, tous les tirs superposés ---------- */
  function specCard() {
    var box = $('lx-spec'); if (!box) return;
    if (!S.shots.some(function (x) { return x.ref != null; })) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="card lx-chart"><h3>Début du lâcher et position du bras (' + (mode === 'prec' ? 'précision' : 'vitesse') + ')</h3>' +
      '<div class="lx-leg"><span><i class="zone"></i>Zone de tir : position du bras au tir ± ' + fmt(tol, 1) + '°</span><span><i style="background:#9aa5b1"></i>Bras avant le lâcher</span><span><i style="background:#1f7a3d"></i>' + OKL() + '</span><span><i style="background:#c8322a"></i>' + KOL() + '</span><span><b style="color:#1b2430">●</b> début du lâcher</span></div>' +
      '<p class="lx-read" style="margin-top:0"><b>' + (function () { var j = S.shots.filter(function (x) { return x.ok != null; }); return j.filter(function (x) { return x.ok; }).length + ' / ' + j.length; })() + '' + (mode === 'prec' ? ' lâchers commencés bras sur la cible' : ' appuis commencés pendant la montée du bras') + '</b></p><canvas></canvas><p class="lx-read">Tous les tirs superposés, alignés sur l’instant du tir (0 s). En hauteur : l’écart du bras par rapport à sa position au moment du tir (positif = au-dessus). ' + (mode === 'prec' ? 'Le bras arrive par le haut. Le lâcher est bon quand il commence dans la zone de tir et que la courbe y reste jusqu’au tir.' : 'Le bras arrive par le bas. L’appui est bon quand il commence pendant la montée, avant que la courbe n’entre dans la zone de tir.') + '</p></div>';
    drawSpec();
  }
  function drawSpec() {
    var box = $('lx-spec'), cv = box && box.querySelector('canvas'); if (!cv) return;
    var dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    var T = S.cols.temps_s, AA = S.cols.angle_bras_deg, L = 52, R = 14, Tp = 12, B = 26, pw = W - L - R, ph = H - Tp - B;
    var t0 = -3, t1 = 0.5, sh = S.shots.filter(function (x) { return x.ref != null; });
    var mn = -tol * 2, mx = tol * 2;
    sh.forEach(function (s) { for (var i = idxAt(s.t + t0); i <= idxAt(s.t + t1); i++) { var v = AA[i] - s.ref; if (!isNaN(v)) { mn = Math.min(mn, v); mx = Math.max(mx, v); } } });
    var pad = (mx - mn) * 0.06; mn -= pad; mx += pad;
    var X = function (t) { return L + (t - t0) / (t1 - t0) * pw; }, Y = function (v) { return Tp + ph - (v - mn) / (mx - mn) * ph; };
    g.font = '11px Inter, Arial, sans-serif'; g.fillStyle = '#5a6676'; g.strokeStyle = '#d5dbe3'; g.lineWidth = 1;
    ticks(mn, mx, 6).forEach(function (v) { var y = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.stroke(); g.textAlign = 'right'; g.fillText(String(v).replace('.', ',') + '°', L - 6, y + 4); });
    ticks(t0, t1, 7).forEach(function (t) { g.textAlign = 'center'; g.fillText((t > 0 ? '+' : '') + String(t).replace('.', ',') + ' s', X(t), H - 8); });
    g.fillStyle = 'rgba(31,122,61,.10)'; g.fillRect(L, Y(tol), pw, Y(-tol) - Y(tol));
    g.strokeStyle = '#1f7a3d'; g.setLineDash([3, 3]); [tol, -tol].forEach(function (v) { var y = Math.round(Y(v)) + 0.5; g.beginPath(); g.moveTo(L, y); g.lineTo(L + pw, y); g.stroke(); }); g.setLineDash([]);
    g.strokeStyle = '#f2a33a'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X(0), Tp); g.lineTo(X(0), Tp + ph); g.stroke(); g.setLineDash([]);
    g.save(); g.beginPath(); g.rect(L, Tp, pw, ph); g.clip();
    sh.forEach(function (s) {
      var i0 = idxAt(s.t + t0), i1 = idxAt(s.t + t1), col = s.ok ? '#1f7a3d' : '#c8322a';
      [[i0, idxAt(s.a), '#9aa5b1', 1.2], [idxAt(s.a), idxAt(s.t), col, 2.6], [idxAt(s.t), i1, '#9aa5b1', 1.2]].forEach(function (seg) {
        g.strokeStyle = seg[2]; g.lineWidth = seg[3]; g.beginPath(); var pen = false;
        for (var i = seg[0]; i <= seg[1]; i++) { var v = AA[i] - s.ref; if (isNaN(v)) { pen = false; continue; } var x = X(T[i] - s.t), y = Y(v); if (pen) g.lineTo(x, y); else { g.moveTo(x, y); pen = true; } }
        g.stroke();
      });
      var ia = idxAt(s.a), xa = X(T[ia] - s.t), ya = Y(AA[ia] - s.ref);
      g.fillStyle = col; g.beginPath(); g.arc(xa, ya, 4.5, 0, 6.3); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = col; g.font = '600 11px Inter, Arial, sans-serif'; g.textAlign = 'right'; g.fillText('Tir ' + (S.shots.indexOf(s) + 1), xa - 7, ya - 6);
    });
    g.restore();
  }
  function discRow(m, title, extra) {
    return '<div class="lx-disc lx-fam' + (mode === m ? ' on' : '') + '" role="group" aria-label="Disciplines de ' + title.toLowerCase() + '"><b>' + title + ' :</b> ' +
      Object.keys(DISC).filter(function (k) { return DISC[k].m === m; }).map(function (k) { return '<button type="button" class="lx-b' + (k === disc ? '' : ' ghost') + '" data-disc="' + k + '" aria-pressed="' + (k === disc) + '">' + DISC[k].d + ' (' + DISC[k].g + ' g)</button>'; }).join(' ') + extra + '</div>';
  }
  /* ---------- Tableau des tirs ---------- */
  function shotTable(kind) {
    if (!S.shots.length) return '';
    var T = S.cols.temps_s, P = S.cols.pression_index_g, A = has('angle_bras_deg') ? S.cols.angle_bras_deg : null, V = has('vitesse_bras_deg_s') ? S.cols.vitesse_bras_deg_s : null;
    var rows = S.shots.map(function (sh, k) {
      var i = idxAt(sh.t), j0 = idxAt(sh.a != null ? sh.a : sh.t - 2), j1 = idxAt(sh.t + 1), pk = NaN;
      if (P) for (var j = j0; j <= j1; j++) if (!(P[j] <= pk)) pk = isNaN(pk) ? P[j] : Math.max(pk, P[j]);
      return { n: k + 1, vd: sh.ok == null ? '' : sh.ok ? '<span class="lx-ok">✓ bras sur la cible</span>' : '<span class="lx-ko">✗ ' + esc(sh.why) + '</span>', vok: sh.ok, t: sh.t, dt: k ? sh.t - S.shots[k - 1].t : NaN, d: sh.d != null ? sh.d : NaN, pk: pk, em: pk - DISC[disc].g, a: A ? A[i] : NaN, v: V ? V[i] : NaN };
    });
    function avg(key) { var v = rows.map(function (r) { return r[key]; }).filter(function (x) { return !isNaN(x); }); return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : NaN; }
    function mm(key, f) { var v = rows.map(function (r) { return r[key]; }).filter(function (x) { return !isNaN(x); }); return v.length ? fmt(Math.min.apply(null, v), f) + ' – ' + fmt(Math.max.apply(null, v), f) : '–'; }
    function okCount() { var j = rows.filter(function (r) { return r.vok != null; }), o = j.filter(function (r) { return r.vok; }).length; return j.length ? o + ' / ' + j.length + (mode === 'prec' ? ' bras sur la cible' : ' appuis pendant la montée') : ''; }
    function tbl(title, cols, foot) {
      return '<div class="card lx-tirs"><h3>' + title + '</h3><div class="tp-tw"><table class="tp-t lx-tt"><thead><tr>' + cols.map(function (c) { return '<th>' + c[0] + '</th>'; }).join('') + '</tr></thead><tbody>' +
        rows.map(function (r) { return '<tr data-t="' + r.t + '" title="Zoomer sur ce tir">' + cols.map(function (c) { return '<td' + (c[1] === 'vd' ? ' class="l"' : '') + '>' + (c[1] === 'n' ? 'Tir ' + r.n : c[1] === 'vd' ? r.vd : fmt(r[c[1]], c[2])) + '</td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody><tfoot><tr class="avg"><td>Moyenne</td>' + cols.slice(1).map(function (c) { return '<td' + (c[1] === 'vd' ? ' class="l"' : '') + '>' + (c[1] === 't' ? '' : c[1] === 'vd' ? okCount() : fmt(avg(c[1]), c[2])) + '</td>'; }).join('') + '</tr>' +
        '<tr class="mm"><td>Mini – maxi</td>' + cols.slice(1).map(function (c) { return '<td>' + (c[1] === 't' || c[1] === 'vd' ? '' : mm(c[1], c[2])) + '</td>'; }).join('') + '</tr></tfoot></table></div>' + foot + '</div>';
    }
    if (kind === 'bras') {
      var cb = [['Tir', 'n', 0], ['Instant (s)', 't', 2]];
      if (A) cb.push(['Angle du bras au tir (°)', 'a', 1]);
      if (V) cb.push(['Vitesse du bras au tir (°/s)', 'v', 1]);
      return cb.length > 2 ? tbl('Le bras au moment du tir', cb, '<p class="lx-read">Valeurs à l’instant du repère de tir. Cliquez sur une ligne pour zoomer sur le tir.</p>') : '';
    }
    var cols = [['Tir', 'n', 0], ['Instant (s)', 't', 2], ['Intervalle depuis le tir précédent (s)', 'dt', 1], ['Durée du lâcher (s)', 'd', 2], ['Max pression index (g)', 'pk', 0], ['Écart au minimum ' + DISC[disc].label + ' (g)', 'em', 0]];
    var h = tbl('Le lâcher (index)', cols, '<p class="lx-read">Durée du lâcher : de ' + fmt(S.seuil, 0) + ' g sur la queue de détente jusqu’au repère de tir. Max pression index : maximum entre le début du lâcher et 1 s après le repère. Cliquez sur une ligne pour zoomer sur le tir.</p>');
    return h;
  }
  /* ---------- Détail du lâcher : temps pour chaque tiers du poids de détente ---------- */
  function lacherTable() {
    var P = S.cols.pression_index_g; if (!S.shots.length || !P) return '';
    var T = S.cols.temps_s, W = DISC[disc].g, lv = [S.seuil, W / 3, 2 * W / 3, W];
    function cross(i0, i1, g) {            // premier passage au-dessus de g entre i0 et i1, interpolé
      for (var i = Math.max(1, i0); i <= i1; i++) if (P[i] >= g && P[i - 1] < g) return T[i - 1] + (g - P[i - 1]) / (P[i] - P[i - 1]) * (T[i] - T[i - 1]);
      return (P[i0] >= g) ? T[i0] : NaN;
    }
    var rows = S.shots.map(function (sh, k) {
      var i0 = idxAt(sh.a != null ? sh.a : sh.t - 2) - 1, i1 = idxAt(sh.t + 1.5);
      if (i0 < 0) i0 = 0;
      var c = [sh.a != null ? sh.a : cross(i0, i1, lv[0])];
      for (var q = 1; q <= 3; q++) c.push(cross(i0, i1, lv[q]));
      var d = [c[1] - c[0], c[2] - c[1], c[3] - c[2]];
      return { n: k + 1, d1: d[0], d2: d[1], d3: d[2], tot: c[3] - c[0], ok: !isNaN(c[3]),
        v1: (lv[1] - lv[0]) / d[0], v2: (lv[2] - lv[1]) / d[1], v3: (lv[3] - lv[2]) / d[2], vt: (lv[3] - lv[0]) / (c[3] - c[0]) };
    });
    function avg(key) { var v = rows.map(function (r) { return r[key]; }).filter(function (x) { return !isNaN(x); }); return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : NaN; }
    function cell(v) { return isNaN(v) ? '<span class="lx-na">non atteint</span>' : fmt(v, 2); }
    function sp(v) { return isNaN(v) ? '' : '<br><span class="lx-gs">' + fmt(v, 0) + ' g/s</span>'; }
    function pct(r, key) { return (!isNaN(r[key]) && r.tot > 0) ? ' <small>(' + Math.round(r[key] / r.tot * 100) + ' %)</small>' : ''; }
    var a1 = avg('d1'), a2 = avg('d2'), a3 = avg('d3'), at = avg('tot');
    var hd = function (q, a, b) { return q + ' tiers<br><small>' + fmt(a, 0) + ' → ' + fmt(b, 0) + ' g · temps (s)</small>'; };
    var h = '<div class="card lx-tirs"><h3>Le détail du lâcher (index)</h3>' +
      '<p class="lx-read" style="margin-top:0">Temps pour franchir chaque tiers du poids de détente minimum (' + DISC[disc].label + ' : ' + W + ' g), depuis le début du lâcher (' + fmt(S.seuil, 0) + ' g). Entre parenthèses : la part de chaque tiers dans la durée totale. En dessous : la vitesse de montée de la pression, en grammes par seconde.</p>' +
      '<div class="tp-tw"><table class="tp-t lx-tt"><thead><tr><th>Tir</th><th>' + hd('1er', S.seuil, W / 3) + '</th><th>' + hd('2e', W / 3, 2 * W / 3) + '</th><th>' + hd('3e', 2 * W / 3, W) + '</th><th>Total jusqu’à ' + W + ' g<br><small>temps (s)</small></th></tr></thead><tbody>' +
      rows.map(function (r) { return '<tr data-t="' + S.shots[r.n - 1].t + '" title="Zoomer sur ce tir"><td>Tir ' + r.n + '</td><td>' + cell(r.d1) + pct(r, 'd1') + sp(r.v1) + '</td><td>' + cell(r.d2) + pct(r, 'd2') + sp(r.v2) + '</td><td>' + cell(r.d3) + pct(r, 'd3') + sp(r.v3) + '</td><td>' + cell(r.tot) + sp(r.vt) + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr class="avg"><td>Moyenne</td><td>' + fmt(a1, 2) + sp(avg('v1')) + '</td><td>' + fmt(a2, 2) + sp(avg('v2')) + '</td><td>' + fmt(a3, 2) + sp(avg('v3')) + '</td><td>' + fmt(at, 2) + sp(avg('vt')) + '</td></tr></tfoot></table></div>';
    var nok = rows.filter(function (r) { return !r.ok; }).length;
    if (nok) h += '<p class="lx-read">' + nok + ' tir' + (nok > 1 ? 's n’atteignent' : ' n’atteint') + ' pas ' + W + ' g : les tiers non franchis sont exclus des moyennes.</p>';
    return h + '</div>';
  }
  /* ---------- Tableaux ---------- */
  function tableHTML(r, max) {
    if (!r || r.length < 2) return '';
    var w = r[0].length; while (w > 0 && r.every(function (x) { return x[w - 1] === ''; })) w--;
    var body = r.slice(1).filter(function (x) { return x.some(function (c) { return c !== ''; }); }).slice(0, max || 500);
    return '<div class="tp-tw"><table class="tp-t"><thead><tr>' + r[0].slice(0, w).map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      body.map(function (x) { return '<tr>' + x.slice(0, w).map(function (c) { return '<td>' + esc(typeof c === 'number' ? String(Math.round(c * 1000) / 1000).replace('.', ',') : c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function show() {
    var t = S.cols.temps_s, n = t.length, dur = t[n - 1] - t[0];
    var pk = -Infinity; (S.cols.pression_index_g || []).forEach(function (v) { if (v > pk) pk = v; });
    $('lx-out').hidden = false;
    $('lx-head').innerHTML = (S.simulated ? '<p class="lx-warn"><b>Données simulées :</b> ce fichier vient du simulateur du logiciel, pas d’un vrai tireur.</p>' : '') +
      '<div class="kicker">ShotLab · analyse des données du tir</div><h2>' + esc(S.name) + '</h2>' +
      discRow('prec', 'Précision', ' <label class="lx-tol">Tolérance du bras <input type="number" id="lx-tol" min="0.2" max="5" step="0.1" value="' + tol + '"> °</label> <small class="lx-hint">Le bras monte au-dessus de la cible puis redescend doucement : le lâcher doit commencer au dernier moment, quand le bras est revenu à moins de la tolérance de sa position de tir. Vert si c’est le cas, rouge sinon.</small>') +
      discRow('vit', 'Vitesse', ' <small class="lx-hint">Le bras arrive par le bas et le tireur commence à appuyer pendant la montée, avant d’être en position de tir : vert si c’est le cas, rouge si l’appui ne commence qu’une fois le bras en position. Même tolérance que la précision.</small>') +
      '<div class="lx-kpi">' + [['Durée', fmt(dur, 1) + ' s'], ['Mesures', n.toLocaleString('fr-FR')], ['Fréquence', fmt((n - 1) / dur, 0) + ' par s'], ['Repères de tir', S.shots.length], ['Max pression index', fmt(pk, 0) + ' g']]
        .map(function (k) { return '<div class="card"><small>' + k[0] + '</small><b>' + k[1] + '</b></div>'; }).join('') + '</div>' +
      (S.info.length ? '<details class="lx-det"><summary>Informations de la feuille Lisez-moi</summary>' + S.info.map(function (r) { return '<p><b>' + esc(r[0]) + ' :</b> ' + esc(r[1]) + '</p>'; }).join('') + '</details>' : '');
    $('lx-shots').innerHTML = S.shots.length ? '<b>Aller au tir :</b> ' + S.shots.map(function (s, i) { return '<button type="button" class="lx-b" data-t="' + s.t + '">Tir ' + (i + 1) + ' (' + fmt(s.t, 1) + ' s)</button>'; }).join(' ') + ' <button type="button" class="lx-b ghost" data-all="1">Toute la séance</button>' : '';
    var extra = '';
    if (S.tirs && S.tirs.length > 1) extra += '<div class="card"><h3>Feuille « Tirs »</h3>' + tableHTML(S.tirs) + '</div>';
    if (S.dep && S.dep.length > 1) extra += '<div class="card"><h3>Feuille « Deplacements » : passages d’une cible à l’autre</h3>' + tableHTML(S.dep) + '</div>';
    if (S.par && S.par.length > 1) extra += '<details class="card lx-det"><summary><b>Feuille « Parametres »</b> : les réglages utilisés pour cet export</summary>' + tableHTML(S.par) + '</details>';
    if (S.eta && S.eta.length > 1) extra += '<details class="card lx-det"><summary><b>Feuille « Etalonnage »</b></summary>' + tableHTML(S.eta) + '</details>';
    $('lx-extra').innerHTML = extra;
    verdicts();
    $('lx-tirs').innerHTML = shotTable(); $('lx-lacher').innerHTML = lacherTable(); $('lx-bras').innerHTML = shotTable('bras');
    view = [t[0], t[n - 1]];
    build(); specCard(); ['index', 'crosse', 'bras'].forEach(function (g) { var sec = $('lx-g-' + g); sec.hidden = !sec.querySelector('.card'); }); redraw();
    $('lx-out').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function load(buf, name) {
    try { S = parse(new Uint8Array(buf), name); msg('Fichier lu ✓ ' + S.cols.temps_s.length.toLocaleString('fr-FR') + ' mesures.'); show(); }
    catch (e) { msg(e.message || 'Fichier illisible.', true); }
  }
  function readFile(f) { if (!f) return; var r = new FileReader(); r.onload = function () { load(r.result, f.name); }; r.readAsArrayBuffer(f); }

  $('lx-open').addEventListener('click', function () { $('lx-file').value = ''; $('lx-file').click(); });
  $('lx-file').addEventListener('change', function () { readFile(this.files[0]); });
  $('lx-demo').addEventListener('click', function () {
    msg('Chargement de la séance simulée…');
    fetch('docs/seance-simulation.xlsx').then(function (r) { if (!r.ok) throw new Error(); return r.arrayBuffer(); }).then(function (b) { load(b, 'Séance simulée (exemple)'); }, function () { msg('Le fichier d’exemple n’a pas pu être chargé.', true); });
  });
  var dz = $('lx-drop');
  ['dragenter', 'dragover'].forEach(function (e) { dz.addEventListener(e, function (ev) { ev.preventDefault(); dz.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (e) { dz.addEventListener(e, function (ev) { ev.preventDefault(); dz.classList.remove('over'); }); });
  dz.addEventListener('drop', function (ev) { readFile(ev.dataTransfer.files[0]); });
  $('lx-head').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-disc]'); if (!b) return; disc = b.dataset.disc; mode = DISC[disc].m; verdicts(); try { localStorage.setItem('tp-disc', disc); localStorage.setItem('tp-mode', mode); } catch (x) {}
    [].forEach.call(document.querySelectorAll('.lx-fam'), function (x) { x.classList.toggle('on', !!x.querySelector('button[data-disc="' + disc + '"]')); });
    [].forEach.call(document.querySelectorAll('button[data-disc]'), function (x) { var on = x.dataset.disc === disc; x.classList.toggle('ghost', !on); x.setAttribute('aria-pressed', String(on)); });
    $('lx-tirs').innerHTML = shotTable(); $('lx-lacher').innerHTML = lacherTable(); $('lx-bras').innerHTML = shotTable('bras'); build(); specCard(); redraw();
  });
  $('lx-head').addEventListener('change', function (e) { if (e.target.id !== 'lx-tol') return; var v = parseFloat(String(e.target.value).replace(',', '.')); if (!(v > 0)) return; tol = v; try { localStorage.setItem('tp-tol', v); } catch (x) {} verdicts(); $('lx-tirs').innerHTML = shotTable(); build(); specCard(); redraw(); });
  $('lx-bras').addEventListener('click', function (e) { var tr = e.target.closest('tr[data-t]'); if (!tr) return; var t = +tr.dataset.t; setView(t - 3, t + 1.5); $('lx-g-index').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('lx-lacher').addEventListener('click', function (e) { var tr = e.target.closest('tr[data-t]'); if (!tr) return; var t = +tr.dataset.t; setView(t - 3, t + 1.5); $('lx-g-index').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('lx-tirs').addEventListener('click', function (e) { var tr = e.target.closest('tr[data-t]'); if (!tr) return; var t = +tr.dataset.t; setView(t - 3, t + 1.5); $('lx-g-index').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  $('lx-shots').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; if (b.dataset.all) setView(-1e9, 1e9); else { var t = +b.dataset.t; setView(t - 3, t + 1.5); } });
  window.addEventListener('resize', function () { if (S) redraw(); });
})();
