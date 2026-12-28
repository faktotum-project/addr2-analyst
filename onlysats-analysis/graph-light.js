// Line chart lit from inside, ported to plain JavaScript from the React component Graph Light
// (https://bearerop.in/craft/graph-light). The chart is SVG; a WebGL canvas above it only adds light, so the
// chart stays complete when WebGL is missing. Usage: OnlySatsGraphLight(host, options), see app.js.
(() => {
  const PAD_TOP = 16;
  const PAD_RIGHT = 80;
  const PAD_BOTTOM = 40;
  const NARROW_WIDTH = 520;
  const LABEL_GAP = 16;
  const CARD_GAP = 14;
  const PILL_ROOM = 64;
  const LIGHT_BLEED = 28;
  const GLOW = 10;
  const FRONT_WIDTH = 28;
  const TRAIL_LENGTH = 160;
  const POOL_RADIUS = 90;
  const WASH = 0.5;
  const REVEAL_MS = 1800;
  const LINGER_MS = 900;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const VERTEX_SHADER = `
attribute vec2 a;
varying vec2 v;
void main(){ v = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }`;

  // Mask channels: red is the line's core, green its blurred glow, blue the fill under it.
  const FRAGMENT_SHADER = `
precision highp float;
varying vec2 v;
uniform sampler2D uMask;
uniform vec2 uSize;
uniform float uFront, uBand, uTrail, uSettle, uTime, uWash, uHalftone, uHoverR, uCore;
uniform vec3 uHover;
uniform vec3 uC0, uC1, uC2, uC3;

vec3 palette(float t){
  t = fract(t) * 4.0;
  if (t < 1.0) return mix(uC0, uC1, t);
  if (t < 2.0) return mix(uC1, uC2, t - 1.0);
  if (t < 3.0) return mix(uC2, uC3, t - 2.0);
  return mix(uC3, uC0, t - 3.0);
}

void main(){
  vec2 uv = vec2(v.x, 1.0 - v.y);
  vec2 p = uv * uSize;
  float d = uFront - p.x;
  float near = exp(-(d * d) / (uBand * uBand * 9.0));
  float wobble = (sin(p.y * 0.09 + uTime * 7.0) + 0.6 * sin(p.y * 0.21 - uTime * 11.0)) * 3.0 * near;
  vec4 m = texture2D(uMask, vec2(uv.x + wobble / uSize.x, uv.y));

  float front = exp(-(d * d) / (uBand * uBand));
  float trail = d > 0.0 ? exp(-d / uTrail) : 0.0;
  float reveal = (front * 1.7 + trail * 0.75) * (1.0 - uSettle);
  vec2 h = p - uHover.xy;
  float pool = uHover.z * exp(-dot(h, h) / (uHoverR * uHoverR));
  float energy = reveal + pool * 1.25;
  float light = (m.r + m.g * 0.8 + m.b * uWash * 0.55) * energy;

  vec3 colour = palette(p.x / uSize.x * 0.85 + p.y / uSize.y * 0.15 - uTime * 0.09);
  colour = mix(colour, vec3(1.0), clamp(m.r * energy * uCore, 0.0, 0.85));

  if (uHalftone > 0.0) {
    vec2 cell = mod(p, uHalftone) - uHalftone * 0.5;
    float r = length(cell) / (uHalftone * 0.5);
    light = step(r, sqrt(clamp(light, 0.0, 1.0)) * 1.15) * min(light * 1.6 + 0.25, 1.0) * step(0.02, light);
  }
  float a = clamp(light, 0.0, 1.0);
  gl_FragColor = vec4(colour * a, a);
}`;

  const easeInOut = t => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  const easeOut = t => 1 - (1 - t) ** 3;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const hexToRgb = hex => [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);

  function svgNode(tag, attributes = {}, text) {
    const element = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function htmlNode(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  // Monotone cubic interpolation: the curve never goes above or below the real closes.
  function smoothPath(xs, ys) {
    const last = xs.length - 1;
    const slopes = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]));
    const tangents = xs.map((_, i) => {
      if (i === 0) return slopes[0];
      if (i === last) return slopes[last - 1];
      return slopes[i - 1] * slopes[i] <= 0 ? 0 : (slopes[i - 1] + slopes[i]) / 2;
    });
    slopes.forEach((slope, i) => {
      if (slope === 0) {
        tangents[i] = tangents[i + 1] = 0;
        return;
      }
      const a = tangents[i] / slope;
      const b = tangents[i + 1] / slope;
      const sum = a * a + b * b;
      if (sum > 9) {
        const scale = 3 / Math.sqrt(sum);
        tangents[i] = scale * a * slope;
        tangents[i + 1] = scale * b * slope;
      }
    });
    return slopes.reduce((path, _, i) => {
      const dx = (xs[i + 1] - xs[i]) / 3;
      return path + `C${xs[i] + dx},${ys[i] + tangents[i] * dx},${xs[i + 1] - dx},${ys[i + 1] - tangents[i + 1] * dx},${xs[i + 1]},${ys[i + 1]}`;
    }, `M${xs[0]},${ys[0]}`);
  }

  function roundTicks(min, max) {
    const roughStep = (max - min) / 4;
    const magnitude = 10 ** Math.floor(Math.log10(roughStep));
    const step = [1, 2, 2.5, 5, 10].map(factor => factor * magnitude).find(candidate => candidate >= roughStep);
    const ticks = [];
    for (let tick = Math.ceil(min / step) * step; tick <= max; tick += step) ticks.push(tick);
    return ticks;
  }

  // Moves axis labels apart when two levels are almost at the same height.
  function spreadLabels(labels, top, bottom) {
    const placed = labels.map(label => ({ ...label, labelY: clamp(label.y, top, bottom) })).sort((a, b) => a.labelY - b.labelY);
    for (let i = 1; i < placed.length; i++) placed[i].labelY = Math.max(placed[i].labelY, placed[i - 1].labelY + LABEL_GAP);
    for (let i = placed.length - 1, limit = bottom; i >= 0; i--, limit -= LABEL_GAP) placed[i].labelY = Math.min(placed[i].labelY, limit);
    return placed;
  }

  function createLight(canvas, size, { palette, core }, halftone) {
    const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl || gl.isContextLost()) return null;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX_SHADER], [gl.FRAGMENT_SHADER, FRAGMENT_SHADER]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    const uniform = name => gl.getUniformLocation(program, name);
    palette.forEach((colour, i) => gl.uniform3fv(uniform('uC' + i), hexToRgb(colour)));
    gl.uniform2f(uniform('uSize'), size.width, size.height);
    gl.uniform1f(uniform('uBand'), FRONT_WIDTH);
    gl.uniform1f(uniform('uTrail'), Math.min(TRAIL_LENGTH, size.width * 0.16));
    gl.uniform1f(uniform('uWash'), WASH);
    gl.uniform1f(uniform('uHalftone'), halftone);
    gl.uniform1f(uniform('uHoverR'), Math.min(POOL_RADIUS, size.width * 0.12));
    gl.uniform1f(uniform('uCore'), core);
    const frameUniforms = { front: uniform('uFront'), settle: uniform('uSettle'), time: uniform('uTime'), hover: uniform('uHover') };

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintMask(size));

    return {
      draw({ front, settle, time, hover }) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(frameUniforms.front, front + LIGHT_BLEED);
        gl.uniform1f(frameUniforms.settle, settle);
        gl.uniform1f(frameUniforms.time, time);
        gl.uniform3f(frameUniforms.hover, hover.x + LIGHT_BLEED, hover.y + LIGHT_BLEED, hover.strength);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      },
      dispose() {
        gl.deleteTexture(texture);
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
      }
    };
  }

  function paintMask({ width, height, dpr, line, area, top, base }) {
    const surface = document.createElement('canvas');
    surface.width = Math.round(width * dpr);
    surface.height = Math.round(height * dpr);
    const ctx = surface.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, surface.width, surface.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(LIGHT_BLEED, LIGHT_BLEED);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';

    const fill = ctx.createLinearGradient(0, top, 0, base);
    fill.addColorStop(0, 'rgba(0,0,255,.9)');
    fill.addColorStop(1, 'rgba(0,0,255,0)');
    ctx.fillStyle = fill;
    ctx.fill(new Path2D(area));

    const linePath = new Path2D(line);
    if ('filter' in ctx) {
      ctx.filter = 'blur(' + GLOW * 0.6 * dpr + 'px)';
      ctx.strokeStyle = 'rgb(0,255,0)';
      ctx.lineWidth = GLOW * 0.9;
      ctx.stroke(linePath);
      ctx.filter = 'none';
    } else {
      // Safari has no canvas blur: stacked strokes give a similar soft edge.
      ctx.strokeStyle = 'rgba(0,255,0,.16)';
      for (let strokeWidth = 4; strokeWidth <= GLOW * 2; strokeWidth += 4) {
        ctx.lineWidth = strokeWidth;
        ctx.stroke(linePath);
      }
    }
    ctx.strokeStyle = 'rgb(255,0,0)';
    ctx.lineWidth = 2;
    ctx.stroke(linePath);
    return surface;
  }

  window.OnlySatsGraphLight = (host, { labels, values, seriesName, dateHeading, readLook, halftone = 0, formatValue, formatTick, formatAxisDate }) => {
    const svg = host.querySelector('svg');
    if (!svg || values.length < 2) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let look = readLook();
    const lightCanvas = htmlNode('canvas', 'gl-light');
    lightCanvas.setAttribute('aria-hidden', 'true');
    const card = htmlNode('div', 'gl-card');
    const cardDate = htmlNode('strong', 'gl-card-date');
    const cardRow = htmlNode('span', 'gl-card-row');
    const swatch = htmlNode('i', 'gl-swatch');
    const cardValue = htmlNode('b', '');
    cardRow.append(swatch, htmlNode('span', '', seriesName), cardValue);
    card.append(cardDate, cardRow);
    const pill = htmlNode('div', 'gl-pill');
    card.hidden = pill.hidden = true;
    for (const element of [card, pill]) element.setAttribute('aria-hidden', 'true');
    const cursorLayer = svgNode('svg', { 'aria-hidden': 'true' });
    host.append(lightCanvas, cursorLayer, card, pill, buildTable());

    let geometry = null;
    let light = null;
    let clip = null;
    let cursor = null;
    let activeIndex = null;
    let frame = 0;
    let revealStart = 0;
    let revealEnd = 0;
    const createdAt = performance.now();
    const hover = { x: 0, y: 0, targetX: 0, targetY: 0, strength: 0, targetStrength: 0 };

    function buildTable() {
      const table = htmlNode('table', 'gl-table');
      const heading = table.createTHead().insertRow();
      for (const text of [dateHeading, seriesName]) {
        const cell = htmlNode('th', '', text);
        cell.scope = 'col';
        heading.append(cell);
      }
      const body = table.createTBody();
      labels.forEach((label, i) => {
        const row = body.insertRow();
        row.insertCell().textContent = label;
        row.insertCell().textContent = formatValue(values[i]);
      });
      const wrap = htmlNode('div', 'gl-table-wrap');
      wrap.append(table);
      return wrap;
    }

    function measure() {
      const width = Math.max(260, host.clientWidth);
      const height = Math.max(240, host.clientHeight);
      const left = width < NARROW_WIDTH ? 8 : 20;
      const right = width - PAD_RIGHT;
      const base = height - PAD_BOTTOM;
      const shown = [...values, ...look.levels.map(level => level.value)];
      const low = Math.min(...shown);
      const high = Math.max(...shown);
      const padding = Math.max(1, (high - low) * 0.09);
      const min = Math.max(0, low - padding);
      const max = high + padding;
      const y = value => PAD_TOP + (max - value) / (max - min) * (base - PAD_TOP);
      const xs = values.map((_, i) => left + i / (values.length - 1) * (right - left));
      const ys = values.map(y);
      const line = smoothPath(xs, ys);
      const area = line + 'L' + xs.at(-1) + ',' + base + 'L' + xs[0] + ',' + base + 'Z';
      return { width, height, left, right, base, min, max, y, xs, ys, line, area };
    }

    function drawChart() {
      const { width, height, left, right, base, min, max, y, xs, ys, line, area } = geometry;
      const { stroke, levels, bands } = look;
      swatch.style.background = stroke;
      for (const layer of [svg, cursorLayer]) layer.setAttribute('viewBox', [0, 0, width, height].join(' '));
      const defs = svgNode('defs');
      const fade = svgNode('linearGradient', { id: 'gl-fade', x1: 0, x2: 0, y1: 0, y2: 1 });
      fade.append(svgNode('stop', { offset: 0, 'stop-color': stroke, 'stop-opacity': 0.28 }), svgNode('stop', { offset: 1, 'stop-color': stroke, 'stop-opacity': 0 }));
      const clipPath = svgNode('clipPath', { id: 'gl-clip' });
      clip = svgNode('rect', { x: 0, y: 0, width: 0, height });
      clipPath.append(clip);
      defs.append(fade, clipPath);

      const scale = svgNode('g', { class: 'gl-scale' });
      for (const band of bands) {
        const from = band.above == null ? y(band.below) : PAD_TOP;
        const to = band.above == null ? base : y(band.above);
        scale.append(svgNode('rect', { x: left, y: from, width: right - left, height: Math.max(0, to - from), fill: band.colour }));
      }
      const placedLevels = spreadLabels(levels.map(level => ({ ...level, y: y(level.value) })), PAD_TOP, base);
      for (const tick of roundTicks(min, max)) {
        const tickY = y(tick);
        scale.append(svgNode('line', { class: 'gl-grid', x1: left, x2: right, y1: tickY, y2: tickY }));
        if (placedLevels.some(level => Math.abs(level.labelY - tickY) < LABEL_GAP)) continue;
        scale.append(svgNode('text', { x: right + 8, y: tickY, dy: '.35em' }, formatTick(tick)));
      }
      scale.append(svgNode('line', { class: 'gl-axis', x1: left, x2: right, y1: base, y2: base }));

      const dates = svgNode('g', { class: 'gl-dates' });
      const dateSteps = width < NARROW_WIDTH ? 2 : 3;
      for (let step = 0; step <= dateSteps; step++) {
        const index = Math.round(step * (values.length - 1) / dateSteps);
        const anchor = step === 0 ? 'start' : step === dateSteps ? 'end' : 'middle';
        dates.append(svgNode('text', { x: xs[index], y: base + 25, 'text-anchor': anchor }, formatAxisDate(index)));
      }

      const levelLines = svgNode('g');
      for (const level of placedLevels) {
        levelLines.append(
          svgNode('line', { x1: left, x2: right, y1: level.y, y2: level.y, stroke: level.colour, 'stroke-dasharray': level.dash }),
          svgNode('text', { x: right + 8, y: level.labelY, dy: '.35em', style: 'fill:' + level.colour }, level.name)
        );
      }

      const series = svgNode('g', { 'clip-path': 'url(#gl-clip)' });
      series.append(
        svgNode('path', { d: area, fill: 'url(#gl-fade)' }),
        svgNode('path', { class: 'gl-line', d: line, stroke }),
        svgNode('circle', { cx: xs.at(-1), cy: ys.at(-1), r: 4, fill: stroke })
      );

      cursor = svgNode('g', { visibility: 'hidden' });
      cursor.append(
        svgNode('line', { class: 'gl-cross', y1: PAD_TOP - 8, y2: base }),
        svgNode('circle', { r: 9, fill: stroke, opacity: 0.25 }),
        svgNode('circle', { class: 'gl-dot', r: 4.5, fill: stroke })
      );
      svg.replaceChildren(defs, scale, levelLines, dates, series);
      cursorLayer.replaceChildren(cursor);
    }

    function buildLight() {
      light?.dispose();
      light = null;
      if (reducedMotion.matches) return;
      const size = {
        width: geometry.width + LIGHT_BLEED * 2,
        height: geometry.height + LIGHT_BLEED * 2,
        dpr: Math.min(window.devicePixelRatio || 1, 2),
        line: geometry.line,
        area: geometry.area,
        top: PAD_TOP,
        base: geometry.base
      };
      lightCanvas.width = Math.round(size.width * size.dpr);
      lightCanvas.height = Math.round(size.height * size.dpr);
      Object.assign(lightCanvas.style, { left: -LIGHT_BLEED + 'px', top: -LIGHT_BLEED + 'px', width: size.width + 'px', height: size.height + 'px' });
      light = createLight(lightCanvas, size, look, halftone);
    }

    function revealProgress(now) {
      if (reducedMotion.matches) return { drawn: 1, settle: 1 };
      if (!revealStart) return { drawn: 0, settle: 1 };
      const drawn = Math.min(1, (now - revealStart) / REVEAL_MS);
      if (drawn < 1) return { drawn, settle: 0 };
      revealEnd ||= now;
      return { drawn, settle: easeOut(Math.min(1, (now - revealEnd) / LINGER_MS)) };
    }

    function render(now) {
      frame = 0;
      const { drawn, settle } = revealProgress(now);
      const front = drawn === 0 ? -LIGHT_BLEED : geometry.left - LIGHT_BLEED + easeInOut(drawn) * (geometry.right - geometry.left + LIGHT_BLEED * 2);
      clip.setAttribute('width', drawn === 1 ? geometry.width : Math.max(0, front));

      hover.x += (hover.targetX - hover.x) * 0.22;
      hover.y += (hover.targetY - hover.y) * 0.22;
      hover.strength += (hover.targetStrength - hover.strength) * 0.14;
      if (hover.targetStrength === 0 && hover.strength < 0.01) hover.strength = 0;
      light?.draw({ front, settle, time: (now - createdAt) / 1000, hover });

      const revealing = revealStart > 0 && settle < 1;
      if (revealing || (light && hover.strength > 0) || (light && hover.targetStrength > 0)) wake();
    }

    function wake() {
      if (!frame) frame = requestAnimationFrame(render);
    }

    function select(index) {
      activeIndex = index;
      const selected = index !== null;
      card.hidden = pill.hidden = !selected;
      host.classList.toggle('is-reading', selected);
      cursor.setAttribute('visibility', selected ? 'visible' : 'hidden');
      hover.targetStrength = selected ? 1 : 0;
      if (selected) {
        const x = geometry.xs[index];
        const y = geometry.ys[index];
        const [cross, ...dots] = cursor.children;
        cross.setAttribute('x1', x);
        cross.setAttribute('x2', x);
        for (const dot of dots) {
          dot.setAttribute('cx', x);
          dot.setAttribute('cy', y);
        }
        cardDate.textContent = pill.textContent = labels[index];
        cardValue.textContent = formatValue(values[index]);
        const flipped = x + CARD_GAP + card.offsetWidth > geometry.width;
        card.style.transform = 'translate(' + x + 'px,' + PAD_TOP + 'px) translateX(' + (flipped ? 'calc(-100% - ' + CARD_GAP + 'px)' : CARD_GAP + 'px') + ')';
        pill.style.left = clamp(x, PILL_ROOM, geometry.width - PILL_ROOM) + 'px';
        pill.style.top = geometry.base + 8 + 'px';
        hover.targetX = x;
        hover.targetY = y;
        if (hover.strength < 0.02) Object.assign(hover, { x, y });
      }
      wake();
    }

    function readPointer(event) {
      const x = event.clientX - host.getBoundingClientRect().left;
      const share = (x - geometry.left) / (geometry.right - geometry.left);
      const index = clamp(Math.round(share * (values.length - 1)), 0, values.length - 1);
      if (index !== activeIndex) select(index);
    }

    function layout() {
      if (geometry && geometry.width === Math.max(260, host.clientWidth) && geometry.height === Math.max(240, host.clientHeight)) return;
      geometry = measure();
      drawChart();
      buildLight();
      select(activeIndex);
    }

    function startReveal() {
      revealStart ||= performance.now();
      wake();
    }

    function finishReveal() {
      revealStart = revealEnd = 1;
      if (frame) cancelAnimationFrame(frame);
      render(performance.now());
    }

    function refreshLook() {
      look = readLook();
      drawChart();
      buildLight();
      select(activeIndex);
    }

    layout();
    window.addEventListener('onlysats-theme', refreshLook);
    host.addEventListener('pointermove', readPointer);
    host.addEventListener('pointerdown', readPointer);
    host.addEventListener('pointerleave', () => select(null));
    window.addEventListener('beforeprint', finishReveal);
    lightCanvas.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      light = null;
    });
    lightCanvas.addEventListener('webglcontextrestored', () => {
      buildLight();
      wake();
    });
    reducedMotion.addEventListener('change', () => {
      buildLight();
      wake();
    });
    if ('ResizeObserver' in window) new ResizeObserver(layout).observe(host);
    else window.addEventListener('resize', layout);
    if ('IntersectionObserver' in window) {
      const visibility = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        visibility.disconnect();
        startReveal();
      }, { threshold: 0.25 });
      visibility.observe(host);
    } else startReveal();
  };
})();
