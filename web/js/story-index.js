Enredo.storyIndex = ((app) => {
  'use strict';

  // In-memory lookups for lenses, reading order, and quick search. Nothing here is saved.
  let cache = null, revision = 0;

  function invalidate() {
    revision++;
  }

  function orderedChapters(project) {
    const groups = (project.chapterGroups ?? []).flatMap(group => app.chapterGroups.groupChapters(project,group.id));
    return [...groups,...app.chapterGroups.groupChapters(project,null)];
  }

  // Beats inside one chapter follow their connections, then the Timeline from left to right.
  function chapterOrder(beats,edges) {
    const ids = new Set(beats.map(node => node.id));
    const indegree = new Map(beats.map(node => [node.id,0]));
    const next = new Map(beats.map(node => [node.id,[]]));
    for (const edge of edges) {
      if (!ids.has(edge.from) || !ids.has(edge.to) || edge.from === edge.to) continue;
      next.get(edge.from).push(edge.to);
      indegree.set(edge.to,indegree.get(edge.to) + 1);
    }
    const byId = new Map(beats.map(node => [node.id,node]));
    const compare = (a,b) => (a.x ?? 0) - (b.x ?? 0) || (a.y ?? 0) - (b.y ?? 0);
    const sorted = [...beats].sort(compare);
    const ready = sorted.filter(node => indegree.get(node.id) === 0);
    const placed = new Set(), order = [];
    while (order.length < beats.length) {
      if (!ready.length) ready.push(sorted.find(node => !placed.has(node.id)));
      ready.sort(compare);
      const node = ready.shift();
      if (placed.has(node.id)) continue;
      placed.add(node.id);
      order.push(node);
      for (const id of next.get(node.id)) {
        indegree.set(id,indegree.get(id) - 1);
        if (indegree.get(id) === 0 && !placed.has(id)) ready.push(byId.get(id));
      }
    }
    return order;
  }

  function build(project) {
    const byId = new Map(project.nodes.map(node => [node.id,node]));
    const outgoing = new Map(project.nodes.map(node => [node.id,[]]));
    const incoming = new Map(project.nodes.map(node => [node.id,[]]));
    for (const edge of project.edges) {
      if (!byId.has(edge.from) || !byId.has(edge.to)) continue;
      outgoing.get(edge.from).push(edge);
      incoming.get(edge.to).push(edge);
    }
    const byCharacter = new Map(), byEntry = new Map();
    const add = (map,key,id) => {
      if (!map.has(key)) map.set(key,new Set());
      map.get(key).add(id);
    };
    for (const node of project.nodes) {
      for (const person of node.participants ?? []) add(byCharacter,person.characterId,node.id);
      if (node.locationId) add(byEntry,node.locationId,node.id);
    }
    for (const entry of project.worldEntries ?? []) {
      for (const reference of entry.references ?? []) {
        if (reference.kind === 'node' && byId.has(reference.id)) add(byEntry,entry.id,reference.id);
      }
    }
    const chapters = orderedChapters(project);
    const order = [];
    for (const chapter of chapters) order.push(...chapterOrder(project.nodes.filter(node => node.chapter === chapter.id),project.edges));
    const position = new Map(order.map((node,index) => [node.id,index]));
    return {project,byId,outgoing,incoming,byCharacter,byEntry,chapters,order,position};
  }

  function get(project = app.store.project()) {
    if (!project) return null;
    if (!cache || cache.project !== project || cache.revision !== revision) cache = {...build(project),revision};
    return cache;
  }

  function beatsFor(kind,id,index = get()) {
    const map = kind === 'character' ? index.byCharacter : index.byEntry;
    return map.get(id) ?? new Set();
  }

  function walk(start,links,key) {
    const seen = new Set([start]), queue = [start];
    while (queue.length) {
      for (const edge of links.get(queue.shift()) ?? []) {
        const id = edge[key];
        if (!seen.has(id)) {
          seen.add(id);
          queue.push(id);
        }
      }
    }
    return seen;
  }

  // Every beat that can lead to this one, and every beat it can lead to.
  function route(id,index = get()) {
    if (!index?.byId.has(id)) return null;
    const before = walk(id,index.incoming,'from'), after = walk(id,index.outgoing,'to');
    const nodes = new Set([...before,...after]);
    const edges = new Set(index.project.edges.filter(edge => (before.has(edge.from) && before.has(edge.to)) ||
      (after.has(edge.from) && after.has(edge.to))).map(edge => edge.id));
    const endings = index.order.filter(node => after.has(node.id) && node.kind === 'ending');
    return {nodes,edges,endings};
  }

  function edgesWithin(nodes,index) {
    return new Set(index.project.edges.filter(edge => nodes.has(edge.from) && nodes.has(edge.to)).map(edge => edge.id));
  }

  // The lens currently applied to the diagram and the reading view, or null.
  function activeLens(index = get()) {
    if (!index) return null;
    const {pathFocus,focusEntity} = app.session;
    if (pathFocus) {
      const node = index.byId.get(pathFocus), traced = route(pathFocus,index);
      if (node && traced) return {type:'path',id:node.id,name:node.title.trim() || app.preferences.t('untitled'),...traced};
      app.session.pathFocus = null;
    }
    if (focusEntity) {
      const record = focusEntity.kind === 'character' ? index.project.characters?.find(item => item.id === focusEntity.id) :
        index.project.worldEntries?.find(item => item.id === focusEntity.id);
      if (record) {
        const nodes = beatsFor(focusEntity.kind,record.id,index);
        return {type:focusEntity.kind,id:record.id,name:record.name?.trim() || app.preferences.t('untitled'),nodes,edges:edgesWithin(nodes,index),endings:[]};
      }
    }
    return null;
  }

  const fold = text => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();

  function score(query,title,extra = '') {
    const name = fold(title);
    if (name.startsWith(query)) return 3;
    if (name.split(/\s+/).some(word => word.startsWith(query))) return 2.5;
    if (name.includes(query)) return 2;
    return fold(extra).includes(query) ? 1 : 0;
  }

  function search(text,limit = 12) {
    const index = get(), query = fold(text).trim();
    if (!index || !query) return [];
    const p = index.project, results = [];
    const chapterTitle = new Map(p.chapters.map(chapter => [chapter.id,chapter.title]));
    for (const node of index.order) {
      const value = score(query,node.title,node.notes);
      if (value) results.push({kind:'node',id:node.id,title:node.title,detail:chapterTitle.get(node.chapter) ?? '',icon:node.kind,score:value + .2});
    }
    for (const character of p.characters ?? []) {
      const value = score(query,character.name,(character.alias ?? '') + ' ' + (character.description ?? ''));
      if (value) results.push({kind:'character',id:character.id,title:character.name,detail:app.preferences.t('characters'),icon:'people',score:value + .1});
    }
    for (const entry of p.worldEntries ?? []) {
      const value = score(query,entry.name,(entry.tags ?? []).join(' ') + ' ' + (entry.description ?? ''));
      if (value) results.push({kind:'universe',id:entry.id,title:entry.name,detail:app.preferences.t('worldCategory-' + entry.category),icon:'globe',score:value + .1});
    }
    for (const chapter of index.chapters) {
      const value = score(query,chapter.title);
      if (value) results.push({kind:'chapter',id:chapter.id,title:chapter.title,detail:app.preferences.t('chapter'),icon:'timeline',score:value});
    }
    return results.sort((a,b) => b.score - a.score).slice(0,limit);
  }

  return {
    activeLens,
    beatsFor,
    get,
    invalidate,
    orderedChapters,
    route,
    search
  };
})(Enredo);
