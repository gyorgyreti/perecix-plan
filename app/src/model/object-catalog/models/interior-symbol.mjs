export function interiorSymbol(id, p) {
  const { width: w, depth: d } = p;
  const result = [];
  const point = (x, y) => [x * w, y * d].join(' ');
  function draw(path, fill = 'none', stroke = '#49534f') {
    result.push({ d: path, fill, stroke, strokeWidth: Math.min(16, w * 0.011, d * 0.033) });
  }
  function rect(x, y, a, b, fill) {
    draw('M' + point(x, y) + 'h' + w * a + 'v' + d * b + 'h' + -w * a + 'Z', fill);
  }
  function oval(x, y, a, b, fill) {
    const arc = 'a' + w * a + ' ' + d * b + ' 0 1 0 ';
    draw('M' + point(x - a, y) + arc + w * a * 2 + ' 0 ' + arc + -w * a * 2 + ' 0Z', fill);
  }
  if (id === 'rug' || id === 'pool') {
    const edge = (s, fill) =>
      p.shape === 'oval'
        ? oval(0.5, 0.5, 0.5 * s, 0.5 * s, fill)
        : rect((1 - s) / 2, (1 - s) / 2, s, s, fill);
    edge(1, p.color);
    if (id === 'rug') for (let j = 0; j < p.borders; j++) edge(0.96 - 0.051 * j);
    else edge(0.9, p.water ? '#b8e4ed' : '#ebf2ed');
  } else if (id === 'curtain') {
    draw('M' + point(0, 0.5) + 'L' + point(1, 0.5));
    for (let i = 0; i < p.panels; i++) {
      const gap = p.open / 100;
      const x = (i + (i / p.panels < 0.5 ? 0 : gap)) / p.panels,
        a = (1 - gap) / p.panels / p.folds;
      let path = 'M' + point(x, 0.5);
      for (let j = 0; j < p.folds; j++)
        path +=
          'q' +
          point(0.25 * a, -1) +
          ' ' +
          point(0.5 * a, 0) +
          'q' +
          point(0.25 * a, 1) +
          ' ' +
          point(0.5 * a, 0);
      draw(path);
    }
  } else if (id === 'plant') {
    oval(0.5, 0.5, 0.23, 0.23, p.color);
    for (let j = 0; j < p.leaves; j++) {
      const t = j * 2.39996,
        x = Math.cos(t),
        y = Math.sin(t),
        a = 0.49 - (0.29 * j) / p.leaves;
      const pos = (u, v) => point(0.5 + a * x * u - v * y, 0.5 + a * y * u + v * x);
      draw(
        'M' +
          pos(0, 0) +
          'Q' +
          pos(0.55, 0.14) +
          ' ' +
          pos(1, 0) +
          'Q' +
          pos(0.55, -0.14) +
          ' ' +
          pos(0, 0) +
          'Z',
        j % 2 ? '#799f79' : '#a7c397',
      );
    }
  } else if (id === 'fireplace') {
    rect(0, 0, 1, 1, p.color);
    rect(0.23, 0.2, 0.54, 0.66, '#627171');
    for (let j = 0; j < p.logs; j++) rect(0.29, 0.25 + (0.54 * j) / p.logs, 0.42, 0.48 / p.logs, '#c7af91');
    if (p.hearth === 'glass') rect(0.23, 0.865, 0.54, 0.03, '#eaf6ff');
  } else {
    rect(0, 0, 1, 1, '#ead3b1');
    for (let j = 0; j < p.tiers; j++) rect(0.04, 0.04 + j * 0.205, 0.92, 0.19, '#fff5de');
    rect(p.side === 'left' ? 0.76 : 0.12, 0.69, 0.14, 0.18, '#8e9b9e');
    rect(p.side === 'left' ? 0.04 : 0.5, 0.93, 0.46, 0.04, p.color);
  }
  return result;
}
