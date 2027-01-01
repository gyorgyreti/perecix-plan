import { resolve } from './catalog.mjs';
// Fractions of the closed envelope. Front is +y. All returned distances are mm.
export function parts(def, input = {}) {
  const p = resolve(def.fields, input),
    { width: w, depth: d, height: h } = p;
  const out = [],
    dark = '#354951',
    trim = '#789297',
    white = '#f7faf4';
  function box(x, y, z, a, b, c, color = p.color, oval = false, opacity = 1) {
    out.push({
      x: x * w,
      y: y * d,
      z: z * h,
      w: a * w,
      d: b * d,
      h: c * h,
      color,
      oval,
      opacity,
      material: p.material,
    });
  }
  const round = (...args) => box(...args, true);
  const repeat = (n, fn) => {
    for (let i = 0; i < n; i++) fn(i / n, 1 / n, i);
  };
  const legs = () => {
    for (const x of [0.05, 0.87]) for (const y of [0.05, 0.87]) box(x, y, 0, 0.08, 0.08, 0.91, dark);
  };
  const id = def.id;
  switch (def.kind) {
    case 'curtain':
      box(0,0,.965,1,1,.035,trim);
      repeat(p.panels,(x,a)=>{const gap=p.open/100;
        box(x+(x<.5?0:gap*a),0,0,a*(1-gap),1,.965);
      });
      break;
    case 'pool':
    case 'rug':
      box(0,0,0,1,1,1,p.color,p.shape==='oval');
      break;
    case 'plant':
      round(.26,.26,0,.48,.48,.32);
      round(0,0,.32,1,1,.68,p.color,.05);
      break;
    case 'fireplace':
    case 'sauna':
      box(0,0,0,1,1,1);
      break;
    case 'case':
    case 'shelf': {
      const n = p.columns ?? Math.ceil(w / 1200);
      box(0, 0, 0, 1, 0.05, 1);
      box(0, 0, 0, 1, 0.94, 0.025);
      box(0, 0, 0.975, 1, 1, 0.025);
      repeat(n, (x, a) => {
        box(x, 0, 0, 0.02 * a, 0.94, 1);
        box(x + 0.98 * a, 0, 0, 0.02 * a, 0.94, 1);
        const split = p.drawers ? (p.doors ? 0.4 : 0.975) : 0.025;
        repeat(p.rows ?? 3, (z, c) => box(x, 0, (z + c) * 0.95, a, 0.94, 0.02));
        repeat(p.drawers, (z, c) => {
          const y = p.open / 140;
          box(x + 0.03 * a, y, z * split + 0.01, 0.94 * a, 0.97, c * split * 0.91, trim);
          box(x + 0.02 * a, y + 0.94, z * split + 0.01, 0.96 * a, 0.04, c * split * 0.92);
          box(x + 0.4 * a, y + 0.98, (z + 0.5 * c) * split, 0.2 * a, 0.02, 0.012, dark);
        });
        repeat(p.doors, (u, b) => {
          box(x + (u + 0.016 * b) * a, 0.94, split, 0.968 * b * a, 0.04, 0.975 - split);
          box(x + (u + 0.45 * b) * a, 0.98, split + 0.2, 0.1 * b * a, 0.02, 0.09, dark);
        });
      });
      break;
    }
    case 'table':
      if (p.legs === 'four' && p.shape === 'rectangle') legs();
      if (p.legs === 'four' && p.shape === 'oval')
        for (const x of [0.2, 0.72]) for (const y of [0.2, 0.72]) box(x, y, 0, 0.08, 0.08, 0.91, dark);
      if (p.legs === 'central') {
        round(0.41, 0.41, 0, 0.18, 0.18, 0.94, dark);
        round(0.2, 0.2, 0, 0.6, 0.6, 0.06, trim);
      }
      box(0, 0, p.legs ? 0.91 : 0, 1, 1, p.legs ? 0.09 : 1, p.color, p.shape === 'oval');
      break;
    case 'chair':
      for (const x of [0.05, 0.87])
        for (const y of [0.05, 0.87]) box(x, y, 0, 0.08, 0.08, p.back === 'none' ? 0.85 : 0.45, dark);
      box(0, 0, p.back === 'none' ? 0.85 : 0.45, 1, 1, p.back === 'none' ? 0.15 : 0.1);
      if (p.back === 'solid') box(0, 0, 0.55, 1, 0.12, 0.45);
      if (p.back === 'slats') repeat(5, (x) => box(x, 0, 0.55, 0.18, 0.1, 0.45));
      if (id === 'armchair' && p.back !== 'none') for (const x of [0, 0.86]) box(x, 0, 0.55, 0.14, 1, 0.25);
      break;
    case 'seat': {
      const a = p.layout === 'straight' ? 1 : 0.55;
      box(0, 0, 0.08, 1, a, 0.28, dark);
      box(0, 0, 0, 1, 0.16, 1);
      repeat(p.seats, (x, b, i) => {
        const extend =
          p.layout === 'L'
            ? p.side === 'left'
              ? i === 0
              : i === p.seats - 1
            : p.layout !== 'straight' && (i === 0 || i === p.seats - 1);
        const end = extend ? 1 : a;
        box(x + 0.008, 0.16, 0.36, b - 0.016, end - 0.16, 0.19);
        box(x + 0.008, 0.14, 0.55, b - 0.016, 0.12, 0.42);
        if (extend) box(x, a, 0.08, b, 1 - a, 0.28, dark);
      });
      for (const x of [0, 0.94]) box(x, 0, 0.27, 0.06, p.layout === 'C' ? 1 : a, 0.48);
      if (p.layout === 'C') for (const x of [0, 0.94]) box(x, 0.16, 0.75, 0.06, 0.84, 0.25);
      break;
    }
    case 'bed': {
      const bunk = p.size === 'bunk';
      box(0, 0, 0, 1, 0.055, 1);
      for (const z of bunk ? [0.12, 0.73] : [0.34]) {
        box(0, 0, z, 1, 1, 0.09);
        box(0.02, 0.06, z + 0.09, 0.96, 0.94, 0.12, white);
        repeat(p.size === 'double' ? 2 : 1, (x, a) => box(x + 0.1 * a, 0.08, z + 0.21, a * 0.8, 0.18, 0.06));
      }
      if (bunk) {
        for (const x of [0, 0.95]) box(x, 0.94, 0, 0.05, 0.06, 1);
        repeat(5, (z) => box(0.68, 0.95, z * 0.88, 0.28, 0.05, 0.03, trim));
        for (const x of [0.67, 0.93]) box(x, 0.95, 0, 0.03, 0.05, 0.9, trim);
      } else box(0, 0.1, 0, 1, 0.9, 0.34, dark);
      break;
    }
    case 'vanity': {
      box(0,0,0,1,.95,.8);
      repeat(p.doors,(x,a)=>{box(x+.012*a,.95,.03,.976*a,.035,.75);box(x+.42*a,.985,.61,.16*a,.015,.045,dark);});
      box(0,0,.8,1,1,.1,white);
      round(.12,.17,.9,.76,.68,.004,trim);
      round(.47,.1,.9,.06,.12,.1,trim);
      box(.47,.18,.98,.06,.23,.02,trim);
      break;
    }
    case 'mirror':
      // Backing, four disjoint frame strips and inset glass, without overlapping front planes.
      box(0,0,0,1,.65,1,p.color);
      box(0,.65,0,1,.35,.025,p.color);
      box(0,.65,.975,1,.35,.025,p.color);
      box(0,.65,.025,.025,.35,.95,p.color);
      box(.975,.65,.025,.025,.35,.95,p.color);
      box(.025,.65,.025,.95,.3,.95,'#b7d0de');
      break;
    case 'corner-bath': {
      // The outside is a quarter-ellipse approximation; actual basin sections are not measured.
      const count=40;
      for(let i=0;i<count;i++){
        const x=i/count,a=1/count,depth=Math.sqrt(1-x*x);
        box(x,0,0,a,depth,.97,white);
        if(x>.07&&depth>.19)box(x,.08,.97,a,Math.max(.01,depth-.16),.03,trim);
        else box(x,0,.97,a,depth,.03,white);
      }
      break;
    }
    case 'shower-niche':
      // Tiled walk-in niche: the room floor remains visible, no separate shower tray.
      // A low-profile linear drain lies flush by the rear wall (local y=0).
      box(0,0,0,1,Math.min(.10,45/d),Math.min(.004,5/h),'#798286');
      repeat(14,(x,a)=>box(x+.22*a,.009,Math.min(.004,5/h),.56*a,Math.min(.055,24/d),.0004,dark));
      box(0,.965,.006,.42,.035,.974,'#a2c6d6',false,.25);
      box(0,.965,.004,.012,.035,.996,trim);
      box(.408,.965,.004,.012,.035,.996,trim);
      box(0,.965,.98,.42,.035,.02,trim);
      break;
    case 'shower-fixture': {
      // Independent wall-mounted mixer, round riser and overhead rain head.
      const chrome=p.color,pipeW=Math.min(.09,20/w),pipeD=Math.min(.08,20/d),thin=Math.min(.033,24/h);
      box(.17,0,.012,.66,.08,.065,chrome);
      box(0,.08,0,1,.20,.07,chrome);
      round(.08,.11,.07,.17,.14,.026,chrome);
      round(.75,.11,.07,.17,.14,.026,chrome);
      round(.5-pipeW/2,.12,.07,pipeW,pipeD,.88,chrome);
      box(.5-pipeW/2,.12,.97,pipeW,.63,.03,chrome);
      round(.5-pipeW/2,.73-pipeD/2,.92,pipeW,pipeD,.05,chrome);
      round(.02,.46,.9,.96,.54,thin,chrome);
      round(.07,.49,.898,.86,.48,.002,'#68767b');
      break;
    }
    case 'basin': {
      const top = p.tap === 'none' ? 1 : p.tap === 'high' ? 0.55 : 0.72;
      repeat(p.bowls ?? 1, (x, a) => {
        const oval = p.shape === 'oval';
        box(x, 0, 0, a, 1, top - 0.004, p.color, oval);
        box(x + 0.06 * a, 0.16, top - 0.004, 0.88 * a, 0.76, 0.002, trim, oval);
        round(x + 0.46 * a, 0.5, top - 0.002, 0.08 * a, 0.08, 0.002, dark);
        if (top < 1) {
          round(x + 0.46 * a, 0.04, top, 0.08 * a, 0.08, 1 - top, trim);
          box(x + 0.47 * a, 0.08, 0.94, 0.06 * a, 0.28, 0.06, trim);
        }
      });
      break;
    }
    case 'tap':
      box(0, 0, 0, 1, 0.28, 0.07, trim);
      round(0.36, 0, 0, 0.28, 0.25, 1);
      box(0.42, 0.1, 0.9, 0.16, 0.9, 0.1);
      repeat(p.controls, (_, b, i) =>
        box((p.side === 'left') === !i ? 0 : 0.5, 0.1, 0.33, 0.5, 0.1, 0.1, trim),
      );
      break;
    case 'wc': {
      const tank = p.mount === 'tank',
        z = tank ? 0.56 : 1;
      if (p.mount === 'floor' || tank) round(0.17, 0.04, 0, 0.66, 0.72, 0.52 * z);
      else box(0.18, 0, 0, 0.64, 0.36, 0.78);
      round(0, tank ? 0.25 : 0, 0.35 * z, 1, tank ? 0.75 : 1, 0.63 * z);
      round(0.12, 0.34, 0.98 * z, 0.76, 0.56, 0.02 * z, trim);
      if (tank) box(0, 0, 0, 1, 0.24, 1);
      break;
    }
    case 'shower':
      box(0, 0, 0, 1, 1, 0.06);
      round(0.44, 0.44, 0.06, 0.12, 0.12, 0.01, dark);
      box(0, 0, 0.06, 1, 0.02, 0.94, trim, false, 0.45);
      repeat(p.screens - 1, (_, b, i) => box(i * 0.98, 0, 0.06, 0.02, 1, 0.94, trim, false, 0.4));
      break;
    case 'rail':
      for (const x of [0, 0.92]) box(x, 0, 0, 0.08, 0.7, 1);
      repeat(p.bars, (z, c) => box(0, 0.65, z, 1, 0.35, c * 0.5));
      break;
    case 'hob':
      box(0, 0, 0, 1, 1, 0.9);
      repeat(p.zones, (_, a, i) => {
        const b = 1 / Math.ceil(p.zones / 2);
        round((Math.floor(i / 2) + 0.1) * b, (i % 2) * 0.5 + 0.05, 0.9, 0.8 * b, 0.4, 0.1, dark);
      });
      break;
    case 'laundry':
      box(0, 0, 0, 1, p.load === 'top' ? 1 : 0.95, p.load === 'top' ? 0.96 : 0.84);
      if (p.load === 'top') box(0.05, 0.07, 0.96, 0.9, 0.86, 0.04, dark);
      else {
        box(0, 0, 0.84, 1, 1, 0.16, trim);
        repeat(24, (_, b, i) => {
          const t = i * b * 2 * Math.PI;
          box(0.46 + 0.33 * Math.cos(t), 0.95, 0.38 + 0.25 * Math.sin(t), 0.08, 0.05, 0.07, dark);
        });
      }
      break;
    case 'appliance':
      if (id === 'coffee') {
        box(0, 0, 0, 1, 0.62, 1);
        box(0, 0.62, 0.68, 1, 0.38, 0.32);
        box(0.04, 0.62, 0, 0.92, 0.38, 0.09, dark);
        repeat(p.sections, (x, a) => {
          round(x + a * 0.35, 0.7, 0.54, 0.3 * a, 0.2, 0.14, trim);
          box(x + a * 0.38, 0.99, 0.8, a * 0.24, 0.01, 0.08, dark);
        });
        break;
      }
      if (id === 'gas-boiler') {
        box(0, 0, 0.15, 1, 1, 0.85);
        box(0.2, 0.99, 0.25, 0.6, 0.01, 0.15, dark);
        repeat(p.sections, (x, a) => round(x + 0.35 * a, 0.4, 0, 0.3 * a, 0.2, 0.15, trim));
        break;
      }
      if (id === 'dishwasher') {
        box(0, 0, 0, 1, 0.95, 1);
        box(0.05, 0.95, 0.8, 0.9, 0.05, 0.16, trim);
        repeat(p.sections, (x, a) => box(0.1 + 0.8 * x, 0.99, 0.86, 0.55 * a, 0.01, 0.04, dark));
        break;
      }
      box(0, 0, 0, 1, 0.88, 1);
      repeat(p.sections, (z, c) => {
        box(0, 0.88, z, 1, 0.08, c * 0.98);
        if (['oven', 'microwave'].includes(id)) box(0.07, 0.96, z + 0.08 * c, 0.86, 0.02, 0.7 * c, dark);
        box(0.12, 0.96, z + 0.82 * c, 0.76, 0.04, 0.08 * c, trim);
      });

      break;
    case 'fan':
      if (id === 'hood') {
        box(0.3, 0, 0.25, 0.4, 0.6, 0.75);
        box(0, 0, 0, 1, 1, 0.25);
        repeat(p.fans, (x, a) => round(x + 0.1 * a, 0.15, 0, 0.8 * a, 0.7, 0.04, dark));
        break;
      }
      if (id === 'fan-coil' && p.mount === 'wall') {
        // High-wall indoor hydronic terminal: compact housing and horizontal outlet.
        box(0,0,0,1,.76,1,p.color);
        box(.02,.76,.32,.96,.20,.63,p.color);
        box(0,.76,0,.035,.24,.32,p.color);
        box(.965,.76,0,.035,.24,.32,p.color);
        box(.035,.76,.02,.93,.12,.27,dark);
        repeat(p.fans,(x,a)=>box(.04+.92*x,.88,.12,.90*a,.10,.045,trim));
        box(.79,.96,.60,.12,.04,.055,'#b3c2c3');
        break;
      }
      if (id === 'air-conditioner') {
        box(0, 0, 0, 1, 0.94, 1);
        repeat(p.fans, (x, a) => {
          box(x + 0.05 * a, 0.94, 0.06, 0.9 * a, 0.04, 0.22, dark);
          box(x + 0.05 * a, 0.98, 0.12, 0.9 * a, 0.02, 0.04, trim);
        });
        break;
      }
      box(0, 0, 0, 1, 0.94, 1);
      repeat(p.fans, (x, a) => {
        box(x + 0.09 * a, 0.94, 0.14, 0.82 * a, 0.03, 0.72, dark);
        repeat(9, (z) => box(x + 0.1 * a, 0.97, 0.15 + z * 0.7, 0.8 * a, 0.03, 0.023, trim));
        box(x + 0.43 * a, 0.97, 0.4, 0.14 * a, 0.03, 0.2);
      });
      break;
    case 'panel': {
      const foot=p.mount==='floor'?.14:0;
      if(foot)for(const x of [.12,.8])box(x,0,0,.08,1,foot,trim);
      repeat(p.panels, (y, b) => {
        box(0, y, foot, 1, b * 0.65, 1-foot);
        repeat(p.fins, (x, a) => box(x, y + b * 0.65, foot, a * 0.6, b * 0.35, 1-foot));
      });
      break;
    }
    case 'pipe':
      if (id === 'buffer-tank') round(0, 0, 0, 1, 0.85, 1);
      else if (id === 'manifold') for (const z of [0.2, 0.7]) box(0, 0, z, 1, 0.8, 0.16);
      else {
        box(0, 0.2, 0.3, 1, 0.5, 0.3, trim);
        round(0.25, 0, 0, 0.5, 0.9, 0.82);
        round(0.2, 0.1, 0.82, 0.6, 0.7, 0.18, id === 'valve' ? dark : trim);
      }
      repeat(p.ports, (x, a) =>
        box(
          x + a * 0.2,
          id === 'buffer-tank' ? 0.4 : 0.51,
          id === 'manifold' ? 0 : 0.32,
          a * 0.6,
          id === 'buffer-tank' ? 0.6 : 0.49,
          id === 'manifold' ? 1 : 0.22,
          dark,
        ),
      );
      break;
    case 'socket':
      if (id === 'distribution-board') {
        box(0, 0, 0, 1, 0.8, 1);
        repeat(p.gangs, (z, c) => {
          box(0.08, 0.8, z + 0.1 * c, 0.84, 0.12, 0.8 * c, trim);
          repeat(8, (x) => box(0.1 + x * 0.8, 0.92, z + 0.3 * c, 0.085, 0.08, 0.42 * c, dark));
        });
        break;
      }
      box(0, 0, 0, 1, 0.78, 1);
      repeat(p.gangs, (x, a) => {
        box(x + 0.1 * a, 0.78, 0.17, 0.8 * a, 0.22, 0.66, trim);
        if (id === 'outlet')
          for (const u of [0.29, 0.61]) box(x + u * a, 0.97, 0.44, 0.1 * a, 0.03, 0.12, dark);
        else box(x + 0.25 * a, 0.98, 0.34, 0.5 * a, 0.02, id === 'switch' ? 0.5 : 0.2, dark);
      });
      break;
    case 'light':
      box(0, 0, 0.6, 1, 1, 0.4, p.color, p.shape === 'oval');
      repeat(p.lamps, (x, a) => round(x + 0.11 * a, 0.31, 0, 0.78 * a, 0.38, 0.6, white));
      break;
    case 'screen':
      if (p.stand === 'desk') {
        box(0.25, 0, 0, 0.5, 1, 0.05, trim);
        box(0.45, 0.3, 0, 0.1, 0.2, 0.3, trim);
      }
      box(0, 0, p.stand === 'desk' ? 0.18 : 0, 1, 0.7, p.stand === 'desk' ? 0.82 : 1);
      box(0.03, 0.7, 0.21, 0.94, 0.3, 0.75, dark);
      break;
    case 'rack':
      box(0, 0, 0, 1, 0.1, 0.14);
      repeat(p.slots, (x, a) => {
        for (const u of [0.25, 0.65]) {
          box(x + u * a, 0, 0, 0.1 * a, 1, 0.1);
          box(x + u * a, 0, 0, 0.1 * a, 0.1, 1);
        }
      });
      break;
    default:
      throw new Error(def.kind);
  }
  if(id==='corner-bath'){
    out[0].outline=[[0,0],...Array.from({length:65},(_,i)=>[w*Math.cos(i*Math.PI/128),d*Math.sin(i*Math.PI/128)])];
  }
  Object.defineProperty(out, "design", {value:{id,p}});
  return out;
}
