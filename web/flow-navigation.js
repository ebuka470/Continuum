(() => {
  const nav = [...document.querySelectorAll('.sidebar nav a')];
  if (!nav.length) return;

  const title = document.getElementById('page-title');
  const grid = document.querySelector('.section-grid');
  const decisionPanel = document.getElementById('decisions');
  const contextPackPanel = document.getElementById('pack-form')?.closest('.panel');

  const pages = {
    overview: {
      title: 'Your workspace',
      sections: ['home-start', 'overview', 'workspace-map-panel', 'attention-panel'],
      showGrid: true,
      showDecision: false,
      showPack: true
    },
    memory: {
      title: 'Project memory',
      sections: ['memory-page-header', 'memory-feed', 'decisions', 'project-state'],
      showGrid: true,
      showDecision: true,
      showPack: false
    },
    review: {
      title: 'Review & resolve',
      sections: ['review-page-header', 'candidates', 'drift'],
      showGrid: false
    },
    connections: {
      title: 'Connections',
      sections: ['connect-page-header', 'connections', 'devices', 'history'],
      showGrid: false
    }
  };

  const legacyHashes = {
    decisions: 'memory',
    'project-state': 'memory',
    candidates: 'review',
    drift: 'review',
    connections: 'connections',
    devices: 'connections',
    history: 'connections',
    'workspace-map-panel': 'overview',
    'attention-panel': 'overview'
  };

  const pageFromHash = () => {
    const key = location.hash.replace(/^#/, '');
    return pages[key] ? key : (legacyHashes[key] || 'overview');
  };

  function activate(requestedPage, updateHash = false) {
    const page = legacyHashes[requestedPage] || requestedPage;
    const config = pages[page] || pages.overview;
    const visible = new Set(config.sections);

    for (const id of [
      'home-start', 'overview', 'workspace-map-panel', 'attention-panel',
      'memory-page-header', 'memory-feed', 'decisions', 'project-state',
      'review-page-header', 'candidates', 'drift',
      'connect-page-header', 'connections', 'devices', 'history'
    ]) {
      const section = document.getElementById(id);
      if (section) section.hidden = !visible.has(id);
    }

    if (grid) grid.hidden = !config.showGrid;
    if (decisionPanel) decisionPanel.hidden = !config.showDecision;
    if (contextPackPanel) contextPackPanel.hidden = !config.showPack;

    nav.forEach(link => {
      const active = link.dataset.page === page;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    if (title) title.textContent = config.title;
    if (updateHash && location.hash !== '#' + page) {
      history.pushState({ continuumPage: page }, '', '#' + page);
    }
    window.scrollTo({
      top: 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    });
  }

  const pagesByHash = {
    overview: 'overview',
    decisions: 'memory',
    candidates: 'review',
    connections: 'connections'
  };
  const fallbackPages = ['overview', 'memory', 'review', 'connections'];

  nav.forEach((link, index) => {
    const page = pagesByHash[link.getAttribute('href')?.slice(1)] || fallbackPages[index] || 'overview';
    link.dataset.page = page;
    link.addEventListener('click', event => {
      event.preventDefault();
      activate(page, true);
    });
  });

  window.addEventListener('hashchange', () => activate(pageFromHash()));
  window.addEventListener('popstate', () => activate(pageFromHash()));
  activate(pageFromHash());
  window.continuumNavigate = activate;
})();