(() => {
  const dragThreshold = 8;

  for (const stage of document.querySelectorAll('[data-rotation-stage]')) {
    const frames = [...stage.querySelectorAll('[data-rotation-frame]')];
    if (frames.length < 2) continue;

    const rotate = document.createElement('button');
    rotate.type = 'button';
    rotate.className = 'rotation-tap';
    rotate.setAttribute('aria-label', 'Rotate anatomy to the next view');
    rotate.setAttribute('aria-keyshortcuts', 'ArrowLeft ArrowRight');

    const hint = document.getElementById(stage.getAttribute('aria-describedby'));
    if (hint) {
      hint.textContent = 'Tap the anatomy between highlights, drag, or use arrow keys to rotate. Select a highlighted muscle for details.';
      rotate.setAttribute('aria-describedby', hint.id);
    }
    stage.tabIndex = -1;
    stage.removeAttribute('aria-keyshortcuts');
    stage.removeAttribute('aria-describedby');
    stage.prepend(rotate);

    const status = document.createElement('span');
    status.className = 'rotation-view-status';
    status.setAttribute('role', 'status');
    stage.append(status);

    let frameIndex = Math.max(0, frames.findIndex(frame => !frame.hidden));
    let pointer = null;
    let suppressClick = false;

    function resetTooltip() {
      document.dispatchEvent(new Event('anatomy:reset'));
    }

    function showFrame() {
      frames.forEach((frame, index) => {
        frame.hidden = index !== frameIndex;
      });
    }

    function turn(steps, dragged = false) {
      const next = ((frameIndex + steps) % frames.length + frames.length) % frames.length;
      if (next === frameIndex) return;

      resetTooltip();
      if (frames[frameIndex].contains(document.activeElement)) {
        rotate.focus({ preventScroll: true });
      }
      const from = frames[frameIndex];
      frameIndex = next;
      // A tap or an arrow turns the figure (pageMotion, app-navigation.js); under a finger it follows at once.
      if (dragged || !window.pageMotion) showFrame();
      else pageMotion.slide(from, showFrame, steps < 0, { soft: true, frame: null, to: frames[next] });
      status.textContent = `${frames[frameIndex].dataset.rotationFrame} view`;
    }

    showFrame();
    rotate.addEventListener('click', () => turn(1));
    stage.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      turn(event.key === 'ArrowLeft' ? -1 : 1);
    });

    stage.addEventListener('pointerdown', event => {
      if (pointer || event.isPrimary === false || event.button !== 0) return;
      suppressClick = false;
      pointer = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastStepX: event.clientX,
        stepSize: Math.max(20, stage.clientWidth / 6),
        axis: null,
      };
    });

    document.addEventListener('pointermove', event => {
      if (!pointer || event.pointerId !== pointer.id) return;

      if (!pointer.axis) {
        const horizontal = Math.abs(event.clientX - pointer.startX);
        const vertical = Math.abs(event.clientY - pointer.startY);
        if (Math.max(horizontal, vertical) < dragThreshold) return;

        pointer.axis = horizontal > vertical ? 'horizontal' : 'vertical';
        suppressClick = true;
        if (pointer.axis === 'horizontal') {
          resetTooltip();
          stage.setAttribute('data-dragging', '');
          stage.setPointerCapture(event.pointerId);
        }
      }

      if (pointer.axis !== 'horizontal') return;
      const steps = Math.trunc((event.clientX - pointer.lastStepX) / pointer.stepSize);
      if (!steps) return;

      pointer.lastStepX += steps * pointer.stepSize;
      turn(steps, true);
    }, { passive: true });

    function finishPointer(id) {
      if (!pointer || pointer.id !== id) return;
      pointer = null;
      stage.removeAttribute('data-dragging');
      if (stage.hasPointerCapture(id)) stage.releasePointerCapture(id);
    }

    document.addEventListener('pointerup', event => finishPointer(event.pointerId));
    document.addEventListener('pointercancel', event => finishPointer(event.pointerId));
    stage.addEventListener('lostpointercapture', event => {
      if (event.target === stage) finishPointer(event.pointerId);
    });
    window.addEventListener('blur', () => {
      if (pointer) finishPointer(pointer.id);
    });

    stage.addEventListener('pointerenter', event => {
      if (pointer?.axis === 'horizontal') event.stopPropagation();
    }, true);
    stage.addEventListener('click', event => {
      if (!suppressClick || event.detail === 0) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    }, true);
  }
})();
