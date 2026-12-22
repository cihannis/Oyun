const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
export const icon = {
  gem: '<svg viewBox="0 0 24 24" aria-hidden="true" class="gem"><path fill="#8ff0ff" d="M6.5 4h11L22 10 12 21 2 10z"/><path fill="#fff" d="M6.5 4 9 10H2z"/><path fill="#d2fbff" d="M9 10l3-6 3 6z"/><path fill="#4cc9e8" d="M15 10h7L12 21z"/><path fill="#6adcf3" d="M9 10h6l-3 11z"/></svg>',
  home: svg('<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M10 20v-6h4v6"/>'),
  gear: svg('<circle cx="12" cy="12" r="3.2"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>'),
  shop: svg('<path d="M5 9h14l-1 11H6zM9 9V7a3 3 0 0 1 6 0v2"/>'),
  palette: svg('<path d="M12 4a8 8 0 1 0 0 16c1.6 0 1.9-1.1 1.4-2.1-.7-1.500.2-2.900 1.900-2.900H17a3 3 0 0 0 3-3c0-4.500-3.600-8-8-8z"/><path d="M8 11h.01M11 8h.01M15 9h.01"/>'),
  target: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.500"/>'),
  gift: svg('<path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-4 0-5-4-2.500-4S12 7 12 7zM12 7c4 0 5-4 2.500-4S12 7 12 7z"/>'),
  undo: svg('<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-3"/>'),
  refresh: svg('<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>'),
  hammer: svg('<path d="m13 11-8 8a1.800 1.800 0 0 1-2-2l8-8M9 7l4-4 8 8-3 3-3-3-2 1-4-4z"/>'),
  video: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
};
