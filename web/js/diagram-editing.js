Enredo.diagramEditing = ((app) => {
  'use strict';

  const { $, esc, icon, uid } = app.dom;
  const { t, tx } = app.preferences;

  // One inline editor at a time: a new beat, a beat title or a connection label.
  let editor = null;
  let link = null;
  let menuState = null;

  const graph = () => $('graph');

  function canEdit() {
    return !app.session.atHome && app.session.hasMapView() && !!app.store.chapter() &&
      !app.workspace.mapImageOnly() && !app.session.connectMode;
  }

  function context() {
    return app.session.viewMode + '\u0000' + (app.store.chapter()?.id ?? '') + '\u0000' + app.session.hasMapView();
  }

  function toScene(clientX,clientY) {
    const rect = graph().getBoundingClientRect(), {view} = app.diagram;
    return {x:(clientX - rect.left - view.x)/view.zoom,y:(clientY - rect.top - view.y)/view.zoom};
  }

  function toScreen(point) {
    const {view} = app.diagram;
    return {x:point.x * view.zoom + view.x,y:point.y * view.zoom + view.y};
  }

  function overlaps(box) {
    return app.diagram.scene.nodes.some(n => box.x < n.x + n.width + 16 && n.x < box.x + box.width + 16 &&
      box.y < n.y + n.height + 16 && n.y < box.y + box.height + 16);
  }

  function openSpot(point) {
    const box = {x:point.x,y:point.y,width:app.diagram.W,height:app.diagram.H};
    for (let tries = 0; tries < 40 && overlaps(box); tries++) box.y += app.diagram.H + 28;
    return {x:box.x,y:box.y};
  }

  function expandedChapters() {
    return app.diagram.scene.sections.filter(section => section.type === 'chapter' && !section.collapsed);
  }

  function chapterArea(section) {
    const right = Math.max(section.x + section.width,...section.children.map(card => card.x + card.width));
    const bottom = Math.max(section.y + app.diagram.chapterContentOffset + app.diagram.H,...section.children.map(card => card.y + card.height));
    return {left:section.x - 40,top:section.y - 20,right:right + 90,bottom:bottom + 220};
  }

  // Pick the chapter whose area holds the point, or the closest visible chapter.
  function chapterAt(point,preferred) {
    if (!app.session.isStoryOverview()) return app.store.chapter()?.id ?? null;
    const sections = expandedChapters();
    if (!sections.length) return null;
    if (preferred && sections.some(section => section.id === preferred)) {
      const section = sections.find(item => item.id === preferred), area = chapterArea(section);
      if (point.x >= area.left && point.x <= area.right && point.y >= area.top && point.y <= area.bottom) return preferred;
    }
    const inside = sections.filter(section => {
      const area = chapterArea(section);
      return point.x >= area.left && point.x <= area.right && point.y >= area.top && point.y <= area.bottom;
    });
    if (inside.length) return inside.reduce((best,section) => section.x > best.x ? section : best).id;
    const distance = section => Math.hypot(point.x - section.x,point.y - section.y);
    return sections.reduce((best,section) => distance(section) < distance(best) ? section : best).id;
  }

  function savedPosition(chapterId,point) {
    if (!app.session.isStoryOverview()) {
      const scale = app.diagram.scene.positionScale;
      return {x:point.x / scale.x,y:point.y / scale.y};
    }
    const section = app.diagram.sectionFor('chapter',chapterId);
    if (!section) return null;
    const scale = section.children.find(card => card.positionScale)?.positionScale ?? {x:1,y:1};
    return {x:(point.x - section.x) / scale.x,y:(point.y - section.y - app.diagram.chapterContentOffset) / scale.y};
  }

  function close(commit) {
    if (!editor) return;
    const current = editor;
    editor = null;
    current.stopFollowing?.();
    current.element.remove();
    if (commit) current.commit(current.input.value.trim());
  }

  function cancel() {
    close(false);
  }

  // Closes an open context menu or inline editor. Returns true when something was closed.
  function dismiss() {
    if (!$('diagramContextMenu').hidden) {
      hideMenu();
      return true;
    }
    if (!editor) return false;
    cancel();
    return true;
  }

  // Keeps the inline editor inside the diagram and above the soft keyboard.
  function revealEditor(current) {
    if (editor !== current) return;
    const box = graph().getBoundingClientRect(), rect = current.element.getBoundingClientRect(), {view} = app.diagram;
    const shift = (start,end,low,high) => start < low ? low - start : end > high ? Math.max(high - end,low - start) : 0;
    const bottom = Math.min(box.bottom,window.visualViewport?.height ?? window.innerHeight);
    const dx = shift(rect.left,rect.right,box.left + 12,box.right - 12);
    const dy = shift(rect.top,rect.bottom,box.top + 12,Math.max(box.top + 12 + rect.height,bottom - 12));
    if (dx || dy) {
      view.x += dx;
      view.y += dy;
      app.diagram.updateView();
    }
    current.element.scrollIntoView({block:'nearest',inline:'nearest'});
    // The diagram clips its content; only the page may scroll here.
    graph().scrollTop = 0;
    graph().scrollLeft = 0;
  }

  function sync() {
    if (editor && editor.context !== context()) cancel();
    if (link && link.context !== context()) stopLink();
    if (menuState && !$('diagramContextMenu').hidden && menuState.context !== context()) hideMenu();
  }

  function focusGraph() {
    if (!editor && document.activeElement?.closest?.('dialog') == null) graph().focus({preventScroll:true});
  }

  function openEditor({element,input,commit,onTab,multiline = false}) {
    cancel();
    hideMenu();
    $('world').append(element);
    editor = {element,input,commit,context:context()};
    const current = editor;
    input.addEventListener('keydown',event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        if (editor === current) cancel();
        focusGraph();
      } else if (event.key === 'Enter' && !event.isComposing && (!multiline || event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        event.stopPropagation();
        if (editor === current) close(true);
        focusGraph();
      } else if (event.key === 'Tab' && onTab && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        if (editor !== current) return;
        const value = input.value.trim();
        close(true);
        if (value) onTab();
        else focusGraph();
      }
    });
    input.addEventListener('blur',() => {
      // Let a click elsewhere finish typing without losing the text.
      setTimeout(() => { if (editor === current) close(true); },0);
    });
    input.addEventListener('pointerdown',event => event.stopPropagation());
    const actions = element.querySelector('.note-editor-actions');
    if (actions) {
      // Keep the focus in the note so the blur does not save before Cancel runs.
      for (const type of ['pointerdown','mousedown']) actions.addEventListener(type,event => {
        event.preventDefault();
        event.stopPropagation();
      });
      actions.addEventListener('click',event => {
        const button = event.target.closest('[data-note-editor]');
        if (!button || editor !== current) return;
        close(button.dataset.noteEditor === 'save');
        focusGraph();
      });
    }
    input.focus({preventScroll:true});
    if (multiline) input.setSelectionRange(input.value.length,input.value.length);
    else input.select();
    if (app.platform.touchInput()) {
      // Typing needs readable text, so a small zoom grows to 100% around the editor.
      if (app.diagram.view.zoom < .9) {
        const box = graph().getBoundingClientRect(), rect = element.getBoundingClientRect();
        app.diagram.zoomAt(1 / app.diagram.view.zoom,rect.left + rect.width / 2 - box.left,rect.top + rect.height / 2 - box.top);
      }
      const follow = () => revealEditor(current);
      requestAnimationFrame(follow);
      // The soft keyboard resizes the visible area after the focus.
      window.visualViewport?.addEventListener('resize',follow);
      setTimeout(follow,400);
      current.stopFollowing = () => window.visualViewport?.removeEventListener('resize',follow);
    }
  }

  function compose({point,chapterId,kind,from = null}) {
    if (!chapterId) return;
    const spot = openSpot(point);
    const element = document.createElement('div');
    element.className = 'node ghost-node';
    Object.assign(element.style,{left:spot.x + 'px',top:spot.y + 'px',width:app.diagram.W + 'px',height:app.diagram.H + 'px'});
    element.innerHTML = '<span class="tag" data-kind="' + esc(kind) + '">' + icon(kind) + tx(kind) + '</span>' +
      '<input class="inline-editor" maxlength="120" aria-label="' + tx('newNodeTitle') + '" placeholder="' + tx('newBeatPlaceholder') + '">';
    const input = element.querySelector('input');
    let created = null;
    openEditor({element,input,commit:title => {
      if (!title) return;
      const p = app.store.project();
      const position = savedPosition(chapterId,spot);
      if (!position || !p.chapters.some(chapter => chapter.id === chapterId)) return;
      const origin = from ? app.store.nodeById(from) : null;
      app.store.edit(() => {
        created = app.storyBeats.appendNode({chapterId,title,kind,origin,
          at:{field:app.session.positionField(),...position}});
        if (origin) p.edges.push({id:uid(),from:origin.id,to:created.id,label:''});
        app.session.selection = created.id;
        app.mapGrouping.expandChapter(p,chapterId);
      });
      app.diagram.reveal(created.id);
    },onTab:() => { if (created) next(created.id); }});
  }

  function composeAt(clientX,clientY) {
    // Lanes place beats by reading order, so a click point has no meaning there.
    if (!canEdit() || app.diagram.lanesActive()) return;
    const point = toScene(clientX,clientY);
    const chapterId = chapterAt(point,app.store.selectedNode()?.chapter);
    if (!chapterId) {
      app.storyBeats.addNodeDialog();
      return;
    }
    compose({point:{x:point.x - app.diagram.W / 2,y:point.y - app.diagram.H / 2},chapterId,kind:'scene'});
  }

  function next(id) {
    const card = app.diagram.scene.byId.get(id), node = app.store.nodeById(id);
    if (!card || !node || !canEdit()) return;
    compose({point:{x:card.x + card.width + 64,y:card.y},chapterId:node.chapter,kind:'scene',from:id});
  }

  function sibling(id) {
    const card = app.diagram.scene.byId.get(id), node = app.store.nodeById(id);
    if (!card || !node || !canEdit()) return;
    const parent = app.store.project().edges.find(edge => edge.to === id);
    compose({point:{x:card.x,y:card.y + card.height + 28},chapterId:node.chapter,kind:node.kind,from:parent?.from ?? null});
  }

  function editTitle(id) {
    const card = app.diagram.scene.byId.get(id), node = app.store.nodeById(id);
    if (!card || !node || !canEdit()) return;
    if (app.session.selection !== id) {
      app.session.selection = id;
      app.workspace.render();
    }
    const element = document.createElement('div');
    element.className = 'node ghost-node title-editor';
    Object.assign(element.style,{left:card.x + 'px',top:card.y + 'px',width:card.width + 'px',height:card.height + 'px'});
    element.innerHTML = '<span class="tag" data-kind="' + esc(node.kind) + '">' + icon(node.kind) + tx(node.kind) + '</span>' +
      '<input class="inline-editor" maxlength="120" aria-label="' + tx('title') + '">';
    const input = element.querySelector('input');
    input.value = node.title;
    openEditor({element,input,commit:title => {
      if (!title || title === node.title || !app.store.nodeById(id)) return;
      app.store.edit(() => { node.title = title; });
    }});
  }

  function noteElement(text,color,box) {
    const element = document.createElement('div');
    element.className = 'canvas-sticky note-editor color-' + color;
    Object.assign(element.style,{left:box.x + 'px',top:box.y + 'px',width:app.diagram.noteWidth + 'px',minHeight:box.height + 'px'});
    element.innerHTML = '<textarea class="inline-editor" rows="4" maxlength="2000" aria-label="' + tx('noteText') + '" placeholder="' +
      tx('notePlaceholder') + '"></textarea>' + (app.platform.touchInput() ? '<div class="note-editor-actions">' +
      '<button type="button" class="btn small" data-note-editor="cancel">' + tx('cancel') + '</button>' +
      '<button type="button" class="btn small primary" data-note-editor="save">' + tx('save') + '</button></div>' : '');
    const input = element.querySelector('textarea');
    input.value = text;
    return {element,input};
  }

  // Positions for the other views follow the linked beat, or reuse the drawn position.
  function notePositions(note,chapterId,current,node) {
    const field = app.session.positionField();
    const above = position => ({x:Math.round(position.x),y:Math.round(position.y - 110)});
    const result = {};
    for (const key of [null,'wholeStoryPosition','storyMapPosition']) {
      const value = key === field ? current : node ? above(key ? node[key] : node) : current;
      if (key) result[key] = value;
      else Object.assign(result,value);
    }
    return result;
  }

  function composeNote({point,chapterId,nodeId = null}) {
    if (!chapterId || !canEdit()) return;
    const {element,input} = noteElement('','yellow',{x:point.x,y:point.y,height:90});
    openEditor({element,input,multiline:true,commit:text => {
      if (!text) return;
      const p = app.store.project(), saved = savedPosition(chapterId,point);
      if (!saved || !p.chapters.some(chapter => chapter.id === chapterId)) return;
      const node = nodeId ? app.store.nodeById(nodeId) : null;
      const current = {x:Math.round(saved.x),y:Math.round(saved.y)};
      app.store.edit(() => {
        p.canvasNotes ??= [];
        p.canvasNotes.push({id:uid(),chapter:chapterId,text,color:'yellow',nodeId:node?.id ?? null,...notePositions(null,chapterId,current,node)});
      });
    }});
  }

  function noteForNode(id) {
    const card = app.diagram.scene.byId.get(id), node = app.store.nodeById(id);
    if (!card || !node) return;
    composeNote({point:{x:card.x,y:card.y - 110},chapterId:node.chapter,nodeId:id});
  }

  function noteAt(clientX,clientY) {
    if (!canEdit() || app.diagram.lanesActive()) return;
    const point = toScene(clientX,clientY);
    const chapterId = chapterAt(point,app.store.selectedNode()?.chapter);
    if (chapterId) composeNote({point:{x:point.x - app.diagram.noteWidth / 2,y:point.y - 30},chapterId});
  }

  function noteRecord(id) {
    return (app.store.project().canvasNotes ?? []).find(note => note.id === id);
  }

  function editNote(id) {
    const item = app.diagram.scene.notesById.get(id), note = noteRecord(id);
    if (!item || !note || !canEdit()) return;
    const {element,input} = noteElement(note.text,note.color,item);
    openEditor({element,input,multiline:true,commit:text => {
      const p = app.store.project();
      if (!p.canvasNotes.includes(note) || text === note.text) return;
      app.store.edit(() => {
        if (text) note.text = text;
        else p.canvasNotes = p.canvasNotes.filter(item => item !== note);
      });
    }});
  }

  function edgeMidpoint(edgeId) {
    const path = $('wirePaths').querySelector('path.wire-hit[data-edge="' + CSS.escape(edgeId) + '"]');
    if (!path) return null;
    const point = path.getPointAtLength(path.getTotalLength() / 2);
    return {x:point.x,y:point.y};
  }

  function editEdgeLabel(edgeId) {
    const p = app.store.project(), edge = p.edges.find(item => item.id === edgeId);
    const middle = edge && edgeMidpoint(edgeId);
    if (!middle || !canEdit()) return;
    const element = document.createElement('div');
    element.className = 'edge-label-editor';
    Object.assign(element.style,{left:middle.x - 95 + 'px',top:middle.y - 17 + 'px'});
    element.innerHTML = '<input class="inline-editor" maxlength="120" aria-label="' + tx('connectionLabel') +
      '" placeholder="' + tx('connectionLabelPlaceholder') + '">';
    const input = element.querySelector('input');
    input.value = edge.label;
    openEditor({element,input,commit:label => {
      if (label === edge.label || !p.edges.includes(edge)) return;
      if (p.edges.some(item => item !== edge && item.from === edge.from && item.to === edge.to && item.label === label)) {
        app.preferences.flash('duplicateConnection');
        return;
      }
      app.store.edit(() => { edge.label = label; });
    }});
  }

  function connect(fromId,toId) {
    const p = app.store.project();
    if (fromId === toId || !app.store.nodeById(fromId) || !app.store.nodeById(toId)) return;
    if (p.edges.some(edge => edge.from === fromId && edge.to === toId && edge.label === '')) {
      app.preferences.flash('duplicateConnection');
      return;
    }
    const edge = {id:uid(),from:fromId,to:toId,label:''};
    app.store.edit(() => {
      p.edges.push(edge);
      app.session.selection = fromId;
    });
    editEdgeLabel(edge.id);
  }

  // Dragging from a card's output port draws a preview line until the pointer is released.
  function linkPath(end) {
    const card = app.diagram.scene.byId.get(link.from);
    if (!card) return '';
    const start = toScreen({x:card.x + card.width + 4,y:card.y + card.height / 2});
    const reach = Math.max(30,Math.min(130,Math.abs(end.x - start.x) * .5));
    return 'M ' + start.x + ' ' + start.y + ' C ' + (start.x + reach) + ' ' + start.y + ' ' + (end.x - reach) + ' ' + end.y + ' ' + end.x + ' ' + end.y;
  }

  function startLink(fromId,clientX,clientY) {
    if (!canEdit()) return false;
    cancel();
    hideMenu();
    link = {from:fromId,startX:clientX,startY:clientY,context:context(),target:null};
    graph().classList.add('linking');
    moveLink(clientX,clientY);
    return true;
  }

  function dropTarget(clientX,clientY) {
    const element = document.elementFromPoint(clientX,clientY);
    if (!element || !graph().contains(element)) return {outside:true};
    const card = element.closest('[data-node]');
    if (card) return {node:card.dataset.node};
    if (element.closest('.graph-controls,.minimap,.empty-canvas,[data-map-section],.wire-label')) return {blocked:true};
    return {empty:true};
  }

  function moveLink(clientX,clientY) {
    if (!link) return;
    const rect = graph().getBoundingClientRect();
    $('linkPreview').hidden = false;
    $('linkPreviewPath').setAttribute('d',linkPath({x:clientX - rect.left,y:clientY - rect.top}));
    const target = dropTarget(clientX,clientY).node ?? null;
    if (target !== link.target) {
      if (link.target) app.diagram.cardFor(link.target)?.classList.remove('link-target');
      link.target = target && target !== link.from ? target : null;
      if (link.target) app.diagram.cardFor(link.target)?.classList.add('link-target');
    }
  }

  function stopLink() {
    if (link?.target) app.diagram.cardFor(link.target)?.classList.remove('link-target');
    link = null;
    $('linkPreview').hidden = true;
    graph().classList.remove('linking');
  }

  function endLink(clientX,clientY,cancelled) {
    if (!link) return;
    const {from,startX,startY} = link;
    const stale = link.context !== context();
    stopLink();
    if (cancelled || stale || Math.hypot(clientX - startX,clientY - startY) < 10) return;
    const drop = dropTarget(clientX,clientY);
    if (drop.node) connect(from,drop.node);
    else if (drop.empty) {
      const point = toScene(clientX,clientY), node = app.store.nodeById(from);
      compose({point:{x:point.x,y:point.y - app.diagram.H / 2},chapterId:chapterAt(point,node?.chapter),kind:'outcome',from});
    }
  }

  const linking = () => !!link;

  function menuButton(action,iconName,label,shortcut = '',extra = '') {
    return '<button type="button" role="menuitem" data-context-action="' + action + '"' + extra + '>' + (iconName ? icon(iconName) : '') +
      '<span>' + esc(label) + '</span>' + (shortcut ? '<kbd>' + esc(shortcut) + '</kbd>' : '') + '</button>';
  }

  const menuLabel = key => '<div class="context-menu-label">' + tx(key) + '</div>';

  function statusButtons(current) {
    return app.beatData.statuses.map(status => menuButton('status','',t('status-' + status),'',' data-status="' + status + '"' +
      (status === current ? ' class="current" aria-current="true"' : '')).replace('<span>','<span class="node-status" data-status="' + status +
      '" aria-hidden="true"></span><span>')).join('');
  }

  function openMenu(state,clientX,clientY,markup) {
    cancel();
    const menu = $('diagramContextMenu');
    menuState = {...state,context:context()};
    menu.innerHTML = markup;
    menu.hidden = false;
    const rect = graph().getBoundingClientRect();
    const x = Math.min(clientX - rect.left,rect.width - menu.offsetWidth - 8);
    const y = Math.min(clientY - rect.top,rect.height - menu.offsetHeight - 8);
    menu.style.left = Math.max(8,x) + 'px';
    menu.style.top = Math.max(8,y) + 'px';
    menu.querySelector('button')?.focus({preventScroll:true});
  }

  function showMenu(id,clientX,clientY) {
    const node = app.store.nodeById(id);
    if (!node || !canEdit()) return;
    cancel();
    if (app.session.selection !== id) {
      app.session.selection = id;
      app.workspace.render();
    }
    openMenu({type:'node',id},clientX,clientY,menuButton('title','edit',t('editTitle'),'F2') +
      menuButton('next','plus',t('nextBeat'),'Tab') +
      menuButton('sibling','branch',t('alternativePath'),'Shift+Enter') +
      menuButton('path','link',t('addPath') + '…') +
      menuButton('route','route',t(app.session.pathFocus === id ? 'hideRoutes' : 'showRoutes')) +
      (app.diagram.lanesActive() ? '' : menuButton('note','panel',t('addNote'))) + '<hr>' + menuLabel('beatStatus') + statusButtons(node.status ?? 'idea') +
      '<hr>' + menuLabel('nodeType') +
      app.storyData.kinds.map(kind => menuButton('kind',kind,t(kind),'',' data-kind="' + kind + '"' +
        (kind === node.kind ? ' class="current" aria-current="true"' : ''))).join('') +
      '<hr>' + menuButton('duplicate','copy',t('duplicate')) + menuButton('delete','trash',t('delete'),'Delete'));
  }

  function showNoteMenu(id,clientX,clientY) {
    const note = noteRecord(id);
    if (!note || !canEdit()) return;
    const selected = app.store.selectedNode();
    openMenu({type:'note',id},clientX,clientY,menuButton('note-edit','edit',t('editNote')) + '<hr>' + menuLabel('noteColor') +
      app.beatData.noteColors.map(color => menuButton('note-color','',t('noteColor-' + color),'',' data-color="' + color + '"' +
        (color === note.color ? ' class="current" aria-current="true"' : '')).replace('<span>','<span class="note-swatch color-' + color +
        '" aria-hidden="true"></span><span>')).join('') + '<hr>' +
      (selected && selected.id !== note.nodeId && selected.chapter === note.chapter ? menuButton('note-link','link',t('linkNoteToBeat',{name:selected.title || t('untitled')})) : '') +
      (note.nodeId ? menuButton('note-unlink','close',t('unlinkNote')) : '') +
      menuButton('note-delete','trash',t('delete')));
  }

  function showCanvasMenu(clientX,clientY) {
    if (!canEdit() || app.diagram.lanesActive()) return;
    openMenu({type:'canvas',clientX,clientY},clientX,clientY,
      menuButton('canvas-beat','plus',t('newBeatHere')) + menuButton('canvas-note','panel',t('newNoteHere')));
  }

  function hideMenu() {
    const menu = $('diagramContextMenu');
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    menuState = null;
  }

  function runNoteAction(state,button) {
    const note = noteRecord(state.id), action = button.dataset.contextAction;
    if (!note) return;
    if (action === 'note-edit') editNote(note.id);
    else if (action === 'note-color' && button.dataset.color !== note.color) app.store.edit(() => { note.color = button.dataset.color; });
    else if (action === 'note-link') {
      const node = app.store.selectedNode();
      if (node) app.store.edit(() => { note.nodeId = node.id; });
    } else if (action === 'note-unlink') app.store.edit(() => { note.nodeId = null; });
    else if (action === 'note-delete') {
      const p = app.store.project();
      app.store.edit(() => { p.canvasNotes = p.canvasNotes.filter(item => item !== note); });
    }
  }

  function runMenuAction(button) {
    const state = menuState;
    hideMenu();
    if (!state) return;
    const action = button.dataset.contextAction;
    if (state.type === 'canvas') {
      if (action === 'canvas-beat') composeAt(state.clientX,state.clientY);
      if (action === 'canvas-note') noteAt(state.clientX,state.clientY);
      return;
    }
    if (state.type === 'note') {
      runNoteAction(state,button);
      return;
    }
    const id = state.id, node = app.store.nodeById(id);
    if (!node) return;
    if (action === 'title') editTitle(id);
    if (action === 'next') next(id);
    if (action === 'sibling') sibling(id);
    if (action === 'path') app.paths.editPath(node);
    if (action === 'note') noteForNode(id);
    if (action === 'route') app.storyLens.trace(id);
    if (action === 'status' && button.dataset.status !== node.status) app.store.edit(() => { node.status = button.dataset.status; });
    if (action === 'kind' && button.dataset.kind !== node.kind) app.store.edit(() => { node.kind = button.dataset.kind; });
    if (action === 'duplicate') app.storyBeats.duplicateSelected();
    if (action === 'delete') app.storyBeats.removeSelected();
    if (action === 'kind' || action === 'status') focusGraph();
  }

  function selectedCard() {
    const id = app.session.selection;
    return id && app.diagram.scene.byId.has(id) ? id : null;
  }

  // Keyboard flow for writing in the diagram. Returns true when the key was used.
  function handleKey(event) {
    if (!canEdit()) return false;
    const target = event.target;
    const inDiagram = target === document.body || !!target.closest?.('#graph');
    const id = selectedCard();
    if (!inDiagram || !id) return false;
    const onCard = target.closest?.('[data-node]');
    if (event.key === 'Tab' && !event.shiftKey) {
      event.preventDefault();
      next(id);
      return true;
    }
    if (event.key === 'Enter' && event.shiftKey) {
      event.preventDefault();
      sibling(id);
      return true;
    }
    if (event.key === 'F2' || (event.key === 'Enter' && (!onCard || onCard.dataset.node === id))) {
      event.preventDefault();
      editTitle(id);
      return true;
    }
    return false;
  }

  function bindEvents() {
    const menu = $('diagramContextMenu');
    menu.addEventListener('click',event => {
      const button = event.target.closest('[data-context-action]');
      if (button) runMenuAction(button);
    });
    menu.addEventListener('pointerdown',event => event.stopPropagation());
    menu.addEventListener('keydown',event => {
      const items = [...menu.querySelectorAll('button')];
      const index = items.indexOf(document.activeElement);
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        hideMenu();
        focusGraph();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        items.at((index + step) % items.length)?.focus();
      }
    });
    document.addEventListener('pointerdown',event => {
      if (!menu.hidden && !menu.contains(event.target)) hideMenu();
    },true);
    // The wheel over the menu scrolls only the menu and never reaches the diagram.
    menu.addEventListener('wheel',event => {
      event.stopPropagation();
      const down = event.deltaY > 0, up = event.deltaY < 0;
      const canScroll = (down && menu.scrollTop + menu.clientHeight < menu.scrollHeight - 1) || (up && menu.scrollTop > 0);
      if (!canScroll) event.preventDefault();
    },{passive:false});
    graph().addEventListener('wheel',event => {
      if (!menu.contains(event.target)) hideMenu();
    },{passive:true});
    graph().addEventListener('contextmenu',event => {
      if (event.target.closest('.inline-editor')) return;
      // On touch the long press in diagram-input opens the menu; the browser's own long-press menu is not used.
      if (app.platform.recentTouch()) {
        event.preventDefault();
        return;
      }
      if (contextMenuAt(event.target,event.clientX,event.clientY)) event.preventDefault();
    });
  }

  // Opens the card, note or background menu for a right-click or a long press. Returns true when a menu opened.
  function contextMenuAt(target,clientX,clientY) {
    if (app.session.connectMode || link || app.castPanel.placing()) return false;
    const card = target.closest('[data-node]'), note = target.closest('[data-note]');
    if (card) showMenu(card.dataset.node,clientX,clientY);
    else if (note) showNoteMenu(note.dataset.note,clientX,clientY);
    else if (target === graph() && canEdit()) showCanvasMenu(clientX,clientY);
    else return false;
    return !$('diagramContextMenu').hidden;
  }

  return {
    bindEvents,
    cancel,
    composeAt,
    contextMenuAt,
    dismiss,
    editEdgeLabel,
    editNote,
    editTitle,
    endLink,
    handleKey,
    hideMenu,
    linking,
    moveLink,
    next,
    sibling,
    startLink,
    sync
  };
})(Enredo);
