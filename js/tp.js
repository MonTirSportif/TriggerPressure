/* TriggerPressure : menu mobile et retour en haut */
(function () {
  var bar = document.querySelector('header .bar'), nav = document.getElementById('nav');
  if (bar && nav) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'burger'; b.setAttribute('aria-expanded', 'false'); b.textContent = '☰ Menu';
    var m = document.createElement('nav'); m.className = 'mnav'; m.hidden = true; m.setAttribute('aria-label', 'Menu');
    m.innerHTML = nav.innerHTML;
    bar.appendChild(b); document.body.appendChild(m);
    function place() { var h = document.querySelector('header').getBoundingClientRect().bottom; m.style.top = h + 'px'; }
    b.addEventListener('click', function () { place(); m.hidden = !m.hidden; b.setAttribute('aria-expanded', String(!m.hidden)); b.textContent = m.hidden ? '☰ Menu' : '✕ Fermer'; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !m.hidden) b.click(); });
  }
  var t = document.createElement('button'); t.type = 'button'; t.className = 'totop'; t.setAttribute('aria-label', 'Haut de page'); t.innerHTML = '&#8593;';
  document.body.appendChild(t);
  t.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  function tog() { t.classList.toggle('on', window.scrollY > 600); } window.addEventListener('scroll', tog, { passive: true }); tog();
})();
/* Application installable et consultable hors connexion */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}
