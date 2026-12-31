// Small, dependency-free API client with clear errors for the UI.
export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request(path, { method = 'GET', body, signal } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('Thread OS services are not reachable. Check that the local server is running.', 0);
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    // A non-JSON error page is reported below as a generic service error.
  }
  if (!response.ok) {
    throw new ApiError(data?.error || `Request failed (${response.status}).`, response.status);
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  system: () => request('/system'),

  preferences: () => request('/preferences'),
  savePreferences: (patch) => request('/preferences', { method: 'PATCH', body: patch }),

  notes: () => request('/notes'),
  createNote: (note) => request('/notes', { method: 'POST', body: note }),
  saveNote: (id, note) => request(`/notes/${encodeURIComponent(id)}`, { method: 'PUT', body: note }),
  deleteNote: (id) => request(`/notes/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  files: (path = '') => request(`/files?path=${encodeURIComponent(path)}`),
  readFile: (path) => request(`/files/content?path=${encodeURIComponent(path)}`),
  saveFile: (path, content) => request('/files/content', { method: 'PUT', body: { path, content } }),
  makeFolder: (path, name) => request('/files/folder', { method: 'POST', body: { path, name } }),
  makeFile: (path, name, content = '') => request('/files/file', { method: 'POST', body: { path, name, content } }),
  renameFile: (path, name) => request('/files/rename', { method: 'POST', body: { path, name } }),
  deleteFile: (path) => request(`/files?path=${encodeURIComponent(path)}`, { method: 'DELETE' }),

  workspace: () => request('/workspace'),
  createProject: (project) => request('/projects', { method: 'POST', body: project }),
  deleteProject: (id) => request(`/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  recordRecent: (item) => request('/recent', { method: 'POST', body: item }),
  clearRecent: () => request('/recent', { method: 'DELETE' }),
  clearActivity: () => request('/activity', { method: 'DELETE' }),

  search: (query) => request(`/search?q=${encodeURIComponent(query)}`),
  focusState: () => request('/focus'),
  addFocus: (session) => request('/focus', { method: 'POST', body: session }),
  clearFocus: () => request('/focus', { method: 'DELETE' })
};
