const sessions = [
  { date: 'May 5', load: 135, reps: [8, 8, 8] },
  { date: 'May 12', load: 145, reps: [8, 8, 7] },
  { date: 'May 19', load: 145, reps: [10, 9, 8] },
  { date: 'May 26', load: 155, reps: [8, 8, 7] },
];

const chart = document.querySelector('#chart');
const units = document.querySelector('.units');
const bestSet = document.querySelector('#best-set');
const setList = document.querySelector('#set-list');

function formatLoad(pounds, unit) {
  return unit === 'kg' ? (pounds * 0.45359237).toFixed(1) : String(pounds);
}

function drawChart() {
  const context = chart.getContext('2d');
  if (!context) return;

  const unit = units.querySelector(':checked').value;
  const width = chart.clientWidth;
  const height = chart.clientHeight;
  if (!width || !height) return;
  const scale = window.devicePixelRatio || 1;
  chart.width = Math.round(width * scale);
  chart.height = Math.round(height * scale);
  context.setTransform(scale, 0, 0, scale, 0, 0);

  const left = 39;
  const right = width - 22;
  const top = 10;
  const bottom = height - 25;
  const plotY = load => bottom - (load - 130) / (160 - 130) * (bottom - top);
  const markers = sessions.map((session, index) => ({
    x: left + 9 + index * (right - left - 9) / (sessions.length - 1),
    y: plotY(session.load),
  }));

  context.font = '10px Inter, Segoe UI, sans-serif';
  context.textBaseline = 'middle';
  for (const load of [130, 140, 150, 160]) {
    const y = plotY(load);
    context.strokeStyle = '#2e3038';
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(width - 3, y);
    context.stroke();
    context.fillStyle = '#a6a8b2';
    context.fillText(formatLoad(load, unit), 0, y);
  }

  context.beginPath();
  context.moveTo(markers[0].x, markers[0].y);
  for (const { x, y } of markers.slice(1)) context.lineTo(x, y);
  context.lineTo(markers.at(-1).x, bottom);
  context.lineTo(markers[0].x, bottom);
  context.closePath();
  const fill = context.createLinearGradient(0, top, 0, bottom);
  fill.addColorStop(0, '#ffb34d42');
  fill.addColorStop(1, '#ffb34d05');
  context.fillStyle = fill;
  context.fill();

  context.beginPath();
  context.moveTo(markers[0].x, markers[0].y);
  for (const { x, y } of markers.slice(1)) context.lineTo(x, y);
  context.strokeStyle = '#ffb34d';
  context.lineWidth = 2;
  context.lineJoin = 'round';
  context.stroke();

  context.textAlign = 'center';
  markers.forEach(({ x, y }, index) => {
    context.beginPath();
    context.arc(x, y, index === markers.length - 1 ? 4 : 3, 0, 2 * Math.PI);
    context.fillStyle = '#ffb34d';
    context.fill();
    context.fillStyle = '#a6a8b2';
    context.fillText(sessions[index].date, x, height - 10);
  });
}

function updateHistory() {
  const unit = units.querySelector(':checked').value;
  const bestSession = sessions.reduce((best, session) => session.load > best.load ? session : best);
  const setCaption = document.createElement('span');
  setCaption.textContent = `${unit} × ${Math.max(...bestSession.reps)}`;
  bestSet.replaceChildren(`${formatLoad(bestSession.load, unit)} `, setCaption);

  const rows = sessions.toReversed().map(session => {
    const row = document.createElement('div');
    const date = document.createElement('dt');
    const sets = document.createElement('dd');
    date.textContent = session.date;
    sets.textContent = `${formatLoad(session.load, unit)} ${unit} × ${session.reps.join(' / ')} reps`;
    row.append(date, sets);
    return row;
  });
  setList.replaceChildren(...rows);

  const unitName = unit === 'kg' ? 'kilograms' : 'pounds';
  const loads = sessions.map(session => `${session.date}: ${formatLoad(session.load, unit)} ${unitName}`);
  chart.setAttribute('aria-label', `Sample heaviest sets. ${loads.join('. ')}.`);
  drawChart();
}

function updateNavigation() {
  const current = window.location.hash || '#overview';
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === current) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}

units.addEventListener('change', updateHistory);
window.addEventListener('hashchange', updateNavigation);
new ResizeObserver(drawChart).observe(chart);
updateHistory();
updateNavigation();
