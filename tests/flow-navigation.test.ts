import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../web/flow-navigation.js', import.meta.url), 'utf8');

function boot(hash = '') {
  const ids = [
    'overview', 'workspace-map-panel', 'attention-panel',
    'memory-page-header', 'decisions', 'project-state',
    'review-page-header', 'candidates', 'drift',
    'connect-page-header', 'connections', 'devices', 'history'
  ];
  const elements = new Map(ids.map(id => [id, { id, hidden: false }]));
  const title = { textContent: '' };
  const grid = { hidden: false };
  const decisionPanel = elements.get('decisions');
  const packPanel = { hidden: false };
  const handlers = new Map();
  const nav = ['overview', 'decisions', 'candidates', 'connections'].map(href => {
    const classes = new Set();
    const attributes = {};
    return {
      dataset: {},
      classList: { toggle(name, enabled) { enabled ? classes.add(name) : classes.delete(name); } },
      getAttribute(name) { return name === 'href' ? '#' + href : null; },
      setAttribute(name, value) { attributes[name] = value; },
      removeAttribute(name) { delete attributes[name]; },
      addEventListener(name, callback) { handlers.set(href + ':' + name, callback); },
      isActive: () => classes.has('active'),
      current: () => attributes['aria-current']
    };
  });
  const location = { hash };
  const windowListeners = {};
  const window = {
    addEventListener(name, callback) { windowListeners[name] = callback; },
    scrollTo() {},
  };
  const history = {
    pushState(_state, _title, next) { location.hash = next; }
  };
  const document = {
    querySelectorAll(selector) { return selector === '.sidebar nav a' ? nav : []; },
    querySelector(selector) { return selector === '.section-grid' ? grid : null; },
    getElementById(id) {
      if (id === 'page-title') return title;
      if (id === 'pack-form') return { closest: () => packPanel };
      return elements.get(id) || null;
    }
  };
  runInNewContext(source, {
    document, window, location, history,
    matchMedia: () => ({ matches: true })
  });
  return { elements, title, grid, decisionPanel, packPanel, nav, handlers, location, windowListeners, window };
}

describe('Continuum Flow destination navigation', () => {
  it('shows only Home sections and the context pack on Home', () => {
    const app = boot('#overview');
    expect(app.elements.get('overview').hidden).toBe(false);
    expect(app.elements.get('workspace-map-panel').hidden).toBe(false);
    expect(app.elements.get('attention-panel').hidden).toBe(false);
    expect(app.elements.get('decisions').hidden).toBe(true);
    expect(app.elements.get('project-state').hidden).toBe(true);
    expect(app.packPanel.hidden).toBe(false);
    expect(app.title.textContent).toBe('Your workspace');
    expect(app.nav[0].current()).toBe('page');
  });

  it('groups decisions and project structure under Memory', () => {
    const app = boot('#memory');
    expect(app.elements.get('memory-page-header').hidden).toBe(false);
    expect(app.elements.get('decisions').hidden).toBe(false);
    expect(app.elements.get('project-state').hidden).toBe(false);
    expect(app.elements.get('overview').hidden).toBe(true);
    expect(app.packPanel.hidden).toBe(true);
    expect(app.title.textContent).toBe('Project memory');
    expect(app.nav[1].isActive()).toBe(true);
  });

  it('groups candidates and drift under Review', () => {
    const app = boot('#review');
    expect(app.elements.get('review-page-header').hidden).toBe(false);
    expect(app.elements.get('candidates').hidden).toBe(false);
    expect(app.elements.get('drift').hidden).toBe(false);
    expect(app.elements.get('overview').hidden).toBe(true);
    expect(app.grid.hidden).toBe(true);
    expect(app.title.textContent).toBe('Review & resolve');
    expect(app.nav[2].isActive()).toBe(true);
  });

  it('groups connections, devices and history under Connect', () => {
    const app = boot('#connections');
    expect(app.elements.get('connect-page-header').hidden).toBe(false);
    expect(app.elements.get('connections').hidden).toBe(false);
    expect(app.elements.get('devices').hidden).toBe(false);
    expect(app.elements.get('history').hidden).toBe(false);
    expect(app.elements.get('overview').hidden).toBe(true);
    expect(app.title.textContent).toBe('Connections');
    expect(app.nav[3].isActive()).toBe(true);
  });

  it('maps legacy deep links to their new Flow destinations', () => {
    expect(boot('#candidates').nav[2].isActive()).toBe(true);
    expect(boot('#project-state').nav[1].isActive()).toBe(true);
    expect(boot('#devices').nav[3].isActive()).toBe(true);
  });

  it('updates browser history when a destination is selected', () => {
    const app = boot('#overview');
    app.handlers.get('candidates:click')({ preventDefault() {} });
    expect(app.location.hash).toBe('#review');
    expect(app.nav[2].isActive()).toBe(true);
  });
});
