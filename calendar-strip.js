// The scrolling calendar strip, shared by Home and the Nutrition day screen (2026-12-04). It draws the day buttons,
// keeps the picked day in view, moves through days with the arrow keys, and scrolls by dragging on the days
// themselves with a mouse or by the wheel (the owner's direction, 2026-12-04, D81): there is no scrollbar.
// Each page decides what a day says, which days get a dot and what picking one does; nothing about workouts or food
// is worked out here. Styles: the .home-calendar-* rules in styles.css (the class names are Home's, kept as they were).
// Every text is set with textContent.
(() => {
  'use strict';

  const el = (tag, className, text = null) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== null) node.textContent = text;
    return node;
  };

  // days: [{ date: 'YYYY-MM-DD', weekday, number, label, dot, next, off }] in order. off: drawn but not pickable (the
  // Nutrition strip's days after the last day you can open).
  // selected: the picked date. today: today's date (aria-current). controls: the id of what a pick changes.
  // recenter: bring the picked day to the middle; otherwise the strip keeps where it was scrolled (keepInView: and
  // then moves only as far as needed to show the picked day, sideways only, never the page).
  // A day that had focus keeps it when it is still the picked one.
  const centring = new WeakSet();   // strips whose first centring waits for the next frame
  function render(strip, { days, selected, today, controls = null, recenter = false, keepInView = false, onPick }) {
    // The first drawing reads no sizes now: read while the page opens, they force a whole layout before its first frame
    // (Feel Run 2, G1). Its centring waits for the next frame, which still comes before anything is painted as long as
    // render() is called from a script, a task or a promise (every caller now). A first drawing from inside a frame
    // callback or a ResizeObserver would paint one frame uncentred. A first drawing with keepInView and no recenter does
    // nothing to the scroll (no caller does that).
    const first = strip.childElementCount === 0 || centring.has(strip);
    const scrollLeft = first ? 0 : strip.scrollLeft;
    const focusedDate = strip.contains(document.activeElement) ? document.activeElement.dataset.date : null;
    strip.replaceChildren(...days.map(day => {
      const button = el('button', ['home-calendar-day', day.next ? 'home-calendar-day--next' : '', day.off ? 'home-calendar-day--off' : ''].filter(Boolean).join(' '));
      button.type = 'button';
      button.setAttribute('aria-pressed', String(day.date === selected));
      button.setAttribute('aria-label', day.label);
      if (controls) button.setAttribute('aria-controls', controls);
      button.dataset.date = day.date;
      const weekday = el('span', 'home-calendar-weekday', day.weekday);
      const number = el('span', 'home-calendar-number', day.number);
      weekday.setAttribute('aria-hidden', 'true');
      number.setAttribute('aria-hidden', 'true');
      button.append(weekday, number);
      if (day.dot) {
        const dot = el('span', 'home-calendar-dot');
        dot.setAttribute('aria-hidden', 'true');
        button.append(dot);
      }
      if (day.date === today) button.setAttribute('aria-current', 'date');
      button.tabIndex = day.date === selected ? 0 : -1;
      // aria-disabled rather than disabled, so a drag that starts on one still scrolls the strip.
      if (day.off) button.setAttribute('aria-disabled', 'true');
      button.addEventListener('click', () => { if (!day.off) onPick(day.date); });
      return button;
    }));
    if (recenter) {
      const centre = () => {
        const picked = strip.querySelector('[aria-pressed="true"]');
        if (picked) strip.scrollLeft = picked.offsetLeft - strip.offsetLeft - (strip.clientWidth - picked.offsetWidth) / 2;
      };
      if (first && typeof requestAnimationFrame === 'function') {
        if (!centring.has(strip)) requestAnimationFrame(() => { centring.delete(strip); centre(); });
        centring.add(strip);
      } else centre();
    } else if (first) {
      // Nothing scrolled yet (or the first centring is still to come): nothing to keep.
    } else {
      strip.scrollLeft = scrollLeft;
      const picked = keepInView ? strip.querySelector('[aria-pressed="true"]') : null;
      if (picked && strip.clientWidth > 0) {
        const left = picked.offsetLeft - strip.offsetLeft;
        if (left < strip.scrollLeft) strip.scrollLeft = left;
        else if (left + picked.offsetWidth > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = left + picked.offsetWidth - strip.clientWidth;
      }
    }
    if (focusedDate === selected) strip.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  }

  // Focus on a day and bring it into view (after a pick).
  function show(strip, date) {
    const day = strip.querySelector(`[data-date="${date}"]`);
    day?.focus({ preventScroll: true });
    day?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // Home and End go to the strip's first and last day, the arrows to the day before and after. range() gives the
  // first and last dates now; onPick(date) picks one. beyond(date, step), when given, gives the day past the strip's
  // edge, so the arrows carry on into the next or last month (the Nutrition strip); without it they stop (Home).
  function keys(strip, { range, onPick, beyond = null }) {
    strip.addEventListener('keydown', event => {
      const current = event.target.closest('[data-date]');
      if (!current) return;
      const { first, last } = range();
      const past = step => (beyond ? beyond(current.dataset.date, step) : undefined);
      const dates = { Home: first, End: last, ArrowLeft: current.previousElementSibling?.dataset.date ?? past(-1), ArrowRight: current.nextElementSibling?.dataset.date ?? past(1) };
      if (!Object.hasOwn(dates, event.key)) return;
      event.preventDefault();
      if (dates[event.key]) onPick(dates[event.key]);
    });
  }

  // Scrolling without a scrollbar (D81). A finger already swipes the strip. A mouse drags it: a press that moves more
  // than a few pixels scrolls and is not a tap, so the click it ends with picks nothing; a short press still picks.
  // An up-and-down wheel moves it sideways while it can still move that way, and the page scrolls once it is at an end.
  const dragFrom = 6;   // px a mouse must move before a press is a drag
  function drag(strip) {
    let press = null;
    let swallow = false;
    strip.addEventListener('pointerdown', event => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      press = { x: event.clientX, left: strip.scrollLeft, id: event.pointerId, moved: false };
    });
    const release = () => {
      strip.classList.remove('is-dragging');
      press = null;
    };
    strip.addEventListener('pointermove', event => {
      if (!press || event.pointerId !== press.id) return;
      // The button was let go somewhere this strip never heard of (off the strip, before any drag): the press is over,
      // so the strip never follows a mouse with no button held (M4, review 2026-12-04).
      if ((event.buttons & 1) === 0) { release(); return; }
      const dx = event.clientX - press.x;
      if (!press.moved && Math.abs(dx) < dragFrom) return;
      if (!press.moved) {
        press.moved = true;
        strip.classList.add('is-dragging');
        try { strip.setPointerCapture(press.id); } catch { /* the pointer is already gone */ }
      }
      strip.scrollLeft = press.left - dx;
      event.preventDefault();
    });
    const end = event => {
      if (!press || event.pointerId !== press.id) return;
      if (press.moved) {
        swallow = true;
        // The click, if any, comes straight after pointerup; one that never comes must not swallow a later tap.
        setTimeout(() => { swallow = false; }, 0);
      }
      strip.classList.remove('is-dragging');
      press = null;
    };
    strip.addEventListener('pointerup', end);
    strip.addEventListener('pointercancel', end);
    strip.addEventListener('lostpointercapture', end);
    strip.addEventListener('click', event => {
      if (!swallow) return;
      swallow = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    strip.addEventListener('dragstart', event => event.preventDefault());
    strip.addEventListener('wheel', event => {
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const most = strip.scrollWidth - strip.clientWidth;
      const step = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * strip.clientWidth : event.deltaY;
      if (most <= 0 || (step < 0 && strip.scrollLeft <= 0) || (step > 0 && strip.scrollLeft >= most - 1)) return;
      strip.scrollLeft += step;
      event.preventDefault();
    }, { passive: false });
  }

  window.calendarStrip = Object.freeze({ render, show, keys, drag });
})();
