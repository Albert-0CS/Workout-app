(() => {
  const front = 'Front';
  const frontQuarter = 'Front left';
  const side = 'Left side';
  const rearQuarter = 'Rear left';
  const rear = 'Back';
  const frames = [
    [rear, rear, 'deadlift-rotation-rear.webp'],
    [rearQuarter, rearQuarter, 'deadlift-rotation-rear-quarter.webp'],
    [side, side, 'deadlift-rotation-side.webp'],
    [frontQuarter, frontQuarter, 'deadlift-rotation-front-quarter.webp'],
    [front, front, 'anatomy-model-front.webp'],
    ['Front right', frontQuarter, 'deadlift-rotation-front-quarter.webp', true],
    ['Right side', side, 'deadlift-rotation-side.webp', true],
    ['Rear right', rearQuarter, 'deadlift-rotation-rear-quarter.webp', true],
  ];

  // Each region follows the visible anatomy of the shared turntable image at
  // that angle. Coordinates are center x and y, then x and y radii, in percent.
  const pair = (x, y, rx, ry) => [[x, y, rx, ry], [100 - x, y, rx, ry]];
  const atlas = {
    'Upper Chest': ['Helps bring the upper arm forward and across the chest.', {
      [front]: pair(40, 20.4, 8.5, 2.5), [frontQuarter]: [[41, 19.6, 6, 2.4], [53, 20.4, 6, 2.6]],
      [side]: [[41.8, 19.8, 2, 1.8]],
    }],
    Chest: ['Draws the upper arm across the chest.', {
      [front]: pair(40, 22.5, 8.8, 4.2), [frontQuarter]: [[41, 22, 6, 3.8], [53, 22.2, 6.9, 4.1]],
      [side]: [[41, 22.6, 2.4, 2.6]],
    }],
    'Front Delts': ['Help raise the arm forward and assist pressing.', {
      [front]: pair(29.5, 20.7, 4, 4.5), [frontQuarter]: [[32.8, 21, 3.3, 3.8], [61.5, 20.1, 4, 4.1]],
      [side]: [[45.6, 19.8, 3.2, 3.6]],
    }],
    'Side Delts': ['Raise the upper arm out to the side.', {
      [front]: pair(24.9, 21.3, 3.1, 4), [frontQuarter]: [[68.1, 21.3, 4, 4.2]],
      [side]: [[51.8, 19.9, 3.8, 4.2]], [rearQuarter]: [[30.9, 21.3, 3.5, 4.2], [72.3, 21.4, 2.2, 3.7]],
      [rear]: pair(25, 21.2, 2.6, 3.8),
    }],
    'Rear Delts': ['Help draw the upper arm back or out to the side.', {
      [side]: [[57.8, 20.3, 2.8, 4]], [rearQuarter]: [[35.5, 21, 4.6, 3.9], [69, 21, 3.9, 3.6]],
      [rear]: pair(28.2, 21.2, 5.2, 3.8),
    }],
    Biceps: ['Bend the elbow.', {
      [front]: pair(23.5, 28.5, 3.9, 4), [frontQuarter]: [[27, 28.4, 2.6, 3.2], [69, 28.8, 3.4, 4.2]],
      [side]: [[47.4, 28.8, 2.8, 4.2]],
    }],
    Triceps: ['Straighten the elbow.', {
      [side]: [[55.9, 28.2, 3.7, 5.2]], [frontQuarter]: [[74.8, 29.6, 3, 4.7]],
      [rearQuarter]: [[28.4, 28.2, 4.2, 5], [73, 28.4, 3.3, 4.5]], [rear]: pair(23.2, 28.5, 4, 5.3),
    }],
    Forearms: ['Help control the wrist and maintain your grip.', {
      [front]: pair(17.2, 39.8, 3.3, 6.1), [frontQuarter]: [[21.2, 39.3, 3.2, 5.9], [74, 40.4, 3.9, 6]],
      [side]: [[46.5, 39.1, 3.9, 5.5]], [rearQuarter]: [[20.6, 39.8, 3.4, 5.5], [77.6, 40.7, 2.7, 5.8]],
      [rear]: pair(16.8, 39.7, 3.4, 6.1),
    }],
    Lats: ['Help draw the upper arm down and back toward the torso.', {
      // No side region: from the side the lat is hidden behind the upper arm.
      [frontQuarter]: [[59, 29, 2.6, 4]],
      [rearQuarter]: [[42.3, 29.1, 5, 5.1], [61.5, 29.4, 4.2, 5.4]], [rear]: pair(37.5, 30.2, 4.3, 6.1),
    }],
    Traps: ['Help position and draw back the shoulder blades.', {
      [rearQuarter]: [[49.8, 17.4, 8, 4.5]], [rear]: [[50, 17.8, 12.1, 5.5]],
    }],
    'Upper Traps': ['Lift the shoulder blades during a shrug.', {
      [front]: pair(38, 16.5, 3.5, 1.5), [frontQuarter]: [[56, 15.1, 5, 2.2]], [side]: [[56.3, 15.5, 2.2, 2.8]],
      [rearQuarter]: [[48.2, 15.2, 9.5, 3]], [rear]: pair(43, 15.5, 5.8, 2.8),
    }],
    'Lower Traps': ['Draw the shoulder blades down and help lift the arm overhead.', {
      [rearQuarter]: [[51.5, 28, 3.2, 3], [56, 28, 2, 2.8]], [rear]: pair(46, 27, 3.5, 4),
    }],
    Rhomboids: ['Draw the shoulder blades toward the spine.', {
      [rearQuarter]: [[50.6, 23.6, 5.2, 3.2], [57, 23.7, 3.1, 3.1]], [rear]: pair(45.5, 24.3, 3.8, 3.2),
    }],
    'Erector spinae': ['Helps keep your spine steady during the exercise.', {
      [side]: [[59.7, 34.6, 1.1, 4.8]], [rearQuarter]: [[53.5, 34.6, 4.8, 7.1]],
      [rear]: pair(46.2, 34.9, 2.7, 7.2),
    }],
    Abs: ['Flex the trunk and bring the ribs toward the pelvis.', {
      [front]: [[50, 34.2, 8.8, 7.6]], [frontQuarter]: [[43.2, 34.1, 8.2, 7.4]],
      [side]: [[38.8, 34.4, 2, 6.1]],
    }],
    Obliques: ['Help rotate the trunk and control the return.', {
      [front]: pair(37.4, 36.1, 3.5, 6.4), [frontQuarter]: [[54.8, 35.7, 4, 7.1]],
      [side]: [[42.3, 35.5, 2.2, 5.8]],
    }],
    Abductors: ['Move the thigh out to the side at the hip.', {
      [front]: pair(34.7, 43.2, 3, 3.1), [frontQuarter]: [[62.5, 44.8, 3.9, 3.7]], [side]: [[58.1, 42.6, 3.6, 3.1]],
      [rearQuarter]: [[35.8, 44.4, 3.8, 3.7], [65, 43.5, 2.6, 2.8]], [rear]: pair(35.6, 44, 3.6, 3.3),
    }],
    Adductors: ['Draw the thigh toward the center of the body.', {
      [front]: pair(44, 52.8, 3.3, 6.9), [frontQuarter]: [[44, 53.2, 3.3, 5.6]],
    }],
    'Hip Flexors': ['Lift the thigh toward the trunk. Several of these muscles lie deep at the front of the hip.', {
      [front]: pair(42.2, 45.7, 3.2, 3.1), [frontQuarter]: [[36.5, 45.1, 3.3, 3.1], [55.2, 45.6, 3.1, 2.9]],
      [side]: [[40.9, 44.5, 2.6, 3.1]],
    }],
    Quads: ['Straighten the knee.', {
      [front]: pair(36.6, 52.7, 6.2, 8.1), [frontQuarter]: [[36.1, 53, 5.7, 6.6], [54.7, 54, 6.8, 7]],
      [side]: [[44.6, 61.2, 2.6, 4.2]],
    }],
    'Gluteus maximus': ['Assists hip extension as the thigh moves back or you stand up.', {
      [side]: [[62.6, 46.6, 3.6, 4.6]], [rearQuarter]: [[43.9, 46.4, 6.5, 4.1], [61, 46.2, 5.3, 3.8]],
      [rear]: pair(41.7, 47, 7.4, 4.3),
    }],
    Hamstrings: ['Bend the knee and help extend the hip.', {
      [side]: [[57.9, 58, 2.9, 6.1]], [rearQuarter]: [[43.1, 57.6, 5.1, 6.4], [60.3, 57.4, 5.6, 6.1]],
      [rear]: pair(40.5, 57.8, 6.4, 6.1),
    }],
    Calves: ['Lift the heel by pointing the foot down at the ankle.', {
      [front]: pair(41.8, 75.5, 1.6, 3.5), [frontQuarter]: [[41.3, 75.5, 1.8, 3.6]],
      [side]: [[56.8, 75.5, 5.1, 6]], [rearQuarter]: [[38.9, 75.5, 4.3, 6], [60.3, 76, 3.7, 6]],
      [rear]: pair(37.4, 75.5, 6.6, 6),
    }],
    'Tibialis anterior': ['Raises the forefoot toward the shin.', {
      [front]: pair(36, 78.1, 3.5, 6.4), [frontQuarter]: [[36.5, 77.7, 2.2, 6.2], [57.6, 78.4, 2.4, 6.2]],
      [side]: [[49.3, 78.1, 1.9, 5.8]],
    }],
    Soleus: ['Helps lift the heel with the knee bent.', {
      [side]: [[55.8, 83.5, 3.6, 4.2]], [rearQuarter]: [[39.4, 83.5, 3.5, 4.2], [60.7, 83.5, 2.8, 4.2]],
      [rear]: pair(38.4, 83.5, 4, 4.2),
    }],
  };
  const aliases = { Glutes: 'Gluteus maximus', 'Lower Back': 'Erector spinae' };

  function touchArea(rx, ry, x, y) {
    // Larger touch shapes make thin muscles tappable even next to wide artwork.
    return `ellipse(max(${rx}%, 22px) max(${ry}%, 22px) at clamp(22px, ${x}%, calc(100% - 22px)) clamp(22px, ${y}%, calc(100% - 22px)))`;
  }

  function createHotspot(name, role, description, x, y, rx, ry, primaryTarget) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'muscle-hit';
    button.dataset.muscle = name;
    button.dataset.role = role;
    button.dataset.muscleDescription = description;
    button.dataset.hitCenter = `${x},${y}`;
    button.setAttribute('aria-label', `${name}, ${role.toLowerCase()}`);
    button.setAttribute('aria-description', description);
    button.setAttribute('aria-pressed', 'false');
    // A muscle's second region (the other side) still opens it by touch or mouse, but keyboard and screen-reader
    // users meet each muscle once, so they don't hear the same name twice.
    if (!primaryTarget) {
      button.tabIndex = -1;
      button.setAttribute('aria-hidden', 'true');
    }
    button.style.setProperty('--area', `ellipse(${rx}% ${ry}% at ${x}% ${y}%)`);
    button.style.setProperty('--touch-area', touchArea(rx, ry, x, y));
    button.style.setProperty('--tip-y', `${y}%`);
    return button;
  }

  // A muscle's regions at one angle of the turntable.
  const regionsAt = (angle, mirrored) => ([name, role]) => {
    const entry = atlas[aliases[name] ?? name];
    // An unknown name (a page newer than this script) paints nothing instead of stopping the figure.
    if (!entry) return [];
    const [description, views] = entry;
    return (views[angle] ?? []).map(([cx, y, rx, ry], index) => ({
      name, role, description, index, x: mirrored ? 100 - cx : cx, y, rx, ry,
    }));
  };

  // Paint: secondaries first, so a primary's paint is never covered by a secondary's.
  function paintFrame(frame, regionsOf, muscles) {
    const ordered = [...muscles].sort((a, b) => (a[1] === 'Primary') - (b[1] === 'Primary'));
    for (const { role, x, y, rx, ry } of ordered.flatMap(regionsOf)) {
      // The overlay tints; the lift brightens the same area where it lies on the dark shorts.
      for (const className of ['rotation-muscle-overlay', 'rotation-muscle-lift']) {
        const span = document.createElement('span');
        span.className = className;
        span.dataset.role = role;
        span.setAttribute('aria-hidden', 'true');
        span.style.left = `${x}%`;
        span.style.top = `${y}%`;
        span.style.width = `${rx * 2}%`;
        span.style.height = `${ry * 2}%`;
        frame.append(span);
      }
    }
  }

  // What the opening view is chosen by: how many primaries this view shows, and whether it shows the first-listed one.
  function openingCounts(regionsOf, muscles) {
    let primaryCount = 0;
    let showsFirstPrimary = false;
    const firstPrimary = muscles.find(([, role]) => role === 'Primary')?.[0];
    for (const muscle of muscles) {
      const regions = regionsOf(muscle);
      if (muscle[1] === 'Primary' && regions.length) primaryCount++;
      if (muscle[0] === firstPrimary && regions.length) showsFirstPrimary = true;
    }
    return { primaryCount, showsFirstPrimary };
  }

  function buildFrame([label, angle, source, mirrored = false], muscles, hotspots = true) {
    const frame = document.createElement('figure');
    frame.className = 'profile-figure anatomy-art rotation-frame rotation-generated';
    if (mirrored) frame.classList.add('rotation-mirrored');
    frame.dataset.rotationFrame = label;
    frame.hidden = true;

    const image = document.createElement('img');
    image.width = 887;
    image.height = 1774;
    image.alt = `${label} view of the anatomy model`;
    image.draggable = false;
    image.src = source;
    frame.append(image);

    const regionsOf = regionsAt(angle, mirrored);
    paintFrame(frame, regionsOf, muscles);
    if (!hotspots) return { frame, ...openingCounts(regionsOf, muscles) };

    // Hotspots in the page's own order (primary before secondary for keyboard and screen readers),
    // with primaries raised so a click on a primary's paint always opens the primary.
    const { primaryCount, showsFirstPrimary } = openingCounts(regionsOf, muscles);
    for (const muscle of muscles) {
      const regions = regionsOf(muscle);
      for (const { name, role, description, index, x, y, rx, ry } of regions) {
        const button = createHotspot(name, role, description, x, y, rx, ry, index === 0);
        if (role === 'Primary') button.style.zIndex = 1;
        frame.append(button);
      }
    }

    const tooltip = document.createElement('div');
    tooltip.className = 'muscle-tooltip';
    tooltip.hidden = true;
    tooltip.setAttribute('aria-hidden', 'true');
    const description = document.createElement('p');
    description.className = 'muscle-tooltip-description';
    tooltip.append(document.createElement('strong'), document.createElement('span'), description);
    frame.append(tooltip);
    return { frame, primaryCount, showsFirstPrimary };
  }

  // Start with a full front or back view that shows the most primary targets; on a tie, the one that
  // shows the first-listed primary; otherwise the back.
  function openingView(views) {
    const [back, front] = [views[0], views[4]];
    return front.primaryCount !== back.primaryCount
      ? (front.primaryCount > back.primaryCount ? front : back)
      : (front.showsFirstPrimary && !back.showsFirstPrimary ? front : back);
  }

  for (const stage of document.querySelectorAll('[data-rotation-stage][data-anatomy-muscles]')) {
    const muscles = JSON.parse(stage.dataset.anatomyMuscles);
    const views = frames.map(frame => buildFrame(frame, muscles));
    openingView(views).frame.hidden = false;
    stage.replaceChildren(...views.map(({ frame }) => frame));
  }

  // For a page whose muscles change while it is open (the History page's trained muscles, added 2026-12-03).
  // Paint only, with no hotspots: the page lists the same muscles in text. Profiles don't use this; they are built
  // above from data-anatomy-muscles, exactly as before. muscles: [[name, 'Primary' | 'Secondary']].
  window.anatomyTurntable = {
    // Fills an empty stage with the eight views, opening on the front or back as a profile would.
    build(stage, muscles) {
      const views = frames.map(frame => buildFrame(frame, muscles, false));
      openingView(views).frame.hidden = false;
      stage.replaceChildren(...views.map(({ frame }) => frame));
    },
    // Repaints a stage made by build(). The view shown stays where you turned it.
    paint(stage, muscles) {
      for (const frame of stage.querySelectorAll('[data-rotation-frame]')) {
        const [, angle, , mirrored = false] = frames.find(([label]) => label === frame.dataset.rotationFrame) ?? [];
        if (!angle) continue;
        for (const span of frame.querySelectorAll('.rotation-muscle-overlay, .rotation-muscle-lift')) span.remove();
        paintFrame(frame, regionsAt(angle, mirrored), muscles);
      }
    },
  };
})();
