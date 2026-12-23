(() => {
  'use strict';

  const pi = Math.PI;
  const tau = pi * 2;
  const castDuration = 850;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const mix = (from, to, amount) => from + (to - from) * amount;
  const easeOut = value => 1 - (1 - value) ** 2;
  const smoothstep = (min, max, value) => {
    const amount = clamp((value - min) / (max - min), 0, 1);
    return amount * amount * (3 - 2 * amount);
  };

  // Coordinates use the source pier artwork, before object-fit crops it.
  const pierAnchor = { x: 0.805, y: 0.639 };
  const poses = {
    idle: { gripX: -0.22, gripY: -0.55 },
    backswing: { gripX: -0.10, gripY: -0.70 },
    casting: { gripX: -0.37, gripY: -0.68 },
    reeling: { gripX: -0.27, gripY: -0.60 }
  };
  const portraitPoses = {
    idle: { stance: .61, gripX: -.285, gripY: -.693 },
    backswing: { stance: .39, gripX: .284, gripY: -.893 },
    casting: { stance: .63, gripX: -.425, gripY: -.800 },
    reeling: { stance: .49, gripX: -.156, gripY: -.753 }
  };

  function loadArt(entries) {
    return Object.fromEntries(Object.entries(entries).flatMap(([name, src]) => {
      if (!src || typeof src !== 'string') return [];
      const image = new Image();
      image.src = src;
      return [[name, image]];
    }));
  }

  function isReady(image) {
    return image?.complete && image.naturalWidth > 0;
  }

  function create({ canvas, scene, image, angler = {}, fish = {}, rods = [], lures = [], art = {}, locations = [], getState }) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return { onEvent() {} };

    const portraits = loadArt(angler);
    const fishArt = loadArt(fish);
    const lureArt = loadArt(Object.fromEntries(lures.map(item => [item.id, art[item.id]?.[0]])));
    const rodsById = Object.fromEntries(rods.map(item => [item.id, item]));
    const places = Object.fromEntries(locations.map(place => [place.id, place]));
    const currentPlace = () => places[getState().locationId] || locations[0] || {
      id: 'cedar-pier', anchor: pierAnchor, landing: { x: .44, y: .705 }, ambientCount: 3,
      ambientFish: ['sardine', 'herring'], fishWeights: { salmon: 1, mackerel: 1 },
    };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0;
    let height = 0;
    let feet = { x: 0, y: 0 };
    let bodyHeight = 0;
    let landing = { x: 0, y: 0 };
    let phaseTime = performance.now();
    let latestFight;
    let finish;
    let rippleStart = -Infinity;
    let fightProgress = 0;
    let lastFrame = 0;
    let swim;
    let crankPhase = 2;
    let pumpPhase = 0;
    let reelAmount = 0;
    let jump;
    const jumpDelay = () => 120000 + Math.random() * 240000;
    let nextJumpAt = performance.now() + jumpDelay();

    function resize() {
      const oldWidth = width;
      const oldHeight = height;
      width = scene.clientWidth;
      height = scene.clientHeight;
      if (swim && oldWidth && oldHeight) {
        swim.x *= width / oldWidth;
        swim.y *= height / oldHeight;
      }
      const density = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      ctx.setTransform(density, 0, 0, density, 0, 0);
      const ratio = image.naturalWidth / image.naturalHeight || 1.5;
      const backgroundWidth = Math.max(width, height * ratio);
      const backgroundHeight = backgroundWidth / ratio;
      const position = getComputedStyle(image).objectPosition.split(' ').map(value => parseFloat(value) / 100);
      const offsetX = (width - backgroundWidth) * (Number.isFinite(position[0]) ? position[0] : .62);
      const offsetY = (height - backgroundHeight) * (Number.isFinite(position[1]) ? position[1] : .30);
      bodyHeight = clamp(backgroundHeight * .295, Math.min(height * .60, 86), height * .54);
      const place = currentPlace();
      feet = {
        x: Math.min(offsetX + backgroundWidth * place.anchor.x, width - bodyHeight * .27),
        y: offsetY + backgroundHeight * place.anchor.y
      };
      landing = { x: width * place.landing.x, y: height * place.landing.y };
    }

    function onEvent(state, event) {
      const now = performance.now();
      if (event === 'location') {
        finish = undefined; latestFight = undefined; swim = undefined;
        rippleStart = -Infinity; jump = undefined; nextJumpAt = now + jumpDelay();
        resize();
      }
      if (event === 'cast') {
        finish = undefined;
        latestFight = undefined;
        rippleStart = -Infinity;
      }
      if (event === 'splash' || event === 'bite' || event === 'hook') rippleStart = now;
      if (event === 'catch' || event === 'miss' || event === 'retrieve') {
        finish = { event, started: now, fight: latestFight };
        rippleStart = now;
      }
      if (event === 'hook') {
        fightProgress = 0;
        swim = { x: landing.x, y: landing.y, vx: -30, vy: 0, heading: pi, clock: 0 };
      }
      if (state.fight) latestFight = { ...state.fight };
      if (['cast', 'splash', 'bite', 'hook', 'catch', 'miss', 'retrieve'].includes(event)) phaseTime = now;
    }

    function ring(x, y, amount, diameter, opacity) {
      if (amount < 0 || amount > 1) return;
      const radius = 3 + amount * diameter;
      ctx.beginPath();
      ctx.ellipse(x, y, radius, radius * .23, 0, 0, tau);
      ctx.strokeStyle = `rgba(242, 234, 195, ${(1 - amount) * opacity})`;
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }

    function drawWater(now) {
      for (let i = 0; i < 13; i++) {
        const x = width * (.065 + ((i * 13) % 37) / 68);
        const y = height * (.55 + ((i * 17) % 31) / 83);
        const light = Math.max(0, Math.sin(now / (1300 + i * 173) + i * 2.1));
        ctx.fillStyle = `rgba(${currentPlace().glintColor || '255, 202, 130'}, ${light ** 4 * .2})`;
        ctx.fillRect(x, y, 4 + light * (7 + i % 4), 1.15);
      }
    }

    function drawSplash(x, y, elapsed, spread) {
      const progress = elapsed / 550;
      if (progress < 0 || progress > 1) return;
      ctx.fillStyle = `rgba(229, 244, 224, ${(1 - progress) * .68})`;
      for (let i = 0; i < 7; i++) {
        const spreadX = (i - 3) * spread * progress * .38;
        const spreadY = Math.sin(progress * pi) * spread * (.44 + (i % 3) * .18);
        ctx.beginPath();
        ctx.arc(x + spreadX, y - spreadY, 1 + (i % 2) * .55, 0, tau);
        ctx.fill();
      }
    }

    function drawBobber({ x, y }, inFlight) {
      ctx.save();
      ctx.translate(x, y);
      if (!inFlight) {
        ctx.fillStyle = '#091d23a0';
        ctx.beginPath();
        ctx.ellipse(1, 3, 5, 1.6, 0, 0, tau);
        ctx.fill();
      }
      ctx.fillStyle = '#f6edce';
      ctx.beginPath();
      ctx.ellipse(0, -3, 3.8, 4.8, 0, 0, tau);
      ctx.fill();
      ctx.fillStyle = '#ea654d';
      ctx.beginPath();
      ctx.ellipse(0, -3, 3.8, 4.8, 0, pi, tau);
      ctx.fill();
      ctx.fillRect(-.65, -11, 1.3, 4);
      ctx.restore();
    }

    function line(start, end, slack) {
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.quadraticCurveTo(mix(start.x, end.x, .51), mix(start.y, end.y, .51) + slack, end.x, end.y);
      ctx.lineWidth = .85;
      ctx.strokeStyle = '#fff2d6c9';
      ctx.stroke();
    }

    function reelGeometry(grip, crank) {
      const radius = Math.max(1.6, bodyHeight * .024);
      const center = { x: grip.x + bodyHeight * .016, y: grip.y + bodyHeight * .036 };
      return {
        center, radius,
        knob: { x: center.x + Math.cos(crank) * radius * 1.3, y: center.y + Math.sin(crank) * radius },
      };
    }

    function rod(grip, length, angle, bend, crank, model) {
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      const last = { x: grip.x + dx * length + Math.abs(dy) * bend * .42, y: grip.y + dy * length + bend };
      const mid = { x: grip.x + dx * length * .56, y: grip.y + dy * length * .56 - bend * .29 };
      const paint = ctx.createLinearGradient(grip.x, grip.y, last.x, last.y);
      paint.addColorStop(0, '#302d23');
      paint.addColorStop(.31, model?.color || '#936345');
      paint.addColorStop(.88, model?.color || '#cebca2');
      paint.addColorStop(1, '#ebd4a9');
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.05, bodyHeight * (.009 + (model?.tier || 1) * .0015));
      ctx.strokeStyle = paint;
      ctx.beginPath();
      ctx.moveTo(grip.x - dx * length * .10, grip.y - dy * length * .10);
      ctx.lineTo(grip.x, grip.y);
      ctx.quadraticCurveTo(mid.x, mid.y, last.x, last.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(grip.x - dx * length * .10, grip.y - dy * length * .10);
      ctx.lineTo(grip.x + dx * length * .12, grip.y + dy * length * .12);
      ctx.strokeStyle = (model?.tier || 1) <= 2 ? '#b59166' : '#344346';
      ctx.lineWidth = Math.max(2.2, bodyHeight * .022);
      ctx.stroke();
      for (const amount of [.35, .57, .78]) {
        const x = mix(grip.x, last.x, amount), y = mix(grip.y, last.y, amount) - bend * Math.sin(amount * pi) * .3;
        ctx.beginPath(); ctx.ellipse(x, y, bodyHeight * .012, bodyHeight * .017, angle, 0, tau);
        ctx.strokeStyle = '#d4d9cc'; ctx.lineWidth = .7; ctx.stroke();
      }
      const { center, radius: reelSize, knob } = reelGeometry(grip, crank);
      const reelX = center.x;
      const reelY = center.y;
      ctx.beginPath();
      ctx.moveTo(grip.x, grip.y);
      ctx.lineTo(reelX, reelY);
      ctx.strokeStyle = '#a69d83';
      ctx.lineWidth = Math.max(.8, bodyHeight * .008);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(reelX, reelY, reelSize, 0, tau);
      ctx.fillStyle = '#35403a';
      ctx.strokeStyle = model?.color || '#d4af7c';
      ctx.lineWidth = .66;
      ctx.fill();
      ctx.stroke();
      if (Number.isFinite(crank)) {
        const handleX = knob.x;
        const handleY = knob.y;
        ctx.beginPath();
        ctx.moveTo(reelX, reelY);
        ctx.lineTo(handleX, handleY);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(handleX, handleY, reelSize * .36, 0, tau);
        ctx.fill();
      }
      return last;
    }

    function drawLure(id, spot, angle = 0, submerged = false) {
      const artwork = lureArt[id];
      if (!isReady(artwork)) return;
      const size = clamp(bodyHeight * .15, 16, 27);
      ctx.save(); ctx.translate(spot.x, spot.y); ctx.rotate(angle);
      ctx.globalAlpha = submerged ? .75 : 1;
      const scale = size / Math.max(artwork.naturalWidth, artwork.naturalHeight);
      ctx.drawImage(artwork, -artwork.naturalWidth * scale / 2, -artwork.naturalHeight * scale / 2,
        artwork.naturalWidth * scale, artwork.naturalHeight * scale);
      ctx.restore();
    }

    function drawFallback(poseName, grip, rig) {
      ctx.save();
      ctx.translate(feet.x, feet.y);
      const scale = bodyHeight / 112;
      ctx.scale(scale, scale);
      ctx.lineJoin = 'round';
      const fill = (path, color) => {
        ctx.fillStyle = color;
        ctx.fill(new Path2D(path));
      };
      const lean = poseName === 'backswing' ? 5 : poseName === 'casting' ? -6 : -2;
      fill('M-10 -58Q3 -57 14 -56L12 -28 17 -8 12 -3 2 -7 -4 -29 -7 -42 -10 -22 -12 -3 -20 -3 -21 -7 -18 -33 -18 -53Z', '#252e30');
      fill('M-9 -52L-15 -28 -15 -10 -19 -7 -20 -15 -17 -41Z M3 -49L9 -31 14 -10 10 -7 5 -19 0 -43Z', '#384246');
      fill('M-13 -6L-14 1 -28 1Q-33 0-27 -4L-21 -7Z M12 -7L17 0 0 0Q-4 -1 2 -6Z', '#231f1c');
      ctx.translate(lean, 0);
      fill('M-13 -89Q-1 -97 9 -85L17 -58Q17 -52 10 -50L-20 -50Q-24 -53-21 -62L-23 -77Z', '#514634');
      fill('M-13 -86Q-7 -91 4 -85L9 -68 7 -55 -13 -54 -18 -63 -20 -76Z', '#6b5b40');
      fill('M-20 -71L-10 -68 -10 -60 -19 -61Z M-1 -70L8 -71 9 -62 1 -61Z', '#7b6648');
      fill('M-13 -89L-10 -96 3 -97 8 -89 2 -86 -4 -90Z', '#313731');
      fill('M-17 -98Q-14 -110 -3 -108 5 -105 5 -98L1 -90 -7 -89 -13 -94 -16 -93 -19 -97Z', '#c0946c');
      fill('M-16 -96L-11 -98 -7 -92 -12 -93Z M1 -103L4 -98 1 -93 -3 -92 -2 -96Z', '#836348');
      fill('M-20 -103Q-19 -111-10 -112 0 -112 5 -104L5 -101 -17 -101 -25 -98 -30 -100Z', '#293b38');
      fill('M-18 -106Q-15 -110-9 -110L0 -107 -4 -103 -14 -103Z', '#50605a');
      const handX = (grip.x - feet.x) / scale - lean;
      const handY = (grip.y - feet.y) / scale;
      ctx.lineCap = 'round';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#4c4a39';
      ctx.beginPath();
      ctx.moveTo(-2, -78);
      ctx.quadraticCurveTo(-16, -69, handX + 2, handY + 1);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#72644a';
      ctx.beginPath();
      ctx.moveTo(-3, -82);
      ctx.quadraticCurveTo(-10, -77, handX + 4, handY - 2);
      ctx.stroke();
      ctx.fillStyle = '#c18e62';
      ctx.beginPath();
      ctx.ellipse(handX, handY, 3.9, 2.7, -.5, 0, tau);
      ctx.fill();
      if (rig) {
        const x = (rig.knob.x - feet.x) / scale - lean;
        const y = (rig.knob.y - feet.y) / scale;
        ctx.strokeStyle = '#4c4a39';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(3, -77);
        ctx.quadraticCurveTo(4, -57, x + 3, y + 2);
        ctx.stroke();
        ctx.strokeStyle = '#786b51';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#c18e62';
        ctx.beginPath();
        ctx.ellipse(x, y, 3.4, 2.7, Math.sin(crankPhase) * .3, 0, tau);
        ctx.fill();
      }
      ctx.restore();
    }

    function reelingRig(portrait, pose, angle, still) {
      const scale = bodyHeight / portrait.naturalHeight;
      const origin = { x: feet.x - portrait.naturalWidth * pose.stance * scale, y: feet.y - bodyHeight };
      const support = { x: portrait.naturalWidth * pose.stance + portrait.naturalHeight * pose.gripX, y: portrait.naturalHeight * (1 + pose.gripY) };
      const pump = still ? 0 : Math.sin(pumpPhase) * reelAmount;
      const holding = { x: support.x + pump * 3, y: support.y - pump * 5 - reelAmount * 2 };
      const grip = { x: origin.x + holding.x * scale, y: origin.y + holding.y * scale };
      const crank = still ? 2 : crankPhase;
      const { knob } = reelGeometry(grip, crank);
      return {
        grip, knob, crank, origin, scale, still,
        holdDelta: { x: holding.x - support.x, y: holding.y - support.y },
        windDelta: { x: (knob.x - origin.x) / scale - 22, y: (knob.y - origin.y) / scale - 98 },
      };
    }

    function drawReelingPortrait(portrait, rig) {
      // Deform the existing sleeve and hand artwork as one continuous mesh.
      // This keeps both arms connected to the coat without duplicate hands.
      const scaleX = portrait.naturalWidth / 144;
      const scaleY = portrait.naturalHeight / 320;
      const xs = [0, 8, 16, 24, 32, 44, 58, 74, 94].map(value => value * scaleX);
      const ys = [54, 64, 74, 81, 88, 94, 105, 116, 132].map(value => value * scaleY);
      const deform = (x, y) => {
        const reach = 1 - smoothstep(32, 94, x / scaleX);
        const hold = reach * smoothstep(54, 74, y / scaleY) * (1 - smoothstep(81, 94, y / scaleY));
        const wind = reach * smoothstep(81, 94, y / scaleY) * (1 - smoothstep(105, 132, y / scaleY));
        return { x: x + rig.holdDelta.x * hold + rig.windDelta.x * wind,
          y: y + rig.holdDelta.y * hold + rig.windDelta.y * wind };
      };
      const triangle = (source, target, x, y, w, h) => {
        const [s0, s1, s2] = source;
        const [p0, p1, p2] = target;
        const determinant = (s1.x - s0.x) * (s2.y - s0.y) - (s2.x - s0.x) * (s1.y - s0.y);
        const a = ((p1.x - p0.x) * (s2.y - s0.y) - (p2.x - p0.x) * (s1.y - s0.y)) / determinant;
        const b = ((p1.y - p0.y) * (s2.y - s0.y) - (p2.y - p0.y) * (s1.y - s0.y)) / determinant;
        const c = ((p2.x - p0.x) * (s1.x - s0.x) - (p1.x - p0.x) * (s2.x - s0.x)) / determinant;
        const d = ((p2.y - p0.y) * (s1.x - s0.x) - (p1.y - p0.y) * (s2.x - s0.x)) / determinant;
        ctx.save();
        ctx.beginPath();
        // A tiny overlap avoids hairline cracks between antialiased triangles.
        const center = { x: (p0.x + p1.x + p2.x) / 3, y: (p0.y + p1.y + p2.y) / 3 };
        const points = target.map(point => {
          const distance = Math.hypot(point.x - center.x, point.y - center.y) || 1;
          return { x: point.x + (point.x - center.x) / distance * .45, y: point.y + (point.y - center.y) / distance * .45 };
        });
        ctx.moveTo(points[0].x, points[0].y);
        ctx.lineTo(points[1].x, points[1].y);
        ctx.lineTo(points[2].x, points[2].y);
        ctx.closePath();
        ctx.clip();
        ctx.transform(a, b, c, d, p0.x - a * s0.x - c * s0.y, p0.y - b * s0.x - d * s0.y);
        ctx.drawImage(portrait, x, y, w, h, x, y, w, h);
        ctx.restore();
      };
      ctx.save();
      ctx.translate(rig.origin.x, rig.origin.y);
      ctx.scale(rig.scale, rig.scale);
      const top = ys[0], bottom = ys[ys.length - 1], right = xs[xs.length - 1];
      ctx.drawImage(portrait, 0, 0, portrait.naturalWidth, top, 0, 0, portrait.naturalWidth, top);
      ctx.drawImage(portrait, 0, bottom, portrait.naturalWidth, portrait.naturalHeight - bottom,
        0, bottom, portrait.naturalWidth, portrait.naturalHeight - bottom);
      ctx.drawImage(portrait, right, top, portrait.naturalWidth - right, bottom - top,
        right, top, portrait.naturalWidth - right, bottom - top);
      const grid = ys.map(y => xs.map(x => deform(x, y)));
      for (let row = 0; row < ys.length - 1; row++) {
        for (let col = 0; col < xs.length - 1; col++) {
          const x = xs[col], y = ys[row], w = xs[col + 1] - x, h = ys[row + 1] - y;
          const tl = { x, y }, tr = { x: x + w, y }, bl = { x, y: y + h }, br = { x: x + w, y: y + h };
          triangle([tl, tr, bl], [grid[row][col], grid[row][col + 1], grid[row + 1][col]], x, y, w, h);
          triangle([br, bl, tr], [grid[row + 1][col + 1], grid[row + 1][col], grid[row][col + 1]], x, y, w, h);
        }
      }
      ctx.restore();
    }

    function drawAngler(poseName, grip, rig) {
      ctx.save();
      ctx.fillStyle = '#1620216a';
      ctx.beginPath();
      ctx.ellipse(feet.x - bodyHeight * .04, feet.y, bodyHeight * .27, bodyHeight * .045, -.07, 0, tau);
      ctx.fill();
      const portrait = portraits[poseName];
      if (isReady(portrait)) {
        if (rig && !rig.still) drawReelingPortrait(portrait, rig);
        else {
          const portraitWidth = portrait.naturalWidth / portrait.naturalHeight * bodyHeight;
          ctx.translate(feet.x, feet.y);
          ctx.drawImage(portrait, -portraitWidth * portraitPoses[poseName].stance, -bodyHeight, portraitWidth, bodyHeight);
        }
      } else {
        drawFallback(poseName, grip, rig);
      }
      ctx.restore();
    }

    function drawFish(id, spot, size, heading, submerged, beat, opacity = 1, still = false) {
      const fishImage = fishArt[id];
      // The artwork faces left. Project a turning fish through a narrow profile
      // rather than flipping a rigid sprite when its direction changes.
      const facing = Math.cos(heading);
      const tilt = Math.sin(heading) * .24;
      ctx.save();
      ctx.translate(spot.x, spot.y);
      ctx.rotate(tilt);
      ctx.scale(-facing, .78 + Math.abs(facing) * .22);
      ctx.globalAlpha = opacity * (submerged ? .70 : 1);
      if (isReady(fishImage)) {
        const fishHeight = Math.max(8, (fishImage.naturalHeight / fishImage.naturalWidth) * size);
        // A travelling body wave grows toward the tail. Keep the head steady
        // so the fishing line stays attached to the mouth while it swims.
        const strips = still ? 1 : 24;
        for (let i = 0; i < strips; i++) {
          const along = i / strips;
          const flex = Math.max(0, (along - .18) / .82);
          const wave = still ? 0 : Math.sin(beat - along * 5.4) * size * .075 * flex * flex;
          const sourceX = fishImage.naturalWidth * along;
          const sourceWidth = Math.min(fishImage.naturalWidth - sourceX, fishImage.naturalWidth / strips + 1);
          ctx.drawImage(fishImage, sourceX, 0, sourceWidth, fishImage.naturalHeight,
            -size / 2 + size * along, -fishHeight * .52 + wave,
            sourceWidth / fishImage.naturalWidth * size, fishHeight);
        }
      } else {
        ctx.scale(size / 96, size / 96);
        const color = ctx.createLinearGradient(0, -13, 0, 11);
        color.addColorStop(0, '#27474a');
        color.addColorStop(.48, '#80a7a4');
        color.addColorStop(1, '#c3cdbf');
        ctx.fillStyle = color;
        ctx.fill(new Path2D('M-48 1Q-34-12-10-12L4-18 17-11Q30-8 35-2L48-11 45 0 48 11 35 3Q19 11 1 11L-8 16-14 9Q-41 8-48 1Z'));
        ctx.fillStyle = '#1f3535';
        ctx.beginPath();
        ctx.arc(-36, -2, 1.8, 0, tau);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawShoal(now, still) {
      // Quiet silhouettes live below the surface, well clear of the pier.
      const place = currentPlace();
      for (let i = 0; i < place.ambientCount; i++) {
        const time = still ? i * 2 : now / 1000 * .22 + i * 2.1;
        const x = width * (.28 + Math.sin(time) * .16);
        const y = height * (.83 + Math.sin(time * 1.8 + i) * .035);
        const heading = Math.atan2(Math.cos(time * 1.8 + i) * .25, Math.cos(time));
        drawFish(place.ambientFish[i % place.ambientFish.length], { x, y }, clamp(width * .046, 19, 40),
          heading, true, still ? 0 : now / 170 + i * 3, .22, still);
      }
    }

    function drawRareJump(now, still, state) {
      if (still) { jump = undefined; nextJumpAt = Math.max(nextJumpAt, now + 120000); return; }
      if (!jump && now >= nextJumpAt) {
        if (state.phase !== 'ready' && state.phase !== 'waiting') { nextJumpAt = now + 20000; return; }
        const candidates = (currentPlace().jumpFish || ['salmon', 'mackerel', 'garfish', 'mahi-mahi', 'sea-bass']).filter(id => currentPlace().fishWeights[id] > 0);
        if (!candidates.length) { nextJumpAt = now + jumpDelay(); return; }
        jump = { started: now, x: width * (.14 + Math.random() * .23), y: height * .67,
          distance: width * .12, fishId: candidates[Math.floor(Math.random() * candidates.length)], size: clamp(width * .065, 27, 62) };
        nextJumpAt = now + jumpDelay();
      }
      if (!jump) return;
      const elapsed = now - jump.started, progress = clamp(elapsed / 1150, 0, 1);
      const x = jump.x + progress * jump.distance;
      drawSplash(jump.x, jump.y, elapsed, jump.size * .5);
      ring(jump.x, jump.y, elapsed / 1100, jump.size * .65, .55);
      if (elapsed <= 1150) {
        ctx.save(); ctx.translate(x, jump.y - Math.sin(progress * pi) * height * .17);
        ctx.rotate(-.72 * Math.cos(progress * pi));
        drawFish(jump.fishId, { x: 0, y: 0 }, jump.size, 0, false, elapsed / 70, 1);
        ctx.restore();
      } else {
        drawSplash(x, jump.y, elapsed - 1150, jump.size * .8);
        ring(x, jump.y, (elapsed - 1150) / 650, jump.size * .85, .65);
        if (elapsed > 1800) jump = undefined;
      }
    }

    function fightDraw(now, fight, tip, still, elapsed, landed, dt) {
      const sizeRatio = { sardine: .70, herring: .76, mackerel: .89, marlin: 1.16, swordfish: 1.13, 'blue-shark': 1.17 };
      const baseSize = clamp(width * .12, 43, 115) * (sizeRatio[fight.fishId] || 1);
      const target = Math.min(width * .70, feet.x - bodyHeight * .46);
      if (!swim) swim = { x: landing.x, y: landing.y, vx: 0, vy: 0, heading: 0, clock: 0 };
      if (!still) swim.clock += dt * (fight.surge ? 1.65 : fight.surgeSoon ? .75 : 1);
      const clock = swim.clock;
      const radius = baseSize * (fight.surge ? .85 : .48) * (1 - fightProgress * .35);
      const centerX = mix(landing.x, target, landed ? 1 : fightProgress);
      const desiredX = clamp(centerX + (still || landed ? 0 : Math.sin(clock * 1.35) * radius),
        baseSize * .65, Math.max(baseSize * .65, target));
      const desiredY = landing.y + fightProgress * height * .045
        + (still || landed ? 0 : Math.sin(clock * 2.1) * height * .037);
      if (still) {
        swim.x = desiredX; swim.y = desiredY; swim.heading = 0;
      } else {
        // Inertia and limited turning speed make runs and circles continuous.
        const response = 1 - Math.exp(-dt * (landed ? 10 : 4));
        swim.vx = mix(swim.vx, (desiredX - swim.x) * 3.2, response);
        swim.vy = mix(swim.vy, (desiredY - swim.y) * 3.2, response);
        swim.x += swim.vx * dt;
        swim.y += swim.vy * dt;
        if (Math.hypot(swim.vx, swim.vy) > 3) {
          const heading = Math.atan2(swim.vy * .65, swim.vx);
          const turn = Math.atan2(Math.sin(heading - swim.heading), Math.cos(heading - swim.heading));
          swim.heading += clamp(turn, -dt * 3.5, dt * 3.5);
        }
      }
      const depth = landed ? 0 : .5 + .5 * Math.sin(clock * .85 + .6);
      const size = baseSize * (1 - depth * .13);
      const catchHop = landed ? Math.sin(clamp((now - finish.started) / 550, 0, 1) * pi) * bodyHeight * .38 : 0;
      const fishSpot = { x: swim.x, y: swim.y + depth * 7 - catchHop };
      const tilt = Math.sin(swim.heading) * .24;
      const headOffset = Math.cos(swim.heading) * size * .43;
      const head = { x: fishSpot.x + headOffset * Math.cos(tilt), y: fishSpot.y + headOffset * Math.sin(tilt) };
      line(tip, head, mix(16, 1, fight.tension));
      drawLure(getState().lureId, head, tilt, true);
      // A soft shadow, drifting wake, and occasional surface roll anchor the
      // fish in the water instead of making it look pasted over the scene.
      ctx.save();
      ctx.fillStyle = `rgba(5, 29, 32, ${landed ? .08 : .12 + depth * .10})`;
      ctx.beginPath();
      ctx.ellipse(swim.x + 3, swim.y + 11, size * .45, size * .09, tilt, 0, tau);
      ctx.fill();
      ctx.restore();
      const visibility = landed ? 1 - clamp((now - finish.started - 340) / 260, 0, 1) : .92 - depth * .30;
      drawFish(fight.fishId, fishSpot, size, swim.heading, !landed, clock * 12, visibility, still);
      if (!still) {
        const tailX = swim.x - Math.cos(swim.heading) * size * .42;
        ring(tailX, swim.y, (elapsed % 940) / 940, size * .45, (1 - depth * .6) * .42);
        ring(tailX - swim.vx * .12, swim.y + 2, (elapsed % 1370) / 1370, size * .60, .20);
        if (fight.surge && depth < .25) drawSplash(swim.x, swim.y, (clock * 850) % 1100, size * .17);
      }
    }

    function render(now) {
      requestAnimationFrame(render);
      if (!width || document.hidden) return;
      ctx.clearRect(0, 0, width, height);
      const state = getState();
      const still = reduced.matches;
      if (now - lastFrame > 3000) { jump = undefined; nextJumpAt = now + jumpDelay(); }
      const elapsed = Math.max(0, now - phaseTime);
      const isCasting = state.phase === 'casting';
      const inWater = state.phase === 'waiting' || state.phase === 'biting';
      const justLanded = finish?.event === 'catch' && now - finish.started < 600 && !still;
      const retrieving = finish?.event === 'retrieve' && now - finish.started < 850 && !still;
      const fight = state.fight || (justLanded ? finish.fight : null);
      const reel = fight?.reeling || justLanded || retrieving;
      const castProgress = still ? 1 : clamp(elapsed / castDuration, 0, 1);
      if (!still) drawWater(now);
      const step = Math.min(1, (now - lastFrame) / 85);
      const dt = Math.max(0, Math.min(.05, (now - lastFrame) / 1000));
      reelAmount = still ? 0 : mix(reelAmount, reel ? 1 : 0, 1 - Math.exp(-dt * 12));
      if (reel && !still) crankPhase = (crankPhase + dt * 9.5) % tau;
      pumpPhase = (pumpPhase + dt * 2.8 * reelAmount) % tau;
      const lean = still ? 0 : Math.sin(pumpPhase) * reelAmount;
      if (fight) fightProgress = mix(fightProgress, justLanded ? 1 : fight.progress, still ? 1 : step);
      lastFrame = now;
      drawShoal(now, still);
      drawRareJump(now, still, state);

      let poseName = 'idle';
      let angle = -127;
      let bend = bodyHeight * .022;
      if (isCasting) {
        poseName = castProgress < .31 ? 'backswing' : 'casting';
        angle = castProgress < .31 ? mix(-127, -65, easeOut(castProgress / .31)) : mix(-65, -160, easeOut((castProgress - .31) / .31));
      } else if (inWater || retrieving) {
        poseName = 'reeling';
        angle = -155 + (state.phase === 'biting' ? 4 * Math.sin(elapsed / 62) : 0);
      } else if (fight) {
        poseName = 'reeling';
        angle = -152 + lean * 2.0 + (fight.surge ? 4 : 0);
        bend = bodyHeight * mix(.03, .17, fight.tension);
      }
      const pose = isReady(portraits[poseName]) ? portraitPoses[poseName] : poses[poseName];
      const rig = poseName === 'reeling' && isReady(portraits.reeling)
        ? reelingRig(portraits.reeling, pose, angle, still) : null;
      const grip = rig?.grip || { x: feet.x + bodyHeight * pose.gripX + lean * 1.5, y: feet.y + bodyHeight * pose.gripY - lean * 2 };
      const crank = rig?.crank ?? (still ? 2 : crankPhase);
      const rodModel = rodsById[state.rodId];
      const tip = rod(grip, bodyHeight * (.65 + (rodModel?.tier || 1) * .02), angle * pi / 180, bend, crank, rodModel);
      const handRig = rig || (poseName === 'reeling' ? { knob: reelGeometry(grip, crank).knob } : null);
      if (fight) {
        fightDraw(now, fight, tip, still, elapsed, justLanded, dt);
      } else if (inWater || retrieving || (isCasting && castProgress >= .32)) {
        let bob = { x: landing.x, y: landing.y };
        if (isCasting) {
          const flight = clamp((castProgress - .32) / .68, 0, 1);
          bob = { x: mix(tip.x, landing.x, flight), y: mix(tip.y, landing.y, flight) - Math.sin(flight * pi) * height * .23 };
        } else if (retrieving) {
          const progress = easeOut(clamp((now - finish.started) / 850, 0, 1));
          bob = { x: mix(landing.x, tip.x, progress), y: mix(landing.y, tip.y + 12, progress) };
        } else if (!still) {
          const bite = state.phase === 'biting';
          bob = { x: landing.x + Math.sin(elapsed / (bite ? 42 : 557)) * 1.8, y: landing.y + Math.sin(elapsed / (bite ? 56 : 460)) * (bite ? 3.6 : 1.6) };
          ring(bob.x, bob.y, (elapsed % (bite ? 460 : 1400)) / (bite ? 460 : 1400), bite ? 29 : 14, bite ? .72 : .34);
        }
        line(tip, { x: bob.x, y: bob.y - 7 }, isCasting ? 7 : 20);
        drawBobber(bob, isCasting);
        drawLure(state.lureId, { x: bob.x + 2, y: bob.y + (isCasting ? 5 : 12) }, still ? 0 : Math.sin(elapsed / 380) * .16, !isCasting);
      } else {
        const hanging = { x: tip.x + 3, y: tip.y + 21 };
        line(tip, hanging, 3);
        drawLure(state.lureId, hanging, 0, false);
      }
      if (!still && Number.isFinite(rippleStart) && now - rippleStart < 720) {
        drawSplash(landing.x, landing.y, now - rippleStart, 20);
        ring(landing.x, landing.y, (now - rippleStart) / 720, 32, .66);
      }
      drawAngler(poseName, grip, handRig);
    }

    resize();
    new ResizeObserver(resize).observe(scene);
    image.addEventListener('load', resize);
    requestAnimationFrame(render);
    return { onEvent };
  }

  window.PierScene = { create };
})();
