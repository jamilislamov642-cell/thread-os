import { api } from './api.js';
import { icon } from './icons.js';
import { appGlyph, appName } from './config.js';
import { $, $$, escapeHtml, formatRelative, initials, confirmDialog, toast, appLabelFromRecent } from './ui.js';

export function initHub(ctx) {
  const projectForm = $('#projectForm');
  const projectName = $('#projectName');
  const projectType = $('#projectType');
  const formError = $('#projectFormError');
  const projectGrid = $('#projectGrid');
  const recentList = $('#recentList');
  const activityList = $('#activityList');
  const countProjects = $('#countProjects');
  const countRecent = $('#countRecent');
  const countFiles = $('#countFiles');
  const countNotes = $('#countNotes');
  const clearRecent = $('#clearRecent');
  const clearActivity = $('#clearActivity');
  let activeTab = 'projects';
  let workspace = { projects: [], recent: [], activity: [], counts: { projects: 0, notes: 0, files: 0 } };
  let projectBusy = false;

  function showTab(name, { focusInput = false, focusTab = false } = {}) {
    if (!['projects', 'recent', 'activity'].includes(name)) return;
    activeTab = name;
    $$('.hub-panel').forEach((panel) => {
      const active = panel.dataset.panel === name;
      panel.hidden = !active;
      panel.classList.toggle('is-active', active);
    });
    $$('.tab').forEach((tab) => {
      const active = tab.dataset.hubTab === name;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focusTab) tab.focus();
    });
    $$('.hub-link[data-hub-tab]').forEach((link) => link.classList.toggle('is-active', link.dataset.hubTab === name));
    if (focusInput || name === 'projects') {
      if (focusInput) {
        projectName.focus();
        projectName.select();
        projectForm.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }
  }

  function projectDescription(project) {
    if (project.description) return project.description;
    return `A ${project.type.toLowerCase()} project saved in your Files folder.`;
  }

  function renderProjects() {
    if (!workspace.projects.length) {
      projectGrid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><span class="empty-icon">${icon('layers')}</span><strong>Your first project starts here</strong><span>Give it a name above. Thread OS makes a real folder with starter files you can open in Files.</span></div>`;
      return;
    }
    projectGrid.innerHTML = workspace.projects.map((project, index) => {
      const exists = project.exists !== false;
      return `<article class="project-card" style="animation-delay:${Math.min(index * 45, 270)}ms">
        <div class="project-card-top">
          <span class="project-glyph" data-type="${escapeHtml(project.type)}">${escapeHtml(initials(project.name))}</span>
          <button class="icon-btn is-danger" type="button" data-project-delete="${escapeHtml(project.id)}" aria-label="Delete project ${escapeHtml(project.name)}" title="Delete project">${icon('trash')}</button>
        </div>
        <h3 title="${escapeHtml(project.name)}">${escapeHtml(project.name)}</h3>
        <div class="project-meta"><span>${escapeHtml(project.type)}</span><i></i><span>${project.itemCount} file${project.itemCount === 1 ? '' : 's'}</span>${exists ? '' : '<i></i><span style="color:var(--amber)">Folder missing</span>'}</div>
        <p class="project-desc">${escapeHtml(projectDescription(project))}</p>
        <div class="project-foot">
          <button class="link-btn" type="button" data-project-open="${escapeHtml(project.id)}">${exists ? 'Open in Files' : 'Show in Files'} ${icon('arrow-right')}</button>
          <span class="muted" style="font-size:10px">${escapeHtml(formatRelative(project.updatedAt || project.createdAt))}</span>
        </div>
      </article>`;
    }).join('');
  }

  function renderRecent() {
    if (!workspace.recent.length) {
      recentList.innerHTML = `<div class="empty-state"><span class="empty-icon">${icon('clock')}</span><strong>Nothing here yet</strong><span>Apps, notes, and files you open will show up here so you can jump back in.</span></div>`;
      return;
    }
    recentList.innerHTML = workspace.recent.map((item, index) => `<button class="recent-item" type="button" data-recent-index="${index}">
      ${appGlyph(item.app)}
      <span class="recent-copy"><span class="recent-title">${escapeHtml(item.title)}</span><span class="recent-sub">${escapeHtml(item.subtitle || appLabelFromRecent(item))}</span></span>
      <span class="recent-time">${escapeHtml(formatRelative(item.time))}</span>
    </button>`).join('');
  }

  function renderActivity() {
    if (!workspace.activity.length) {
      activityList.innerHTML = `<div class="empty-state"><span class="empty-icon">${icon('activity')}</span><strong>No activity yet</strong><span>Notes, files, and projects you change will leave a short trail here.</span></div>`;
      return;
    }
    const kindVisual = {
      note: { icon: 'note', tile: 'tile-violet' },
      project: { icon: 'layers', tile: 'tile-sky' },
      file: { icon: 'file-text', tile: 'tile-amber' },
      focus: { icon: 'timer', tile: 'tile-rose' },
      preference: { icon: 'settings', tile: 'tile-rose' }
    };
    activityList.innerHTML = workspace.activity.map((item) => {
      const visual = kindVisual[item.kind] || { icon: 'activity', tile: 'tile-muted' };
      return `<div class="activity-item">
        <span class="tile ${visual.tile}">${icon(visual.icon)}</span>
        <div class="activity-copy"><div class="activity-text">${escapeHtml(item.text)}</div><div class="activity-time">${escapeHtml(formatRelative(item.time))}</div></div>
      </div>`;
    }).join('');
  }

  function render() {
    countProjects.textContent = String(workspace.counts.projects ?? workspace.projects.length);
    countRecent.textContent = String(workspace.recent.length);
    countFiles.textContent = String(workspace.counts.files ?? 0);
    countNotes.textContent = String(workspace.counts.notes ?? 0);
    renderProjects();
    renderRecent();
    renderActivity();
  }

  async function refresh() {
    try {
      workspace = await api.workspace();
      render();
    } catch (error) {
      if (!projectGrid.children.length) {
        projectGrid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><span class="empty-icon">${icon('alert')}</span><strong>Workspace could not load</strong><span>${escapeHtml(error.message)}</span><button class="btn btn-ghost btn-small" type="button" data-hub-retry style="margin-top:8px">Try again</button></div>`;
      }
    }
  }

  async function createProject(event) {
    event.preventDefault();
    if (projectBusy) return;
    const name = projectName.value.trim();
    formError.hidden = true;
    if (!name) {
      formError.textContent = 'Give the project a name first.';
      formError.hidden = false;
      projectName.focus();
      return;
    }
    projectBusy = true;
    const submit = projectForm.querySelector('.project-create');
    submit.disabled = true;
    try {
      const project = await api.createProject({ name, type: projectType.value });
      projectName.value = '';
      toast(`Created project “${project.name}”. Its folder is ready in Files.`);
      await refresh();
      projectName.focus();
    } catch (error) {
      formError.textContent = error.message;
      formError.hidden = false;
    } finally {
      projectBusy = false;
      submit.disabled = false;
    }
  }

  async function deleteProject(project) {
    const ok = await confirmDialog({
      title: 'Delete this project?',
      message: `“${project.name}” and its folder (${project.itemCount} file${project.itemCount === 1 ? '' : 's'}) will be removed from this computer. This cannot be undone.`,
      confirmLabel: 'Delete project',
      danger: true,
      iconName: 'trash'
    });
    if (!ok) return;
    try {
      await api.deleteProject(project.id);
      toast(`Deleted project “${project.name}”.`);
      await refresh();
    } catch (error) {
      toast(`Could not delete the project: ${error.message}`, { type: 'error' });
    }
  }

  function openRecent(item) {
    if (!item) return;
    if (item.type === 'note' && item.noteId) { ctx.openApp('notes', { noteId: item.noteId }); return; }
    if (item.type === 'web' && item.path) { ctx.openApp('browser', { url: item.path }); return; }
    if (item.type === 'file' && item.path) { ctx.openApp('files', { file: item.path }); return; }
    if (item.type === 'folder' && item.path) { ctx.openApp('files', { folder: item.path }); return; }
    if (item.app === 'browser' && item.path) { ctx.openApp('browser', { url: item.path }); return; }
    if (item.app === 'files' && item.path) { ctx.openApp('files', { path: item.path }); return; }
    ctx.openApp(item.app);
  }

  const onFormSubmit = (event) => createProject(event);
  const onClick = async (event) => {
    const tabButton = event.target.closest('[data-hub-tab]');
    if (tabButton) {
      showTab(tabButton.dataset.hubTab, { focusInput: tabButton.id === 'hubNewProject' });
      return;
    }
    if (event.target.closest('#hubNewProject')) {
      showTab('projects', { focusInput: true });
      return;
    }
    const quick = event.target.closest('[data-open-app]');
    if (quick) { ctx.openApp(quick.dataset.openApp); return; }
    if (event.target.closest('[data-hub-retry]')) { refresh(); return; }
    if (event.target.closest('[data-hub-new]')) { showTab('projects', { focusInput: true }); return; }

    const openProject = event.target.closest('[data-project-open]');
    if (openProject) {
      const project = workspace.projects.find((item) => item.id === openProject.dataset.projectOpen);
      if (project) {
        ctx.recordRecent({ app: 'files', type: 'folder', title: project.name, subtitle: `${project.type} project`, path: project.folder });
        ctx.openApp('files', { folder: project.folder });
      }
      return;
    }
    const deleteBtn = event.target.closest('[data-project-delete]');
    if (deleteBtn) {
      const project = workspace.projects.find((item) => item.id === deleteBtn.dataset.projectDelete);
      if (project) deleteProject(project);
      return;
    }
    const recent = event.target.closest('[data-recent-index]');
    if (recent) { openRecent(workspace.recent[Number(recent.dataset.recentIndex)]); return; }
  };

  const onTabKey = (event) => {
    const tab = event.target.closest('.tab');
    if (!tab || !['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = $$('.tab');
    const index = tabs.indexOf(tab);
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    showTab(tabs[next].dataset.hubTab, { focusTab: true });
  };

  const onClearRecent = async () => {
    if (!workspace.recent.length) return;
    const ok = await confirmDialog({ title: 'Clear recent items?', message: 'This removes the list of recently opened apps, notes, and files. Your files and notes stay untouched.', confirmLabel: 'Clear recent', iconName: 'clock' });
    if (!ok) return;
    try { await api.clearRecent(); await refresh(); } catch (error) { toast(error.message, { type: 'error' }); }
  };
  const onClearActivity = async () => {
    if (!workspace.activity.length) return;
    const ok = await confirmDialog({ title: 'Clear activity?', message: 'This removes the history of recent changes. Your projects, files, and notes stay untouched.', confirmLabel: 'Clear activity', iconName: 'activity' });
    if (!ok) return;
    try { await api.clearActivity(); await refresh(); } catch (error) { toast(error.message, { type: 'error' }); }
  };

  projectForm.addEventListener('submit', onFormSubmit);
  projectName.addEventListener('input', () => { formError.hidden = true; });
  document.addEventListener('click', onClick);
  $('.tabs').addEventListener('keydown', onTabKey);
  clearRecent.addEventListener('click', onClearRecent);
  clearActivity.addEventListener('click', onClearActivity);

  let timer = setInterval(() => { if (!document.hidden) refresh(); }, 12000);
  showTab('projects');
  refresh();

  return {
    refresh,
    showTab,
    stop() { clearInterval(timer); document.removeEventListener('click', onClick); }
  };
}
