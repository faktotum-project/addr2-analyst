// Streams a text behind a trail of thinning bars, ported to plain JavaScript from the React component Comet Text.
// The whole text stays in the page from the first frame, only transparent, so lines never move.
(() => {
  const TRAIL = [1, 0.9, 0.85, 0.75, 0.6, 0.5, 0.35, 0.25, 0.1];
  const CHARACTERS_PER_SECOND = 70;

  function trailCharacter(character, fill) {
    const holder = document.createElement('span');
    const bar = document.createElement('i');
    holder.className = 'comet-character';
    bar.style.width = fill * 100 + '%';
    bar.setAttribute('aria-hidden', 'true');
    holder.append(character, bar);
    return holder;
  }

  window.OnlySatsCometText = element => {
    if (!element || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const text = element.textContent;
    const characters = Array.from(text);
    const end = characters.length + TRAIL.length;
    const landed = document.createTextNode('');
    const trail = document.createElement('span');
    const upcoming = document.createElement('span');
    upcoming.className = 'comet-upcoming';
    let position = 0;
    let drawnHead = -1;
    let previousTime = performance.now();
    let frame = 0;

    function draw(head) {
      const trailStart = Math.max(0, head - TRAIL.length);
      const trailEnd = Math.min(characters.length, head);
      landed.data = characters.slice(0, trailStart).join('');
      trail.replaceChildren(...characters.slice(trailStart, trailEnd).map((character, offset) => trailCharacter(character, TRAIL[head - 1 - trailStart - offset])));
      upcoming.textContent = characters.slice(trailEnd).join('');
    }

    function finish() {
      cancelAnimationFrame(frame);
      window.removeEventListener('beforeprint', finish);
      element.textContent = text;
    }

    function advance(now) {
      position += Math.max(0, now - previousTime) / 1000 * CHARACTERS_PER_SECOND;
      previousTime = now;
      const head = Math.floor(position);
      if (head >= end) {
        finish();
        return;
      }
      if (head !== drawnHead) draw(drawnHead = head);
      frame = requestAnimationFrame(advance);
    }

    draw(0);
    element.replaceChildren(landed, trail, upcoming);
    window.addEventListener('beforeprint', finish);
    frame = requestAnimationFrame(advance);
  };
})();
