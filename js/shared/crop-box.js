// A box on a photo that can be moved, and resized by its corners, to go around the part to read.

import { h } from './dom.js';

const SMALLEST = 0.12;
const CORNERS = [['top left', 0, 0], ['top right', 1, 0], ['bottom left', 0, 1], ['bottom right', 1, 1]];
const KEYS = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] };
const within = (n, low, high) => Math.min(Math.max(n, low), high);

/** { element, area }: the photo with the box on it, and a function for where the box is, { x, y, width, height } from 0
 *  to 1. */
export function cropBox(photo) {
  let edges = { left: 0.06, top: 0.06, right: 0.94, bottom: 0.94 };
  const box = h('div', { class: 'crop-box' });
  const place = () => {
    for (const side of ['left', 'top']) box.style.setProperty(side, `${edges[side] * 100}%`);
    box.style.setProperty('right', `${(1 - edges.right) * 100}%`);
    box.style.setProperty('bottom', `${(1 - edges.bottom) * 100}%`);
  };

  const moveCorner = (right, low) => (from, dx, dy) => ({
    ...from,
    ...(right ? { right: within(from.right + dx, from.left + SMALLEST, 1) } : { left: within(from.left + dx, 0, from.right - SMALLEST) }),
    ...(low ? { bottom: within(from.bottom + dy, from.top + SMALLEST, 1) } : { top: within(from.top + dy, 0, from.bottom - SMALLEST) }),
  });
  const moveAll = (from, dx, dy) => {
    const x = within(dx, -from.left, 1 - from.right);
    const y = within(dy, -from.top, 1 - from.bottom);
    return { left: from.left + x, right: from.right + x, top: from.top + y, bottom: from.bottom + y };
  };

  const draggable = (el, move) => {
    let start = null;
    el.addEventListener('pointerdown', event => {
      event.stopPropagation();
      el.setPointerCapture(event.pointerId);
      start = { x: event.clientX, y: event.clientY, edges };
    });
    el.addEventListener('pointermove', event => {
      if (!start) return;
      const { width, height } = element.getBoundingClientRect();
      edges = move(start.edges, (event.clientX - start.x) / width, (event.clientY - start.y) / height);
      place();
    });
    for (const end of ['pointerup', 'pointercancel']) el.addEventListener(end, () => { start = null; });
  };

  draggable(box, moveAll);
  for (const [name, right, low] of CORNERS) {
    const corner = h('button', {
      class: `crop-corner ${name}`, type: 'button', 'aria-label': `Move the ${name} corner with the arrow keys`,
      onkeydown: event => {
        if (!KEYS[event.key]) return;
        event.preventDefault();
        edges = moveCorner(right, low)(edges, ...KEYS[event.key]);
        place();
      },
    });
    draggable(corner, moveCorner(right, low));
    box.append(corner);
  }
  place();
  photo.setAttribute('role', 'img');
  photo.setAttribute('aria-label', 'Your photo');
  const element = h('div', { class: 'crop', style: { '--shape': photo.width / photo.height } }, photo, box);
  return { element, area: () => ({ x: edges.left, y: edges.top, width: edges.right - edges.left, height: edges.bottom - edges.top }) };
}
