Enredo.diagram = ((app) => {
  'use strict';

  const { number, $, esc, icon } = app.dom;
  const { t, tx } = app.preferences;

  const W = 170, H = 96, imageCardHeight = 168;
  const thumbnailWidth = 144, thumbnailHeight = 68;
  const chapterContentOffset = 65;
  const noteWidth = 170;
  // Free notes grow with their text up to six lines.
  const noteHeight = note => {
    const lines = note.text.split('\n').reduce((count,line) => count + Math.max(1,Math.ceil([...line].length / 24)),0);
    return 30 + 17 * Math.min(6,Math.max(1,lines));
  };

  const layoutNodeHeight = node => node.image ? imageCardHeight : H;
  const nodeThumbnailScale = node => node.image ? app.preferences.thumbnailScale : 0;
  const nodeWidth = node => W + thumbnailWidth * Math.max(0,nodeThumbnailScale(node) - 1);
  const nodeHeight = node => {
    const scale = nodeThumbnailScale(node);
    return scale ? imageCardHeight + thumbnailHeight * (scale - 1) : H;
  };

  const view = {x:0,y:0,zoom:1};
  const defaultPositionScale = {x:1,y:1};
  let graphViewport = null;
  let scene = {nodes:[],edges:[],sections:[],groupRules:[],byId:new Map(),positionScale:defaultPositionScale};
  let miniBounds = null;

  function bounds(nodes) {
    if (!nodes.length) return {left:0,top:0,right:W,bottom:H};
    const box = {left:Infinity,top:Infinity,right:-Infinity,bottom:-Infinity};
    for (const n of nodes) {
      box.left = Math.min(box.left,n.x);
      box.top = Math.min(box.top,n.y);
      box.right = Math.max(box.right,n.x + n.width);
      box.bottom = Math.max(box.bottom,n.y + n.height);
    }
    return box;
  }

  function chapterPositionScale(nodes) {
    if (app.preferences.thumbnailScale > 1) {
      const imageNode = nodes.find(n => n.image);
      // Expand spacing in the view while keeping saved card positions in 1x coordinates.
      if (imageNode) return {x:nodeWidth(imageNode)/W,y:nodeHeight(imageNode)/imageCardHeight};
    }
    return defaultPositionScale;
  }

  function positionCards(nodes,scale,field) {
    return nodes.map(record => {
      const position = field ? record[field] : record;
      return {...record,record,position,x:position.x * scale.x,y:position.y * scale.y,
        width:nodeWidth(record),height:nodeHeight(record),positionScale:scale};
    });
  }

  function noteCard(note,field,scale,originX,originY) {
    const position = field ? note[field] : note;
    return {id:note.id,record:note,position,positionScale:scale,x:originX + position.x * scale.x,y:originY + position.y * scale.y,
      width:noteWidth,height:noteHeight(note)};
  }

  function notesFor(project,chapterId) {
    return (project.canvasNotes ?? []).filter(note => note.chapter === chapterId);
  }

  function overviewLayout(project,mode) {
    const nodes = [], sections = [], groupRules = [], representatives = new Map(), notes = [];
    const field = app.session.positionField(mode);
    const backgroundSize = mode === 'story-map' && project.mapBackgroundId ? project.mapBackgroundSize : null;
    const byChapter = new Map(project.chapters.map(c => [c.id,[]]));
    const chapterIndex = new Map(project.chapters.map((c,i) => [c.id,i]));
    const collapsed = app.mapGrouping.collapsedSections(project,mode);
    for (const node of project.nodes) byChapter.get(node.chapter).push(node);
    const countText = app.workspace.countText;
    let offset = 0;

    function addSection(type,record,title,details,collapsed,suggested,parent) {
      const position = record[field] ?? suggested;
      const section = {type,id:record.id,record,title,details,collapsed,position,positionScale:defaultPositionScale,
        x:(parent?.x ?? 0) + position.x,y:(parent?.y ?? 0) + position.y,width:250,height:collapsed ? H : 42,children:[]};
      parent?.children.push(section);
      sections.push(section);
      return section;
    }

    function placeChapter(chapter,x,parent) {
      const beats = byChapter.get(chapter.id);
      const closed = collapsed.chapters.has(chapter.id);
      const section = addSection('chapter',chapter,number(chapterIndex.get(chapter.id)) + '  ' + chapter.title,
        countText(beats.length,'countNode'),closed,{x,y:parent ? 66 : -65},parent);
      if (closed) {
        for (const beat of beats) representatives.set(beat.id,section);
        return section.width + 82;
      }
      const scale = backgroundSize ? defaultPositionScale : chapterPositionScale(beats);
      const cards = positionCards(beats,scale,field);
      for (const note of notesFor(project,chapter.id)) notes.push(noteCard(note,field,scale,section.x,section.y + chapterContentOffset));
      if (backgroundSize) {
        // Keep locations centered on the artwork as thumbnail sizes change.
        for (const card of cards) {
          card.x += (W - card.width) / 2;
          card.y += (layoutNodeHeight(card) - card.height) / 2;
        }
      }
      const box = bounds(cards);
      for (const card of cards) {
        card.x += section.x;
        card.y += section.y + chapterContentOffset;
        nodes.push(card);
        section.children.push(card);
      }
      return Math.max(section.width,box.right) + 138;
    }

    // The Group view shows only the group of the current chapter (or its ungrouped chapters).
    const grouped = mode === 'group', scopeId = grouped ? app.store.chapter()?.groupId ?? null : null;
    for (const group of project.chapterGroups ?? []) {
      if (grouped && group.id !== scopeId) continue;
      const chapters = app.chapterGroups.groupChapters(project,group.id);
      const beats = chapters.reduce((count,chapter) => count + byChapter.get(chapter.id).length,0);
      const closed = collapsed.groups.has(group.id);
      const details = countText(chapters.length,'countChapter') + ' · ' + countText(beats,'countNode');
      const section = addSection('group',group,group.title,details,closed,{x:offset,y:-131});
      if (closed) {
        for (const chapter of chapters) {
          for (const beat of byChapter.get(chapter.id)) representatives.set(beat.id,section);
        }
        offset += section.width + 112;
      } else {
        let chapterOffset = 0;
        for (const chapter of chapters) chapterOffset += placeChapter(chapter,chapterOffset,section);
        if (chapters.length && !backgroundSize) {
          section.rule = {id:group.id,x:section.x,y:section.y + 51,width:chapterOffset - 72};
          groupRules.push(section.rule);
        }
        offset += Math.max(chapterOffset,section.width + 112) + 32;
      }
    }
    if (!grouped || scopeId === null) for (const chapter of app.chapterGroups.groupChapters(project,null)) offset += placeChapter(chapter,offset);
    return {nodes,sections,groupRules,representatives,backgroundSize,notes};
  }

  // Whole story as one row per character: beats follow the reading order from left to right.
  function lanesLayout(project) {
    const index = app.storyIndex.get(project);
    const people = (project.characters ?? []).filter(character => index.byCharacter.get(character.id)?.size);
    const rowOf = new Map(people.map((character,row) => [character.id,row]));
    const primary = node => (node.participants ?? []).map(person => rowOf.get(person.characterId)).find(row => row !== undefined);
    const loose = index.order.some(node => primary(node) === undefined);
    const cards = positionCards(index.order,defaultPositionScale,null);
    const cardWidth = Math.max(W,...cards.map(card => card.width)), cardHeight = Math.max(H,...cards.map(card => card.height));
    const laneHeight = cardHeight + 48, columnWidth = cardWidth + 56, chapterGap = 70;
    const rows = [...people.map(character => ({character})),...(loose ? [{character:null}] : [])];
    const chapters = [], dots = [];
    let x = 0, chapter = null;
    for (const card of cards) {
      if (card.chapter !== chapter) {
        if (chapter !== null) x += chapterGap;
        chapter = card.chapter;
        chapters.push({id:chapter,x,width:0});
      }
      const row = primary(card) ?? rows.length - 1;
      card.x = x;
      card.y = row * laneHeight + (laneHeight - card.height) / 2;
      chapters[chapters.length - 1].width = x + card.width - chapters[chapters.length - 1].x;
      for (const person of card.participants ?? []) {
        const other = rowOf.get(person.characterId);
        if (other === undefined || other === row || dots.some(dot => dot.node === card.id && dot.row === other)) continue;
        dots.push({node:card.id,row:other,character:people[other],x:x + card.width / 2,y:other * laneHeight + laneHeight / 2});
      }
      x += columnWidth;
    }
    const width = Math.max(x - 56,cardWidth);
    const lanes = {rows:rows.map((row,index) => ({...row,x:-200,y:index * laneHeight,width:width + 240,height:laneHeight})),
      chapters,dots,labelWidth:170};
    return {nodes:cards,sections:[],groupRules:[],notes:[],lanes};
  }

  function visibleEdges(edges,byId,representatives) {
    const outgoing = new Map();
    for (const edge of edges) {
      const visibleFrom = byId.get(edge.from), visibleTo = byId.get(edge.to);
      const from = visibleFrom ?? representatives.get(edge.from), to = visibleTo ?? representatives.get(edge.to);
      if (!from || !to || from === to) continue;
      if (!outgoing.has(from)) outgoing.set(from,new Map());
      const destinations = outgoing.get(from);
      if (!destinations.has(to)) destinations.set(to,[]);
      const parallel = destinations.get(to);
      const projected = !visibleFrom || !visibleTo;
      if (projected && parallel.length) parallel[0].count++;
      else parallel.push({from,to,edge:projected ? null : edge,label:edge.label,count:1});
    }
    const visible = [];
    for (const destinations of outgoing.values()) {
      for (const parallel of destinations.values()) {
        parallel.forEach((wire,index) => visible.push({...wire,index,bend:(index - (parallel.length - 1)/2) * 31}));
      }
    }
    return visible;
  }

  function timelineScene(project,nodes,chapterId = nodes[0]?.chapter) {
    const positionScale = chapterPositionScale(nodes);
    const notes = chapterId ? notesFor(project,chapterId).map(note => noteCard(note,null,positionScale,0,0)) : [];
    return sceneFromLayout(project.edges,{nodes:positionCards(nodes,positionScale),notes},positionScale);
  }

  const lanesActive = () => app.session.storyLanes && app.session.viewMode === 'whole-story';

  function buildScene(backgroundSize) {
    const p = app.store.project();
    if (app.workspace.mapImageOnly()) return sceneFromLayout([],{nodes:[],backgroundSize});
    if (lanesActive()) return sceneFromLayout(p.edges,lanesLayout(p));
    if (app.session.isStoryOverview()) return sceneFromLayout(p.edges,overviewLayout(p,app.session.viewMode));
    const chapterId = app.store.chapter().id;
    return timelineScene(p,p.nodes.filter(n => n.chapter === chapterId),chapterId);
  }

  function sceneFromLayout(edges,layout,positionScale = defaultPositionScale) {
    const {nodes,sections = [],groupRules = [],representatives = new Map(),backgroundSize,notes = [],lanes = null} = layout;
    const byId = new Map(nodes.map(n => [n.id,n]));
    return {nodes,sections,groupRules,byId,positionScale,backgroundSize,notes,lanes,notesById:new Map(notes.map(note => [note.id,note])),
      edges:visibleEdges(edges,byId,representatives)};
  }

  function renderSection(section,interactive) {
    const {type,id,title,details,x,y,width,height,collapsed} = section;
    const name = t(type === 'group' ? 'mapGroupLabel' : 'mapChapterLabel',{name:title});
    const label = collapsed ? name + ' · ' + details : name;
    const tag = interactive ? 'button' : 'div';
    const controls = interactive ? ' type="button" data-map-section="' + type + '" data-map-id="' + esc(id) +
      '" aria-expanded="' + !collapsed + '" aria-label="' + esc(label) + '"' : '';
    return '<' + tag + controls + ' class="map-section ' + (collapsed ? 'node map-summary' : 'map-heading') +
      '" title="' + esc(name) + '" style="left:' + x + 'px;top:' + y +
      'px;width:' + width + 'px;height:' + height + 'px">' +
      '<span class="map-section-label">' + icon(type === 'group' ? 'folder' : 'book') + '<span class="' +
      (collapsed ? 'node-title' : 'clip') + '">' + esc(title) + '</span>' +
      (interactive ? icon(collapsed ? 'right' : 'chevron') : '') + '</span>' +
      (collapsed ? '<span class="map-section-count">' + esc(details) + '</span><span class="port" aria-hidden="true"></span>' +
        '<span class="port out" aria-hidden="true"></span>' : '') + '</' + tag + '>';
  }

  function nodeMeta(project,n,detail) {
    if (detail === 'minimal') return '';
    const people = app.characterData.participantsOf(n).map(person => project.characters?.find(character => character.id === person.characterId))
      .filter((character,index,list) => character && list.indexOf(character) === index);
    const place = app.beatData.locationOf(project,n);
    const openTasks = detail === 'full' ? (project.tasks ?? []).filter(task => task.beatId === n.id && task.status !== 'done').length : 0;
    const avatars = people.slice(0,3).map(character => app.characters.avatar(character,project,'micro')).join('') +
      (people.length > 3 ? '<span class="node-more">+' + (people.length - 3) + '</span>' : '');
    const placeName = place ? (place.name.trim() || t('untitled')) : '';
    const placeChip = place ? '<span class="node-place' + (detail === 'full' ? '' : ' compact') + '" title="' + esc(placeName) + '">' + icon('globe') +
      (detail === 'full' ? '<span class="clip">' + esc(placeName) + '</span>' : '') + '</span>' : '';
    const taskChip = openTasks ? '<span class="node-tasks" title="' + esc(t('openTasks',{count:openTasks})) + '">' + icon('tasks') + openTasks + '</span>' : '';
    if (!placeChip && !taskChip && !avatars) return '';
    return '<span class="node-meta" aria-hidden="true">' + placeChip + taskChip + '<span class="node-people">' + avatars + '</span></span>';
  }

  function noteMarkup(note,interactive,lens) {
    const {record} = note;
    const controls = interactive ? ' data-note="' + esc(note.id) + '" tabindex="-1"' : '';
    const dim = lens && !(record.nodeId && lens.nodes.has(record.nodeId)) ? ' lens-dim' : '';
    return '<div' + controls + ' class="canvas-sticky color-' + record.color + (record.nodeId ? ' linked' : '') + dim + '" role="note" style="left:' + note.x +
      'px;top:' + note.y + 'px;width:' + note.width + 'px;height:' + note.height + 'px"><span class="canvas-sticky-text">' +
      esc(record.text || t('emptyNote')) + '</span></div>';
  }

  function lanesItems(project,lanes) {
    if (!lanes) return [];
    const chapters = new Map(project.chapters.map((chapter,index) => [chapter.id,number(index) + '  ' + chapter.title]));
    const top = Math.min(0,...lanes.rows.map(row => row.y)) - 34;
    return [
      ...lanes.rows.map(row => '<div class="story-lane" aria-hidden="true" style="left:' + row.x + 'px;top:' + row.y + 'px;width:' + row.width +
        'px;height:' + row.height + 'px"><span class="story-lane-label" style="width:' + lanes.labelWidth + 'px">' +
        (row.character ? app.characters.avatar(row.character,project,'small') + '<span class="clip">' + esc(row.character.name) + '</span>' :
          '<span class="clip">' + tx('noCharacterLane') + '</span>') + '</span></div>'),
      ...lanes.chapters.map(chapter => '<div class="story-lane-chapter clip" aria-hidden="true" style="left:' + chapter.x + 'px;top:' + top +
        'px;width:' + chapter.width + 'px">' + icon('book') + esc(chapters.get(chapter.id) ?? '') + '</div>'),
      ...lanes.dots.map(dot => '<span class="story-lane-dot" data-lane-node="' + esc(dot.node) + '" aria-hidden="true" style="left:' + dot.x + 'px;top:' + dot.y + 'px">' +
        app.characters.avatar(dot.character,project,'micro') + '</span>')
    ];
  }

  function lensClass(lens,id) {
    if (!lens) return '';
    if (!lens.nodes.has(id)) return ' lens-dim';
    return lens.type === 'path' && lens.id === id ? ' lens-hit lens-origin' : ' lens-hit';
  }

  function cardsItems(project,layout,{interactive = true,selection,source,lens = null} = {}) {
    const model = app.narrative.activeNarrativeModel(project);
    const tag = interactive ? 'button' : 'div';
    const detail = app.preferences.cardDetail;
    return [
      ...lanesItems(project,layout.lanes),
      ...layout.groupRules.map(rule => '<span class="map-group-rule" data-map-rule="' + esc(rule.id) + '" aria-hidden="true" style="left:' + rule.x + 'px;top:' + rule.y +
        'px;width:' + rule.width + 'px"></span>'),
      ...(layout.notes ?? []).map(note => noteMarkup(note,interactive,lens)),
      ...layout.sections.map(section => renderSection(section,interactive)),
      ...layout.nodes.map(n => {
        const title = esc(n.title || t('untitled'));
        const active = app.structure.activeNarrativeStage(n,model);
        const preserved = n.narrativeStage && !active;
        const stageName = active ? app.structure.narrativeText(active.name) :
          preserved ? t('preservedStage',{stage:app.structure.narrativeStageName(n.narrativeStage)}) : '';
        const badge = stageName ? '<span class="node-stage clip' + (preserved ? ' preserved' : '') + '">' + esc(stageName) + '</span>' : '';
        const scale = nodeThumbnailScale(n);
        const thumb = scale ? '<img class="node-thumb" src="' + esc(n.image) + '" style="height:' + (thumbnailHeight * scale) + 'px" alt="" draggable="false">' : '';
        const selected = n.id === selection;
        const controls = interactive ? ' data-node="' + esc(n.id) + '" aria-pressed="' + selected + '"' : '';
        const status = detail === 'minimal' ? '' : '<span class="node-status" data-status="' + esc(n.status ?? 'idea') + '" aria-hidden="true"></span>';
        const statusName = t('status-' + (n.status ?? 'idea'));
        const place = app.beatData.locationOf(project,n);
        return '<' + tag + controls + ' class="node' + (selected ? ' selected' : '') + (badge ? ' has-narrative-stage' : '') +
          (thumb ? ' has-image' : '') + (n.id === source ? ' connection-source' : '') + lensClass(lens,n.id) +
          '" style="left:' + n.x + 'px;top:' + n.y + 'px;width:' + n.width + 'px;height:' + n.height + 'px" title="' + title +
          (badge ? ' · ' + esc(stageName) : '') + ' · ' + esc(statusName) + (place ? ' · ' + esc(place.name) : '') + '">' + thumb + status + '<span class="tag" data-kind="' +
          n.kind + '">' + icon(n.kind) + tx(n.kind) + '</span><span class="node-title">' + title +
          '</span>' + badge + nodeMeta(project,n,detail) + '<span class="port" aria-hidden="true"></span><span class="port out" aria-hidden="true"></span></' + tag + '>';
      })
    ];
  }

  function cardsMarkup(project,layout,options) {
    return cardsItems(project,layout,options).join('');
  }

  let renderedCards = [];

  // Replace only the cards whose markup changed, so focus and scrolling survive small edits.
  function renderCards() {
    const {selection,source} = app.session;
    const items = cardsItems(app.store.project(),scene,{selection,source,lens:app.storyIndex.activeLens()});
    const container = $('cards');
    if (items.length === renderedCards.length && container.children.length === items.length) {
      const template = document.createElement('template');
      items.forEach((markup,index) => {
        if (markup === renderedCards[index]) return;
        template.innerHTML = markup;
        container.children[index].replaceWith(template.content.firstElementChild);
      });
    } else container.innerHTML = items.join('');
    renderedCards = items;
  }

  function invalidateCards() {
    renderedCards = [];
  }

  function sameRow(a,b) {
    return a.y < b.y + b.height + 10 && b.y < a.y + a.height + 10;
  }

  function wiresMarkup(layout,{interactive = true,selection,showLabels = true,marker = 'tip',lens = null} = {}) {
    const labels = [];
    const selected = layout.byId.get(selection);
    const fontScale = app.preferences.fontSize/100;
    const lines = layout.edges.map(({from,to,edge,label:originalLabel,count,index,bend}) => {
      const x1 = from.x + from.width + 4, x2 = to.x - 5, y1 = from.y + from.height / 2, y2 = to.y + to.height / 2;
      const adjacent = x2 - x1 > 16;
      const reach = Math.max(20,Math.min(130,(x2 - x1) * .55));
      const bypassCards = !adjacent && sameRow(from,to);
      const bypass = Math.min(from.y,to.y) - 35 - index*24;
      const startBend = bypassCards ? bypass : y1 + bend;
      const endBend = bypassCards ? bypass : y2 + bend;
      const d = adjacent ? 'M ' + x1 + ' ' + y1 + ' C ' + (x1+reach) + ' ' + (y1+bend) + ' ' + (x2-reach) + ' ' + (y2+bend) + ' ' + x2 + ' ' + y2 :
        'M ' + x1 + ' ' + y1 + ' C ' + (x1 + 30) + ' ' + y1 + ' ' + (x1 + 30) + ' ' + startBend + ' ' + (x1 + 14) + ' ' + startBend +
        ' L ' + (x2 - 14) + ' ' + endBend + ' C ' + (x2 - 30) + ' ' + endBend + ' ' + (x2-30) + ' ' + y2 + ' ' + x2 + ' ' + y2;
      const active = from === selected || to === selected;
      const dim = lens ? (edge && lens.edges.has(edge.id) ? ' lens-hit' : ' lens-dim') : '';
      const id = interactive && edge ? ' data-edge="' + esc(edge.id) + '"' : '';
      const tip = active ? marker + '-active' : marker;
      const fullLabel = count > 1 ? app.workspace.countText(count,'countConnection') : originalLabel;
      if (fullLabel && (showLabels || active)) {
        const chars = [...fullLabel];
        const label = chars.length > 24 ? chars.slice(0,23).join('') + '…' : fullLabel;
        const width = Math.max(34,[...label].length * 7.3 + 13);
        const x = (x1 + x2) / 2;
        const routeY = bypassCards ? bypass : (y1 + y2)/2 + bend*(adjacent ? .75 : 1);
        const y = routeY - 10*fontScale - 7;
        labels.push('<g class="wire-label' + (edge ? '' : ' wire-summary-label') + dim + '"' + id + ' transform="translate(' + x + ' ' + y + ') scale(' + fontScale + ')"><title>' + esc(fullLabel) +
          '</title><rect x="' + (-width/2) + '" y="-10" width="' + width + '" height="20" rx="6"/><text text-anchor="middle" y="4">' +
          esc(label) + '</text></g>');
      }
      return '<path class="wire' + (active ? ' active' : '') + (edge ? '' : ' wire-summary') + dim + '" d="' + d + '" marker-end="url(#' + tip + ')"/>' +
        (id ? '<path class="wire-hit"' + id + ' d="' + d + '"><title>' + tx('editConnection') + '</title></path>' : '');
    });
    const noteLinks = (layout.notes ?? []).map(note => {
      const target = note.record.nodeId && layout.byId.get(note.record.nodeId);
      if (!target) return '';
      return '<path class="note-link' + (lens && !lens.nodes.has(target.id) ? ' lens-dim' : '') + '" d="M ' + (note.x + note.width / 2) + ' ' + (note.y + note.height / 2) + ' L ' +
        (target.x + target.width / 2) + ' ' + (target.y + target.height / 2) + '"/>';
    }).join('');
    return noteLinks + lines.join('') + labels.join('');
  }

  function renderWires() {
    // Give the paths a real SVG viewport so repaints do not depend on overflow from a 1px layer.
    const box = mapBounds(), padding = 140;
    const left = box.left - padding, top = box.top - padding;
    const width = box.right - box.left + 2 * padding, height = box.bottom - box.top + 2 * padding;
    const layer = $('wires');
    const wireStyle = app.preferences.diagramWires(app.session.viewMode);
    layer.style.setProperty('--diagram-wire-color',wireStyle.color ?? '');
    layer.style.setProperty('--diagram-wire-width',wireStyle.width === null ? '' : wireStyle.width + 'px');
    layer.style.left = left + 'px';
    layer.style.top = top + 'px';
    layer.setAttribute('width',width);
    layer.setAttribute('height',height);
    layer.setAttribute('viewBox',[left,top,width,height].join(' '));
    $('wirePaths').innerHTML = wiresMarkup(scene,{selection:app.session.selection,showLabels:view.zoom >= .43,lens:app.storyIndex.activeLens()});
  }

  function mapBounds(layout = scene) {
    if (layout.backgroundSize && !layout.nodes.length && !layout.sections.length) {
      return {left:0,top:0,right:layout.backgroundSize.width,bottom:layout.backgroundSize.height};
    }
    const b = bounds([...layout.nodes,...layout.sections,...(layout.notes ?? []),...(layout.lanes?.rows ?? [])]);
    if (layout.lanes) b.top -= 40;
    if (layout.backgroundSize) {
      b.left = Math.min(b.left,0);
      b.top = Math.min(b.top,0);
      b.right = Math.max(b.right,layout.backgroundSize.width);
      b.bottom = Math.max(b.bottom,layout.backgroundSize.height);
    }
    for (const {from,to,index} of layout.edges) {
      if (to.x - from.x <= from.width + 25 && sameRow(from,to)) {
        b.top = Math.min(b.top,Math.min(from.y,to.y) - 35 - index*24);
      }
    }
    return b;
  }

  function printableOverview(project,mode,label) {
    const layout = sceneFromLayout(project.edges,overviewLayout(project,mode));
    const showBackground = mode === 'story-map' && !!project.mapBackgroundId;
    return printableDiagram(project,layout,mode,label,'pdf-' + mode + '-arrow',showBackground);
  }

  function printableTimeline(project,beats,anchor) {
    const layout = timelineScene(project,beats);
    return printableDiagram(project,layout,'timeline','timeline',anchor + '-timeline-arrow',false);
  }

  function printableDiagram(project,layout,mode,label,markerId,showBackground) {
    const {left,top,right,bottom} = mapBounds(layout), padding = 42;
    const x = left - padding, y = top - padding;
    const width = right - left + 2 * padding, height = bottom - top + 2 * padding;
    const background = layout.backgroundSize ? {x:0,y:0,...layout.backgroundSize} : {x,y,width,height};
    const marker = $('tip').cloneNode(true);
    marker.id = markerId;
    const wireStyle = app.preferences.diagramWires(mode);
    const style = (wireStyle.color ? '--pdf-wire-color:' + wireStyle.color + ';' : '') +
      (wireStyle.width === null ? '' : '--pdf-wire-width:' + wireStyle.width + 'px');
    return '<svg class="pdf-story-map" width="' + width + '" height="' + height + '" viewBox="' + [x,y,width,height].join(' ') +
      '" role="img" aria-label="' + tx(label) + '" style="' + style + '">' +
      '<defs>' + marker.outerHTML + '</defs>' +
      (showBackground ? '<image class="pdf-map-background" x="' + background.x + '" y="' + background.y +
        '" width="' + background.width + '" height="' + background.height + '" preserveAspectRatio="' +
        (layout.backgroundSize ? 'none' : 'xMidYMid slice') + '"/>' : '') +
      wiresMarkup(layout,{interactive:false,marker:marker.id}) +
      '<foreignObject x="' + x + '" y="' + y + '" width="' + width + '" height="' + height + '">' +
      '<div class="pdf-map-cards" style="left:' + -x + 'px;top:' + -y + 'px">' +
      cardsMarkup(project,layout,{interactive:false}) + '</div></foreignObject></svg>';
  }

  function renderMinimap() {
    const map = $('minimap');
    const cards = [...scene.nodes,...scene.sections.filter(section => section.collapsed)];
    map.hidden = cards.length < 2;
    if (map.hidden) return;
    const b = mapBounds();
    const scale = Math.min(110 / (b.right-b.left),60 / (b.bottom-b.top));
    const dx = (128 - (b.right-b.left)*scale)/2 - b.left * scale;
    const dy = (76 - (b.bottom-b.top)*scale)/2 - b.top * scale;
    miniBounds = {scale,dx,dy};
    const x = (-view.x/view.zoom)*scale+dx, y = (-view.y/view.zoom)*scale+dy;
    const w = $('graph').clientWidth*scale/view.zoom, h = $('graph').clientHeight*scale/view.zoom;
    const rect = (x,y,w,h,color,stroke = '') => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
      '" rx="2" fill="' + color + '"' + (stroke ? ' stroke="' + stroke + '"' : '') + '/>';
    map.innerHTML = rect(x,y,w,h,'var(--minimap-viewport)','var(--minimap-viewport-line)') + cards.map(n => rect(n.x*scale+dx,n.y*scale+dy,n.width*scale,n.height*scale,
      n === scene.byId.get(app.session.selection) ? 'var(--minimap-selected)' : 'var(--minimap-node)')).join('');
  }

  function updateView() {
    $('world').style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.zoom + ')';
    // Touch targets inside the scaled world use it to keep a steady size on screen.
    $('world').style.setProperty('--view-zoom',view.zoom);
    stickLaneLabels();
    $('graph').style.backgroundPosition = (view.x % 20) + 'px ' + (view.y % 20) + 'px';
    $('zoomLevel').textContent = Math.round(view.zoom*100) + '%';
    $('zoomIn').disabled = view.zoom >= 2.8;
    $('zoomOut').disabled = view.zoom <= .10;
    renderMinimap();
  }

  // Lane names stay at the left edge while the lanes are panned sideways.
  function stickLaneLabels() {
    const row = scene.lanes?.rows[0], world = $('world');
    const shift = row ? Math.max(0,(8 - view.x) / view.zoom - (row.x + 12)) : 0;
    world.style.setProperty('--lane-shift',shift + 'px');
    world.classList.toggle('lanes-stuck',shift > 0);
  }

  function keepPosition(previous,next) {
    if (!next || (previous.x === next.x && previous.y === next.y)) return;
    view.x += (previous.x - next.x) * view.zoom;
    view.y += (previous.y - next.y) * view.zoom;
    updateView();
    renderWires();
  }

  function fitMap() {
    const graph = $('graph'), b = mapBounds();
    const width = b.right - b.left, height = b.bottom - b.top;
    graphViewport = {width:graph.clientWidth,height:graph.clientHeight};
    view.zoom = Math.max(.10,Math.min(1,(graph.clientWidth - 42)/width,(graph.clientHeight - 110)/height));
    view.x = (graph.clientWidth-width*view.zoom)/2 - b.left*view.zoom;
    const laneZoom = Math.max(.1,Math.min(1,(graph.clientHeight - 110)/height));
    if (scene.lanes && view.zoom < laneZoom && view.zoom < .6) {
      // Long lanes read from the start of the story instead of shrinking to fit the full width.
      view.zoom = Math.min(laneZoom,.85);
      view.x = 24 - b.left*view.zoom;
    }
    view.y = (graph.clientHeight-height*view.zoom)/2 - b.top*view.zoom - 8;
    updateView();
    renderWires();
  }

  function resizeGraph() {
    const {clientWidth:width,clientHeight:height} = $('graph');
    if (app.session.atHome || !app.session.hasMapView() || !app.store.chapter() || !width || !height || !graphViewport) return;
    if (width === graphViewport.width && height === graphViewport.height) return;
    view.x += (width - graphViewport.width)/2;
    view.y += (height - graphViewport.height)/2;
    graphViewport = {width,height};
    updateView();
  }

  function zoomAt(factor,x = $('graph').clientWidth/2,y = $('graph').clientHeight/2,previousX = x,previousY = y) {
    const previous = view.zoom;
    view.zoom = Math.max(.10,Math.min(previous*factor,2.8));
    view.x = x - (previousX-view.x)*view.zoom/previous;
    view.y = y - (previousY-view.y)*view.zoom/previous;
    updateView();
    if ((previous < .43) !== (view.zoom < .43)) renderWires();
  }

  function renderMode() {
    $('graph').classList.toggle('connecting',app.session.connectMode);
    $('connect').classList.toggle('on',app.session.connectMode);
    $('connect').setAttribute('aria-pressed',app.session.connectMode);
    $('connectNote').hidden = !app.session.connectMode;
    const prompts = app.platform.android ? ['touchChooseSource','touchChooseDestination'] : ['chooseSource','chooseDestination'];
    $('connectNote').textContent = t(prompts[app.session.source ? 1 : 0]);
  }

  function stopConnect() {
    app.session.connectMode = false;
    app.session.source = null;
    renderMode();
  }

  function reveal(id,center = false) {
    const n = scene.byId.get(id), graph = $('graph');
    if (!n) return;
    resizeGraph();
    const left = n.x * view.zoom + view.x, top = n.y * view.zoom + view.y;
    const {width,height} = n;
    if (!center && left >= 13 && top >= 13 && left + width*view.zoom <= graph.clientWidth-13 &&
        top + height*view.zoom <= graph.clientHeight-55) return;
    view.x = graph.clientWidth/2 - (n.x + width/2)*view.zoom;
    view.y = graph.clientHeight/2 - (n.y + height/2)*view.zoom;
    updateView();
  }

  function cardFor(id) {
    return $('cards').querySelector('[data-node="' + CSS.escape(id) + '"]');
  }

  function sectionFor(type,id) {
    return scene.sections.find(section => section.type === type && section.id === id);
  }

  function sectionButton(type,id) {
    return $('cards').querySelector('[data-map-section="' + type + '"][data-map-id="' + CSS.escape(id) + '"]');
  }

  function dragParts(item,button) {
    const parts = [];
    const sections = new Set(scene.sections);
    function add(part,element) {
      if (element) parts.push({part,element,x:part.x,y:part.y});
    }
    function visit(part,element) {
      add(part,element);
      if (!sections.has(part)) return;
      if (part.rule) add(part.rule,$('cards').querySelector('[data-map-rule="' + CSS.escape(part.rule.id) + '"]'));
      for (const child of part.children) {
        visit(child,sections.has(child) ? sectionButton(child.type,child.id) : cardFor(child.id));
      }
    }
    visit(item,button);
    return parts;
  }

  function rebuildScene(backgroundSize) {
    scene = buildScene(backgroundSize);
  }

  function refreshThumbnailSize() {
    if (app.session.atHome || !app.store.chapter()) return;
    if (!app.session.hasMapView()) {
      app.session.mapNeedsFit = true;
      return;
    }
    if (app.workspace.mapImageOnly()) return;
    const graph = $('graph');
    const x = (graph.clientWidth/2 - view.x)/view.zoom;
    const y = (graph.clientHeight/2 - view.y)/view.zoom;
    const distance = n => Math.hypot(n.x - x,n.y - y);
    const anchor = scene.nodes.reduce((closest,n) =>
      !closest || distance(n) < distance(closest) ? n : closest,null);
    rebuildScene();
    const next = scene.byId.get(anchor?.id);
    if (next) {
      view.x += (anchor.x - next.x) * view.zoom;
      view.y += (anchor.y - next.y) * view.zoom;
    }
    renderCards();
    renderWires();
    updateView();
  }

  function bindEvents() {
    $('minimap').addEventListener('click',event => {
      if (!miniBounds) return;
      const map = $('minimap').getBoundingClientRect(), graph = $('graph');
      const x = (event.clientX-map.left)*128/map.width, y = (event.clientY-map.top)*76/map.height;
      view.x = graph.clientWidth/2 - (x-miniBounds.dx)/miniBounds.scale*view.zoom;
      view.y = graph.clientHeight/2 - (y-miniBounds.dy)/miniBounds.scale*view.zoom;
      updateView();
    });
    new ResizeObserver(resizeGraph).observe($('graph'));
  }

  return {
    H,
    W,
    chapterContentOffset,
    bindEvents,
    cardFor,
    dragParts,
    fitMap,
    invalidateCards,
    keepPosition,
    lanesActive,
    layoutNodeHeight,
    noteHeight,
    noteWidth,
    printableOverview,
    printableTimeline,
    rebuildScene,
    refreshThumbnailSize,
    renderCards,
    renderMinimap,
    renderMode,
    renderWires,
    reveal,
    sectionButton,
    sectionFor,
    get scene() { return scene; },
    stopConnect,
    updateView,
    view,
    zoomAt
  };
})(Enredo);
