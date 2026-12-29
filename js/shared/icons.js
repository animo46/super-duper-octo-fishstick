// The app's icons: one 24 × 24 grid, a 3-unit stroke, square ends and sharp corners, in the current text colour and
// sized to the font (1em).

const svg = body =>
  `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" ` +
  `stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true" focusable="false">${body}</svg>`;

export const ICONS = {
  arrow: svg('<path d="M4 12h14M12.5 5.5 19 12l-6.5 6.5"/>'),
  back: svg('<path d="M15 4.5 7.5 12l7.5 7.5"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  search: svg('<circle cx="10" cy="10" r="6"/><path d="M14.7 14.7 20.5 20.5"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  tick: svg('<path d="M4.5 12.5l5 5L20 7"/>'),
  camera: svg('<path d="M3 7.5h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="3"/>'),
  copy: svg('<path d="M8.5 8.5h11v11h-11zM15.5 4.5h-11v11"/>'),
  menu: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  list: svg('<path d="M9.5 6h11M9.5 12h11M9.5 18h11M4 6h.5M4 12h.5M4 18h.5"/>'),
  sliders: svg('<path d="M3 7h6M17 7h4M3 17h4M15 17h6"/><path d="M10.5 4.5h5v5h-5zM8.5 14.5h5v5h-5z"/>'),
  share: svg('<path d="M12 15V3.5M7 8.5l5-5 5 5M5 11.5v9h14v-9"/>'),
  star: svg('<path stroke-width="2.5" d="M12.0 3.2L14.9 8.8 21.1 9.8 16.7 14.3 17.6 20.6 12.0 17.7 6.4 20.6 7.3 14.3 2.9 9.8 9.1 8.8z"/>'),
  pen: svg('<path d="M4 20l1-5L16 4l4 4L9 19z"/>'),
};
