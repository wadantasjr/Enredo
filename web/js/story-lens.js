Enredo.storyLens = ((app) => {
  'use strict';

  const { $, esc, icon } = app.dom;
  const { t, tx } = app.preferences;

  // Highlight every route through a beat, or clear the highlight when it is already shown.
  function trace(id) {
    app.session.pathFocus = app.session.pathFocus === id ? null : id;
    app.workspace.render();
  }

  function clear() {
    if (!app.session.pathFocus && !app.session.focusEntity) return false;
    if (app.session.pathFocus) app.session.pathFocus = null;
    else app.session.focusEntity = null;
    app.workspace.render();
    return true;
  }

  function describe(lens) {
    if (lens.type === 'path') {
      return {iconName:'route',text:t('lensPath',{name:lens.name}),details:lens.endings.length ?
        app.workspace.countText(lens.endings.length,'countEnding') : t('noEndingReached')};
    }
    return {iconName:lens.type === 'character' ? 'people' : 'globe',text:t('lensEntity',{name:lens.name}),
      details:app.workspace.countText(lens.nodes.size,'countNode')};
  }

  function renderBar() {
    const bar = $('lensBar');
    const lens = app.session.hasMapView() && !app.workspace.mapImageOnly() ? app.storyIndex.activeLens() : null;
    bar.hidden = !lens;
    if (!lens) {
      bar.innerHTML = '';
      return;
    }
    const {iconName,text,details} = describe(lens);
    bar.innerHTML = icon(iconName) + '<span class="lens-bar-text"><strong class="clip">' + esc(text) + '</strong><small>' + esc(details) + '</small></span>' +
      '<button type="button" class="btn small" data-lens-action="read">' + icon('read') + ' ' + tx('readThis') + '</button>' +
      '<button type="button" class="icon-btn small" data-lens-action="clear" title="' + tx('clearLens') + '" aria-label="' + tx('clearLens') + '">' +
      icon('close') + '</button>';
  }

  function bindEvents() {
    $('lensBar').addEventListener('click',event => {
      const action = event.target.closest('[data-lens-action]')?.dataset.lensAction;
      if (action === 'clear') clear();
      if (action === 'read') app.storyReading.open();
    });
  }

  return {
    bindEvents,
    clear,
    describe,
    renderBar,
    trace
  };
})(Enredo);
