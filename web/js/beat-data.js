Enredo.beatData = ((app) => {
  'use strict';

  const statuses = Object.freeze(['idea','draft','done']);
  const noteColors = Object.freeze(['yellow','blue','pink']);
  // Universe references with this relation mark the main location of a story beat.
  const locationRelation = 'location';

  const validPosition = position => Number.isFinite(position?.x) && Number.isFinite(position?.y);
  const position = (value,fallback) => validPosition(value) ? {x:value.x,y:value.y} : {...fallback};

  const relationLabel = relation => relation === locationRelation ? app.preferences.t('mainLocation') : relation;

  function locationEntries(project) {
    return (project.worldEntries ?? []).filter(entry => entry.category === 'location');
  }

  function locationOf(project,node) {
    return node.locationId ? locationEntries(project).find(entry => entry.id === node.locationId) ?? null : null;
  }

  function normalizeNote(note,chapterIds) {
    if (!note || typeof note !== 'object' || typeof note.id !== 'string' || !note.id.trim() ||
        !chapterIds.has(note.chapter) || typeof note.text !== 'string') return null;
    const base = position(note,{x:0,y:0});
    return {
      id:note.id,chapter:note.chapter,text:note.text,
      color:noteColors.includes(note.color) ? note.color : noteColors[0],
      nodeId:typeof note.nodeId === 'string' && note.nodeId ? note.nodeId : null,
      x:base.x,y:base.y,
      wholeStoryPosition:position(note.wholeStoryPosition,base),
      storyMapPosition:position(note.storyMapPosition,base)
    };
  }

  // Keeps each beat's main location and its Universe reference in step, and drops stale note links.
  function pruneProject(project) {
    if (!project || !Array.isArray(project.nodes)) return project;
    const locations = locationEntries(project);
    for (const node of project.nodes) {
      const marked = locations.find(entry => entry.references.some(reference =>
        reference.kind === 'node' && reference.id === node.id && reference.relation === locationRelation));
      const current = node.locationId ? locations.find(entry => entry.id === node.locationId) : null;
      const hasMark = current?.references.some(reference =>
        reference.kind === 'node' && reference.id === node.id && reference.relation === locationRelation);
      node.locationId = hasMark ? current.id : marked?.id ?? null;
    }
    const chapterIds = new Set(project.chapters.map(chapter => chapter.id));
    const nodeIds = new Set(project.nodes.map(node => node.id));
    project.canvasNotes = (Array.isArray(project.canvasNotes) ? project.canvasNotes : [])
      .map(note => normalizeNote(note,chapterIds)).filter(Boolean)
      .map(note => note.nodeId && !nodeIds.has(note.nodeId) ? {...note,nodeId:null} : note);
    return project;
  }

  function pruneState(state) {
    for (const project of state?.projects ?? []) pruneProject(project);
    return state;
  }

  function normalizeProject(project) {
    project.nodes = project.nodes.map(node => ({...node,status:statuses.includes(node.status) ? node.status : 'idea'}));
    return pruneProject(project);
  }

  function setLocation(project,node,entryId) {
    for (const entry of project.worldEntries ?? []) {
      entry.references = entry.references.filter(reference =>
        !(reference.kind === 'node' && reference.id === node.id && reference.relation === locationRelation));
    }
    const entry = entryId ? locationEntries(project).find(item => item.id === entryId) : null;
    node.locationId = entry?.id ?? null;
    if (entry) {
      // A plain link to the same beat becomes the location link.
      entry.references = entry.references.filter(reference => !(reference.kind === 'node' && reference.id === node.id));
      entry.references.push({kind:'node',id:node.id,relation:locationRelation});
    }
  }

  return {
    locationEntries,
    locationOf,
    locationRelation,
    noteColors,
    normalizeProject,
    pruneState,
    relationLabel,
    setLocation,
    statuses
  };
})(Enredo);
