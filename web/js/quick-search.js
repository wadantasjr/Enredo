Enredo.quickSearch = ((app) => {
  'use strict';

  const { $, esc, icon } = app.dom;
  const { t, tx } = app.preferences;

  let results = [], active = 0;

  function open() {
    if (app.session.atHome || !app.store.project()) return;
    app.workspace.closeMenus();
    const dialog = $('quickSearch');
    $('quickSearchInput').placeholder = t('quickSearchPlaceholder');
    $('quickSearchInput').value = '';
    update();
    if (!dialog.open) dialog.showModal();
    $('quickSearchInput').focus();
  }

  function close() {
    if ($('quickSearch').open) $('quickSearch').close();
  }

  function update() {
    results = app.storyIndex.search($('quickSearchInput').value);
    active = 0;
    const list = $('quickSearchResults');
    if (!$('quickSearchInput').value.trim()) {
      list.innerHTML = '<li class="quick-search-hint">' + tx('quickSearchHint') + '</li>';
      return;
    }
    if (!results.length) {
      list.innerHTML = '<li class="quick-search-hint">' + tx('quickSearchEmpty') + '</li>';
      return;
    }
    list.innerHTML = results.map((result,index) => '<li role="option" id="quickSearch-' + index + '" data-index="' + index + '" aria-selected="' + (index === active) +
      '">' + icon(result.icon) + '<span class="clip"><strong class="clip">' + esc(result.title.trim() || t('untitled')) + '</strong><small class="clip">' +
      esc(result.detail) + '</small></span><span class="quick-search-kind">' + tx('searchKind-' + result.kind) + '</span></li>').join('');
    highlight();
  }

  function highlight() {
    const items = $('quickSearchResults').querySelectorAll('[role="option"]');
    items.forEach((item,index) => item.setAttribute('aria-selected',index === active));
    items[active]?.scrollIntoView({block:'nearest'});
    $('quickSearchInput').setAttribute('aria-activedescendant',items.length ? 'quickSearch-' + active : '');
  }

  function choose(result) {
    if (!result) return;
    close();
    const p = app.store.project();
    if (result.kind === 'node') app.workspace.showBeat(result.id);
    else if (result.kind === 'chapter') {
      app.store.state.chapter = result.id;
      app.session.readingOpen = false;
      app.session.selection = null;
      app.workspace.switchView('timeline');
      if (app.session.viewMode === 'timeline') app.workspace.render(true);
    } else {
      const exists = result.kind === 'character' ? p.characters?.some(item => item.id === result.id) : p.worldEntries?.some(item => item.id === result.id);
      if (!exists) return;
      if (!app.session.hasMapView() && !app.session.readingOpen) app.workspace.backToDiagram();
      app.session.focusEntity = {kind:result.kind,id:result.id};
      app.session.pathFocus = null;
      app.session.selection = null;
      if (app.session.detailsCollapsed) app.session.detailsCollapsed = false;
      app.workspace.render();
    }
  }

  function bindEvents() {
    document.addEventListener('keydown',event => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k' && !app.session.atHome && app.store.project()) {
        if ($('dialog').open || $('imageViewer').open || $('coverCropDialog').open || $('mediaGallery').open) return;
        event.preventDefault();
        if ($('quickSearch').open) close();
        else open();
      }
    });
    $('quickSearchButton').addEventListener('click',open);
    $('quickSearchInput').addEventListener('input',update);
    $('quickSearchInput').addEventListener('keydown',event => {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (!results.length) return;
        active = (active + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
        highlight();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        choose(results[active]);
      }
    });
    $('quickSearchResults').addEventListener('click',event => {
      const item = event.target.closest('[data-index]');
      if (item) choose(results[Number(item.dataset.index)]);
    });
    $('quickSearch').addEventListener('click',event => {
      if (event.target === $('quickSearch')) close();
    });
  }

  return {
    bindEvents,
    close,
    open
  };
})(Enredo);
