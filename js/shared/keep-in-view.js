// On an iPhone, a long form could jump to its end while you tapped, selected or typed in a box, then back again.
// While a box in a form marked data-keep-in-view has the keyboard, a scroll you didn't make yourself is undone,
// unless it brings that box into view (as when the phone moves you to the next box).

let yours = 0; // until when scrolling counts as yours
let lastGood = 0; // where the page last was before a jump
const mark = ms => { yours = Math.max(yours, performance.now() + ms); };

const guarded = box => box instanceof HTMLInputElement && Boolean(box.closest('[data-keep-in-view]'));

/** Whether any of the box shows above the keyboard. */
function inView(box) {
  const { top, bottom } = box.getBoundingClientRect();
  const screen = window.visualViewport;
  const from = screen ? screen.offsetTop : 0;
  const to = from + (screen ? screen.height : innerHeight);
  return bottom > from && top < to;
}

export function keepInView() {
  if (!matchMedia('(pointer: coarse)').matches) return; // a mouse or trackpad scrolls in ways this can't see
  addEventListener('touchmove', () => mark(1200), { passive: true }); // the page carries on moving after a flick
  addEventListener('scroll', () => {
    const now = performance.now();
    if (now < yours) { mark(150); lastGood = scrollY; return; }
    const box = document.activeElement;
    if (!guarded(box) || inView(box)) { lastGood = scrollY; return; }
    scrollTo(0, lastGood);
  }, { passive: true });
}
