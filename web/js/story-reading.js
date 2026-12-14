Enredo.storyReading = ((app) => {
  'use strict';

  const { $, esc, icon, number } = app.dom;
  const { t, tx } = app.preferences;

  function open() {
    if (app.session.atHome || !app.store.chapter()) return;
    if (app.session.diagramFullscreen) app.workspace.setDiagramFullscreen(false);
    if (app.session.isStructureView()) app.session.viewMode = app.session.lastMapMode || 'timeline';
    app.session.charactersOpen = false;
    app.session.universeOpen = false;
    app.session.managementOpen = false;
    app.session.presentation = null;
    app.characters.clearOrigin();
    app.diagram.stopConnect();
    app.session.readingOpen = true;
    app.workspace.closeMenus();
    app.workspace.render();
    $('readingView').scrollTop = 0;
    $('readingTitle')?.focus({preventScroll:true});
  }

  function paragraphs(text) {
    const blocks = String(text ?? '').trim().split(/\n\s*\n/).filter(block => block.trim());
    if (!blocks.length) return '<p class="hint">' + tx('readingNoNotes') + '</p>';
    return blocks.map(block => '<p>' + esc(block.trim()).replace(/\n/g,'<br>') + '</p>').join('');
  }

  function beatMarkup(p,node,index,model,shown) {
    const stage = app.structure.activeNarrativeStage(node,model);
    const place = app.beatData.locationOf(p,node);
    const people = app.characterData.participantsOf(node).map(person => p.characters?.find(character => character.id === person.characterId))
      .filter((character,position,list) => character && list.indexOf(character) === position);
    const meta = [
      '<span class="tag" data-kind="' + node.kind + '">' + icon(node.kind) + tx(node.kind) + '</span>',
      '<span class="reading-status"><span class="node-status" data-status="' + esc(node.status ?? 'idea') + '" aria-hidden="true"></span>' +
        tx('status-' + (node.status ?? 'idea')) + '</span>',
      stage ? '<span>' + esc(app.structure.narrativeText(stage.name)) + '</span>' : '',
      place ? '<span>' + icon('globe') + esc(place.name.trim() || t('untitled')) + '</span>' : '',
      people.length ? '<span class="reading-people">' + people.map(character => app.characters.avatar(character,p,'micro')).join('') +
        esc(people.map(character => character.name).join(', ')) + '</span>' : ''
    ].filter(Boolean).join('');
    const exits = index.outgoing.get(node.id).map(edge => {
      const target = index.byId.get(edge.to);
      const label = edge.label?.trim() || target.title.trim() || t('untitled');
      return '<button type="button" class="reading-exit' + (shown.has(target.id) ? '' : ' outside') + '" data-reading-jump="' + esc(target.id) + '">' +
        icon('right') + '<span class="clip">' + esc(label) + '</span>' + (edge.label?.trim() ? '<small class="clip">' + esc(target.title || t('untitled')) + '</small>' : '') +
        '</button>';
    }).join('');
    return '<article class="reading-beat" id="reading-' + esc(node.id) + '" data-reading-beat="' + esc(node.id) + '"><div class="reading-meta">' + meta + '</div>' +
      '<h4><button type="button" data-reading-open="' + esc(node.id) + '" title="' + tx('showInDiagram') + '">' + esc(node.title || t('untitled')) + '</button></h4>' +
      '<div class="reading-text">' + paragraphs(node.notes) + '</div>' +
      (exits ? '<div class="reading-exits"><span class="reading-exits-label">' + tx(node.kind === 'decision' ? 'readingChoices' : 'readingNext') + '</span>' + exits + '</div>' :
        node.kind === 'ending' ? '<p class="reading-end">' + icon('ending') + tx('readingEnd') + '</p>' : '') + '</article>';
  }

  function render() {
    const p = app.store.project(), index = app.storyIndex.get(p), lens = app.storyIndex.activeLens(index);
    const beats = lens ? index.order.filter(node => lens.nodes.has(node.id)) : index.order;
    const shown = new Set(beats.map(node => node.id));
    const model = app.narrative.activeNarrativeModel(p);
    const chapterNumber = new Map(p.chapters.map((chapter,position) => [chapter.id,number(position)]));
    const description = lens ? app.storyLens.describe(lens) : null;
    let markup = '<header class="reading-head"><div><h2 id="readingTitle" tabindex="-1">' + (description ? esc(description.text) : tx('readingIntro')) +
      '</h2><p>' + esc(app.workspace.countText(beats.length,'countNode')) + '</p></div>' +
      (lens ? '<button type="button" class="btn" data-reading-action="all">' + icon('close') + ' ' + tx('readingShowAll') + '</button>' : '') + '</header>';
    if (!beats.length) markup += '<p class="hint reading-empty">' + tx(lens ? 'readingNoMatches' : 'readingEmpty') + '</p>';
    for (const chapter of index.chapters) {
      const inChapter = beats.filter(node => node.chapter === chapter.id);
      if (!inChapter.length) continue;
      markup += '<section class="reading-chapter"><h3><span>' + chapterNumber.get(chapter.id) + '</span>' + esc(chapter.title || t('untitled')) + '</h3>' +
        inChapter.map(node => beatMarkup(p,node,index,model,shown)).join('') + '</section>';
    }
    $('readingView').innerHTML = '<div class="reading-page">' + markup + '</div>';
  }

  function jump(id) {
    const article = $('reading-' + id);
    if (!article) {
      app.workspace.showBeat(id);
      return;
    }
    article.scrollIntoView({block:'start',behavior:'smooth'});
    article.classList.remove('flash');
    void article.offsetWidth;
    article.classList.add('flash');
    article.querySelector('[data-reading-open]').focus({preventScroll:true});
  }

  function bindEvents() {
    $('readingTab').addEventListener('click',open);
    $('readingView').addEventListener('click',event => {
      const target = event.target.closest('[data-reading-open],[data-reading-jump],[data-reading-action]');
      if (!target) return;
      if (target.dataset.readingOpen) app.workspace.showBeat(target.dataset.readingOpen);
      else if (target.dataset.readingJump) jump(target.dataset.readingJump);
      else if (target.dataset.readingAction === 'all') {
        app.session.pathFocus = null;
        app.session.focusEntity = null;
        app.workspace.render();
      }
    });
  }

  return {
    bindEvents,
    open,
    render
  };
})(Enredo);
