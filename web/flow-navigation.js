(() => {
  const nav = [...document.querySelectorAll('.sidebar nav a')];
  if (!nav.length) return;
  const title = document.getElementById('page-title');
  const views = {
    overview: ['overview','workspace-map-panel','attention-panel'],
    memory: ['memory-page-header','decisions','project-state'],
    review: ['review-page-header','candidates','drift'],
    connections: ['connect-page-header','connections','devices','history']
  };
  const labels = {overview:'Your workspace',memory:'Project memory',review:'Review & resolve',connections:'Connections'};
  const sections = ['overview','workspace-map-panel','attention-panel','memory-page-header','decisions','project-state','review-page-header','candidates','drift','connect-page-header','connections','devices','history'];
  const contextPack = document.querySelector('.section-grid > .panel:nth-child(2)');
  const decisionPanel = document.querySelector('.section-grid > .panel:first-child');
  const legacyHashes = {overview:'overview',decisions:'memory','project-state':'memory',candidates:'review',drift:'review',connections:'connections',devices:'connections',history:'connections','workspace-map-panel':'overview','attention-panel':'overview'};
  const pageFromHash = () => {
    const key = location.hash.slice(1);
    return views[key] ? key : (legacyHashes[key] || 'overview');
  };
  function activate(page, updateHash = false) {
    page = legacyHashes[page] || page;
    if (!views[page]) page = 'overview';
    const visible = new Set(views[page]);
    sections.forEach(id => {
      const node = document.getElementById(id);
      if (node) node.hidden = !visible.has(id);
    });
    if (contextPack) contextPack.hidden = page !== 'overview';
    if (decisionPanel) decisionPanel.hidden = page !== 'memory';
    const grid = document.querySelector('.section-grid');
    if (grid) grid.hidden = page !== 'overview' && page !== 'memory';
    nav.forEach(link => {
      const active = link.dataset.page === page;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    });
    if (title) title.textContent = labels[page];
    if (updateHash && location.hash !== '#' + page) history.pushState({continuumPage:page},'','#' + page);
    window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  const pagesByHash = {overview:'overview',decisions:'memory',candidates:'review',connections:'connections'};
  const fallbackPages = ['overview','memory','review','connections'];
  nav.forEach((link,index) => {
    const page = pagesByHash[link.getAttribute('href')?.slice(1)] || fallbackPages[index] || 'overview';
    link.dataset.page = page;
    link.addEventListener('click',event => {
      event.preventDefault();
      activate(page,true);
    });
  });
  window.addEventListener('hashchange',() => activate(pageFromHash()));
  window.addEventListener('popstate',() => activate(pageFromHash()));
  activate(pageFromHash());
  window.continuumNavigate = activate;
})();