const controls = [...document.querySelectorAll('[data-horizon]')];
const chapters = [...document.querySelectorAll('[data-chapter]')];
for (const control of controls) {
  control.addEventListener('click', () => {
    const horizon = control.dataset.horizon;
    for (const button of controls) button.setAttribute('aria-pressed', String(button === control));
    for (const chapter of chapters) chapter.hidden = horizon !== 'all' && chapter.dataset.chapter !== horizon;
    document.getElementById('board-status').textContent = horizon === 'all' ? 'Showing all three chapters' : `Showing ${control.textContent.toLowerCase()} plans`;
  });
}
