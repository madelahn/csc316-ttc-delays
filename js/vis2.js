/*
    TTC Delay Time-of-Day Visualization
    Animated Nightingale Rose Chart — clock sweeps from 0:00 → 23:59
    with YouTube-style playback controls
*/

const d3_vis2 = window.d3;

const clockConfig = {
  width: 1000,
  height: 748,
  clockRadius: 286,
  innerRadius: 53,
  palette: [
    getCSSVar('--vis5') || '#00ff5e',
    getCSSVar('--vis4') || '#97d800',
    getCSSVar('--vis3') || '#cdab00',
    getCSSVar('--vis2') || '#ef7200',
    getCSSVar('--vis1') || '#ff0000',
  ],
};

class NightingaleTimeVis {
  constructor(containerId, config) {
    this.config = config;
    this.hourCounts = new Array(24).fill(0);
    this.maxCount = 1;
    this.currentHour = -1;
    this.isPlaying = false;
    this.animTimer = null;
    this.petalTimer = null;
    this.totalFrames = 25;
    this.fps = 1.5;
    this.frameIdx = 0;

    const container = d3_vis2.select(containerId);
    if (container.empty()) return;

    // ── Wrapper ──────────────────────────────────────────────────────────────
    const wrapper = container.append('div')
      .attr('class', 'nightingale-wrapper')
      .style('display', 'flex')
      .style('flex-direction', 'column')
      .style('align-items', 'center')
      .style('gap', '0')
      .style('width', '100%')
      .style('position', 'relative');

    // ── SVG ──────────────────────────────────────────────────────────────────
    const W = config.width, H = config.height;
    this.svg = wrapper.append('svg')
      .attr('viewBox', `0 0 ${W} ${H}`)
      .attr('width', W)
      .attr('height', H)
      .style('display', 'block')
      .style('overflow', 'visible')
      .style('position', 'relative')
      .style('z-index', '1');

    const cx = W / 2, cy = H / 2 - 30;
    this.cx = cx; this.cy = cy;

    // defs – glow filter
    const defs = this.svg.append('defs');
    const glow = defs.append('filter').attr('id', 'glow');
    glow.append('feGaussianBlur').attr('stdDeviation', '4').attr('result', 'blur');
    const merge = glow.append('feMerge');
    merge.append('feMergeNode').attr('in', 'blur');
    merge.append('feMergeNode').attr('in', 'SourceGraphic');

    // ── Clock face ───────────────────────────────────────────────────────────
    const clockG = this.svg.append('g').attr('transform', `translate(${cx},${cy})`);
    this.clockG = clockG;

    // subtle rings
    [0.33, 0.66, 1].forEach(t => {
      clockG.append('circle')
        .attr('r', config.innerRadius + (config.clockRadius - config.innerRadius) * t)
        .attr('fill', 'none')
        .attr('stroke', 'rgba(255,255,255,0.07)')
        .attr('stroke-width', 1);
    });

    // inner circle background — click to toggle play/pause
    clockG.append('circle')
      .attr('r', config.innerRadius)
      .attr('fill', '#111')
      .attr('stroke', 'rgba(255,255,255,0.15)')
      .attr('stroke-width', 1.5)
      .style('cursor', 'pointer')
      .on('click', () => {
        this.playOverlay.transition().duration(200).attr('opacity', 0)
          .on('end', () => this.playOverlay.style('pointer-events', 'none'));
        this.togglePlay();
      });

    // ── 24 petal placeholders ────────────────────────────────────────────────
    this.petalG = clockG.append('g').attr('class', 'petals');

    // ── Hour tick marks & labels ─────────────────────────────────────────────
    const tickG = clockG.append('g').attr('class', 'ticks');
    for (let h = 0; h < 24; h++) {
      const angle = this.hourToAngle(h);
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const r1 = config.clockRadius + 6, r2 = config.clockRadius + 14;
      tickG.append('line')
        .attr('x1', cos * r1).attr('y1', sin * r1)
        .attr('x2', cos * r2).attr('y2', sin * r2)
        .attr('stroke', 'rgba(255,255,255,0.25)')
        .attr('stroke-width', h % 6 === 0 ? 2 : 1);

      if (h % 3 === 0) {
        const lr = config.clockRadius + 30;
        tickG.append('text')
          .attr('x', cos * lr).attr('y', sin * lr)
          .attr('text-anchor', 'middle')
          .attr('dominant-baseline', 'middle')
          .attr('font-size', '0.9rem')
          .attr('fill', 'rgba(255,255,255,0.45)')
          .text(h === 0 ? '0h' : `${h}h`);
      }
    }

    // ── Clock hand ───────────────────────────────────────────────────────────
    this.handG = clockG.append('g').attr('class', 'hand')
      .style('transform-origin', '0px 0px')
      .style('transform', 'rotate(0deg)')
      .style('transition', 'transform 0.6s cubic-bezier(0.4, 0, 0.2, 1)');
    this.handLine = this.handG.append('line')
      .attr('x1', 0).attr('y1', 0)
      .attr('x2', 0).attr('y2', -(config.clockRadius - 5))
      .attr('stroke', 'rgba(255,255,255,0.9)')
      .attr('stroke-width', 2.5)
      .attr('stroke-linecap', 'round')
      .attr('opacity', 0);

    this.handDot = this.handG.append('circle')
      .attr('r', 5).attr('cx', 0).attr('cy', 0)
      .attr('fill', '#fff')
      .attr('opacity', 0);

    // Tip grab handle — visible knob at the end of the hand
    const handTipY = -(config.clockRadius - 5);
    this.handTip = this.handG.append('circle')
      .attr('cx', 0).attr('cy', handTipY)
      .attr('r', 0)
      .attr('fill', '#fff')
      .attr('stroke', 'rgba(255,255,255,0.4)')
      .attr('stroke-width', 2)
      .attr('opacity', 0)
      .style('cursor', 'grab')
      .style('filter', 'drop-shadow(0 0 4px rgba(255,255,255,0.7))');

    // Wide invisible hit-zone around the whole hand for easier grabbing
    this.handHitZone = this.handG.append('rect')
      .attr('x', -14)
      .attr('y', handTipY - 14)
      .attr('width', 28)
      .attr('height', Math.abs(handTipY) + 14)
      .attr('fill', 'transparent')
      .attr('opacity', 0)
      .style('cursor', 'grab');

    // Wire up drag on the entire handG (hit zone + tip)
    this._setupHandDrag(clockG, cx, cy);

    // ── Center time display (hour label only, no delay count) ────────────────
    this.centerTime = clockG.append('text')
      .attr('x', 0).attr('y', 8)
      .attr('text-anchor', 'middle')
      .attr('font-size', '1.5rem')
      .attr('font-weight', '700')
      .attr('fill', '#fff')
      .attr('letter-spacing', '2px')
      .style('pointer-events', 'none')
      .text('--:--');

    // ── Floating tooltip (shown on petal hover) ──────────────────────────────
    // Appended to the top-level SVG so it renders above everything
    this.tooltip = this.svg.append('g')
      .attr('class', 'petal-tooltip')
      .attr('pointer-events', 'none')
      .attr('opacity', 0);

    this.tooltipBg = this.tooltip.append('rect')
      .attr('rx', 6).attr('ry', 6)
      .attr('fill', 'rgba(20,20,20,0.92)')
      .attr('stroke', 'rgba(255,255,255,0.18)')
      .attr('stroke-width', 1);

    this.tooltipLine1 = this.tooltip.append('text')
      .attr('font-size', '0.78rem')
      .attr('font-family', "'DM Mono', monospace")
      .attr('fill', '#fff')
      .attr('font-weight', '700');

    this.tooltipLine2 = this.tooltip.append('text')
      .attr('font-size', '0.72rem')
      .attr('font-family', "'DM Mono', monospace")
      .attr('fill', 'rgba(255,255,255,0.55)');

    // ── Colour-scale legend ───────────────────────────────────────────────────
    // Title sits above the bar; value labels sit below — clearly differentiated
    const scaleG = this.svg.append('g').attr('transform', `translate(${W / 2 - 160}, ${H - 40})`);
    const scaleW = 320, scaleH = 12;
    const scaleDefs = this.svg.select('defs');
    const barGrad = scaleDefs.append('linearGradient').attr('id', 'barGrad')
      .attr('x1', '0%').attr('x2', '100%').attr('y1', '0%').attr('y2', '0%');
    config.palette.forEach((c, i, a) => {
      barGrad.append('stop').attr('offset', `${(i / (a.length - 1)) * 100}%`).attr('stop-color', c);
    });
    // Title above the bar
    scaleG.append('text')
      .attr('x', scaleW / 2).attr('y', -8)
      .attr('text-anchor', 'middle')
      .attr('font-size', '0.85rem')
      .attr('font-weight', '700')
      .attr('letter-spacing', '0.5px')
      .attr('fill', 'rgba(255,255,255,0.75)')
      .text('Delay Frequency');
    // Gradient bar
    scaleG.append('rect').attr('width', scaleW).attr('height', scaleH).attr('rx', 4)
      .attr('fill', 'url(#barGrad)').attr('opacity', 0.75);
    // Min label below bar
    scaleG.append('text').attr('x', 0).attr('y', scaleH + 16)
      .attr('font-size', '0.7rem')
      .attr('fill', 'rgba(255,255,255,0.4)').text('0 delays');
    // Max label below bar
    this.maxLabel = scaleG.append('text').attr('x', scaleW).attr('y', scaleH + 16)
      .attr('font-size', '0.7rem').attr('text-anchor', 'end')
      .attr('fill', 'rgba(255,255,255,0.4)').text('…');

    // ── Rush-hour annotation (3–6 PM) ────────────────────────────────────────
    const rushBracketArc = d3_vis2.arc()
      .innerRadius(config.clockRadius + 8)
      .outerRadius(config.clockRadius + 14)
      .startAngle(this.hourToArcAngle(15))
      .endAngle(this.hourToArcAngle(18));
    this.rushBracket = clockG.append('path')
      .attr('d', rushBracketArc())
      .attr('fill', 'rgba(255,255,255,0.5)')
      .attr('pointer-events', 'none')
      .attr('opacity', 0);

    const rushMidAngle = this.hourToAngle(16.5);
    const leaderR = config.clockRadius + 22;
    const leaderX = cx + Math.cos(rushMidAngle) * leaderR;
    const leaderY = cy + Math.sin(rushMidAngle) * leaderR;
    const labelX = -100, labelY = 300;

    this.annoG = this.svg.append('g').attr('class', 'annotation').attr('opacity', 0);
    this.annoG.append('line')
      .attr('x1', labelX + 148).attr('y1', labelY + 35)
      .attr('x2', leaderX).attr('y2', leaderY);
    this.annoG.append('text')
      .attr('x', labelX).attr('y', labelY)
      .attr('font-weight', 'bold')
      .text('Rush hour (3–6 PM):');
    this.annoG.append('text')
      .attr('x', labelX).attr('y', labelY + 20)
      .text('Highest delay frequency:');
    this.annoG.append('text')
      .attr('x', labelX).attr('y', labelY + 36)
      .text('Avoid this afternoon "trap"!');

    // ── Play overlay (shown on initial load, hidden once animation starts) ───
    const accent1 = getCSSVar('--accent1') || config.palette[0];
    this.playOverlay = this.svg.append('g')
      .attr('class', 'play-overlay')
      .attr('transform', `translate(${cx},${cy})`)
      .style('cursor', 'pointer')
      .attr('opacity', 0); // hidden until init() reveals it

    // Semi-transparent backdrop circle
    this.playOverlay.append('circle')
      .attr('r', config.innerRadius)
      .attr('fill', 'rgba(0,0,0,0.55)')
      .attr('stroke', accent1)
      .attr('stroke-width', 2.5);

    // Triangle play icon
    this.playOverlay.append('polygon')
      .attr('points', '-20,-24 -20,24 30,0')
      .attr('fill', accent1)
      .attr('transform', 'translate(4,0)');

    // "Click to play" label below the circle
    this.overlayLabel = this.playOverlay.append('text')
      .attr('x', 0).attr('y', 88)
      .attr('text-anchor', 'middle')
      .attr('font-size', '0.82rem')
      .attr('font-family', "'DM Mono', monospace")
      .attr('letter-spacing', '1px')
      .attr('fill', 'rgba(255,255,255,0.55)')

    // Triangle icon inside the circle (swapped to ↺ in replay mode)
    this.overlayIcon = this.playOverlay.select('polygon');

    // Click handler — behaviour depends on current mode (play vs replay)
    this._overlayMode = 'play'; // 'play' | 'replay'
    this.playOverlay.on('click', () => {
      this.playOverlay.transition().duration(250).attr('opacity', 0)
        .on('end', () => this.playOverlay.style('pointer-events', 'none'));
      if (this._overlayMode === 'replay') {
        this.replay();
      } else {
        this.play();
      }
    });

    // ── Playback controls ────────────────────────────────────────────────────
    const controlsDiv = wrapper.append('div')
      .attr('class', 'yt-controls')
      .style('width', `${W}px`)
      .style('background', '#181818')
      .style('border-radius', '0 0 12px 12px')
      .style('margin-top', '12px')
      .style('padding', '10px 18px 14px')
      .style('box-sizing', 'border-box')
      .style('display', 'flex')
      .style('flex-direction', 'column')
      .style('gap', '8px')
      .style('position', 'relative')
      .style('z-index', '20')
      .style('pointer-events', 'auto');

    // Progress bar row
    const progressRow = controlsDiv.append('div')
      .style('display', 'flex')
      .style('align-items', 'center')
      .style('gap', '10px');

    this.timeDisplay = progressRow.append('span')
      .style('font-size', '0.8rem')
      .style('color', '#ccc')
      .style('min-width', '44px')
      .text('0:00');

    const sliderWrap = progressRow.append('div')
      .style('flex', '1')
      .style('position', 'relative')
      .style('height', '18px')
      .style('display', 'flex')
      .style('align-items', 'center')
      .style('cursor', 'pointer');

    sliderWrap.append('div')
      .style('position', 'absolute')
      .style('left', '0').style('right', '0')
      .style('height', '4px')
      .style('background', '#333')
      .style('border-radius', '2px')
      .style('pointer-events', 'none');

    this.trackFill = sliderWrap.append('div')
      .style('position', 'absolute')
      .style('left', '0')
      .style('height', '4px')
      .style('width', '0%')
      .style('background', getCSSVar('--accent1') || config.palette[0])
      .style('border-radius', '2px')
      .style('pointer-events', 'none');

    this.thumb = sliderWrap.append('div')
      .style('position', 'absolute')
      .style('left', '0%')
      .style('transform', 'translateX(-50%)')
      .style('width', '14px').style('height', '14px')
      .style('border-radius', '50%')
      .style('background', accent1)
      .style('box-shadow', `0 0 6px ${accent1}cc`)
      .style('cursor', 'grab')
      .style('pointer-events', 'none');

    this.scrubber = sliderWrap.append('input')
      .attr('type', 'range')
      .attr('min', 0).attr('max', 24).attr('step', 1).attr('value', 0)
      .style('position', 'absolute').style('left', '0').style('right', '0')
      .style('width', '100%').style('opacity', '0')
      .style('cursor', 'pointer').style('height', '100%').style('margin', '0');

    progressRow.append('span')
      .style('font-size', '0.8rem')
      .style('color', '#666')
      .style('min-width', '44px')
      .text('23:59');

    // Button row
    const btnRow = controlsDiv.append('div')
      .style('display', 'flex')
      .style('align-items', 'center')
      .style('gap', '12px');

    this.playBtn = btnRow.append('button')
      .style('background', 'none')
      .style('border', 'none')
      .style('color', '#fff')
      .style('cursor', 'pointer')
      .style('padding', '4px 6px')
      .style('display', 'flex')
      .style('align-items', 'center')
      .html(this._playIcon());

    this.playBtn.node().addEventListener('click', () => {
      // Hide overlay if still visible
      this.playOverlay.transition().duration(200).attr('opacity', 0)
        .on('end', () => this.playOverlay.style('pointer-events', 'none'));
      this.togglePlay();
    });

    btnRow.append('span')
      .style('font-size', '1rem')
      .style('color', '#888')
      .style('font-family', "'DM Mono', monospace")
      .style('margin-right', '-16px')
      .text('Speed:');

    this.speedSelect = btnRow.append('select')
      .style('background', '#222')
      .style('color', '#ccc')
      .style('border', '1px solid #444')
      .style('border-radius', '4px')
      .style('font-family', "'DM Mono', monospace")
      .style('font-size', '0.8rem')
      .style('padding', '2px 6px')
      .style('cursor', 'pointer');

    [['0.5×', 0.5], ['1×', 1], ['2×', 2], ['4×', 4]].forEach(([label, val]) => {
      this.speedSelect.append('option').attr('value', val).text(label)
        .property('selected', val === 1);
    });

    btnRow.append('button')
      .style('background', 'none')
      .style('border', 'none')
      .style('color', '#888')
      .style('cursor', 'pointer')
      .style('font-family', "'DM Mono', monospace")
      .style('font-size', '1rem')
      .style('padding', '4px 8px')
      .text('↺ Replay')
      .on('click', () => this.replay());

    // ── Wire up events ────────────────────────────────────────────────────────
    this.scrubber.on('input', () => {
      const val = +this.scrubber.property('value');
      // Hide overlay when user scrubs
      this.playOverlay.transition().duration(200).attr('opacity', 0)
        .on('end', () => this.playOverlay.style('pointer-events', 'none'));
      this.pause();
      this.seekTo(val, false);
    });

    this.speedSelect.on('change', () => {
      this.fps = +this.speedSelect.property('value') * 1.5;
      if (this.isPlaying) { this.pause(); this.play(); }
    });
  }

  // ── Helpers ─────────────────────────────────────────────────────────────────

  hourToArcAngle(h) {
    return (h / 24) * Math.PI * 2;
  }

  hourToAngle(h) {
    return (h / 24) * Math.PI * 2 - Math.PI / 2;
  }

  colorForHour(_h, count) {
    const t = Math.sqrt(count / (this.maxCount || 1));
    const palette = this.config.palette;
    const idx = Math.min(Math.floor(t * (palette.length - 1) + 0.5), palette.length - 1);
    return palette[idx];
  }

  _playIcon() { return `<svg width="24" height="24" viewBox="0 0 24 24" fill="white"><path d="M8 5v14l11-7z"/></svg>`; }
  _pauseIcon() { return `<svg width="24" height="24" viewBox="0 0 24 24" fill="white"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>`; }

  _setPlayIcon() {
    this.playBtn.node().innerHTML = this._playIcon();
    this.centerTime.attr('fill', 'rgba(255,255,255,0.35)');
  }
  _setPauseIcon() {
    this.playBtn.node().innerHTML = this._pauseIcon();
    this.centerTime.attr('fill', '#fff');
  }

  togglePlay() {
    this.isPlaying ? this.pause() : this.play();
  }

  _showReplayOverlay() {
    this._overlayMode = 'replay';
    // Swap triangle → ↺ text symbol
    this.playOverlay.select('polygon').attr('opacity', 0);
    // Remove any existing replay symbol first
    this.playOverlay.select('.replay-symbol').remove();
    this.playOverlay.append('text')
      .attr('class', 'replay-symbol')
      .attr('x', 0).attr('y', 0)
      .attr('text-anchor', 'middle')
      .attr('dominant-baseline', 'central')
      .attr('font-size', '2.6rem')
      .attr('fill', getCSSVar('--accent1') || this.config.palette[0])
      .style('filter', 'drop-shadow(0 0 6px rgba(255,255,255,0.3))')
      .text('↺');

    this.playOverlay
      .style('pointer-events', 'all')
      .attr('opacity', 0)
      .transition().duration(400).delay(300)
      .attr('opacity', 1);
  }

  _resetOverlayToPlay() {
    this._overlayMode = 'play';
    this.playOverlay.select('.replay-symbol').remove();
    this.playOverlay.select('polygon').attr('opacity', 1);
  }

  // ── Tooltip helpers ──────────────────────────────────────────────────────────
  _showTooltip(h, count, color, svgX, svgY) {
    const pad = { x: 10, y: 7 };
    const line1 = `${String(h).padStart(2, '0')}:00 – ${String(h + 1).padStart(2, '0')}:00`;
    const line2 = `${count} delay${count !== 1 ? 's' : ''}`;

    this.tooltipLine1
      .attr('x', pad.x)
      .attr('y', pad.y + 11)
      .attr('fill', color)
      .text(line1);

    this.tooltipLine2
      .attr('x', pad.x)
      .attr('y', pad.y + 11 + 18)
      .text(line2);

    const l1w = this.tooltipLine1.node().getBBox().width;
    const l2w = this.tooltipLine2.node().getBBox().width;
    const bw = Math.max(l1w, l2w) + pad.x * 2;
    const bh = 11 + 18 + pad.y * 2;

    this.tooltipBg
      .attr('width', bw)
      .attr('height', bh);

    const W = this.config.width;
    let tx = svgX + 14;
    if (tx + bw > W - 10) tx = svgX - bw - 14;
    let ty = svgY - bh / 2;
    if (ty < 5) ty = 5;

    this.tooltip
      .attr('transform', `translate(${tx},${ty})`)
      .transition().duration(150)
      .attr('opacity', 1);
  }

  _hideTooltip() {
    this.tooltip.transition().duration(200).attr('opacity', 0);
  }

  // ── Playback ─────────────────────────────────────────────────────────────────
  play() {
    clearTimeout(this.animTimer);

    if (this.frameIdx >= this.totalFrames - 1) {
      this.frameIdx = 0;
      this.clearPetals();
    }

    this.isPlaying = true;
    this._setPauseIcon();

    this.seekTo(this.frameIdx);

    const msPerFrame = 1000 / this.fps;

    const tick = () => {
      if (!this.isPlaying) return;

      if (this.frameIdx < this.totalFrames - 1) {
        this.seekTo(this.frameIdx + 1);
        this.animTimer = setTimeout(tick, msPerFrame);
      } else {
        this.isPlaying = false;
        clearTimeout(this.animTimer);
        this._setPlayIcon();
        this._showReplayOverlay();
      }
    };

    this.animTimer = setTimeout(tick, msPerFrame);
  }

  pause() {
    this.isPlaying = false;
    clearTimeout(this.animTimer);
    clearTimeout(this.petalTimer);
    this._setPlayIcon();
  }

  replay() {
    this.pause();
    this.clearPetals();
    this.frameIdx = 0;
    this.trackFill.style('width', '0%');
    this.thumb.style('left', '0%');
    this.scrubber.property('value', 0);
    this.timeDisplay.text('0:00');
    this.centerTime.text('00:00');
    this.updateHand(0, false);
    this.annoG.attr('opacity', 0).attr('transform', 'translate(0,0)');
    this.rushBracket.attr('opacity', 0);
    // Show the overlay again on replay — back in play mode
    this._resetOverlayToPlay();
    this.playOverlay
      .style('pointer-events', 'all')
      .transition().duration(300).attr('opacity', 1);
  }

  seekTo(frame, animated = true) {
    frame = Math.max(0, Math.min(frame, this.totalFrames - 1));

    const prevFrame = this.frameIdx;
    this.frameIdx = frame;

    if (prevFrame > frame) {
      this.clearPetals();
    }

    const pct = (frame / (this.totalFrames - 1)) * 100;
    this.scrubber.property('value', frame);
    this.trackFill.style('width', `${pct}%`);
    this.thumb.style('left', `${pct}%`);
    this.timeDisplay.text(`${frame}:00`);

    if (frame === 0) {
      this.clearPetals();
      this.centerTime.text('00:00');
      this.updateHand(0, false);
    } else {
      const drawnUpTo = Math.min(frame - 1, 23);
      const handHour = frame;
      this.renderPetalsUpTo(drawnUpTo);
      this.updateHand(handHour, animated);
      this.centerTime.text(`${String(Math.min(frame, 23)).padStart(2, '0')}:00`);
    }

    const showAnno = frame >= 18;
    const currentOpacity = +this.annoG.attr('opacity');
    if (showAnno && currentOpacity === 0) {
      this.annoG
        .attr('transform', 'translate(0,20)')
        .transition().duration(700)
        .ease(d3_vis2.easeBackOut.overshoot(1.4))
        .attr('opacity', 1)
        .attr('transform', 'translate(0,0)');
      this.rushBracket.transition().duration(700).attr('opacity', 1);
    } else if (!showAnno && currentOpacity !== 0) {
      this.annoG.attr('opacity', 0).attr('transform', 'translate(0,0)');
      this.rushBracket.attr('opacity', 0);
    }
  }

  // ── Rendering ────────────────────────────────────────────────────────────────
  clearPetals() {
    this.petalG.selectAll('*').remove();
  }

  renderPetalsUpTo(upToHour) {
    const { clockRadius, innerRadius } = this.config;

    for (let h = 0; h <= upToHour; h++) {
      const count = this.hourCounts[h];
      const petalR = innerRadius + (clockRadius - innerRadius) * Math.sqrt(count / (this.maxCount || 1));
      const start = this.hourToArcAngle(h);
      const end = this.hourToArcAngle(h + 1);
      const color = this.colorForHour(h, count);
      const id = `petal-${h}`;

      const existing = this.petalG.select(`#${id}`);
      if (!existing.empty()) continue;

      const arc = d3_vis2.arc()
        .innerRadius(innerRadius)
        .startAngle(start)
        .endAngle(end);

      const path = this.petalG.append('path')
        .attr('id', id)
        .attr('d', arc.outerRadius(innerRadius)())
        .attr('fill', color)
        .attr('stroke', '#111')
        .attr('stroke-width', 1.2)
        .attr('opacity', 0);

      path.transition().duration(450)
        .ease(d3_vis2.easeBackOut.overshoot(0.6))
        .attr('opacity', 1)
        .attrTween('d', () => {
          const rInterp = d3_vis2.interpolateNumber(innerRadius, petalR);
          return t => arc.outerRadius(rInterp(t))();
        });

      path.style('cursor', 'pointer')
        .on('mouseover', (event) => {
          const hsl = d3_vis2.hsl(color);
          hsl.l = Math.min(0.9, hsl.l + 0.15);
          path.attr('fill', hsl.formatHex());

          const svgEl = this.svg.node();
          const pt = svgEl.createSVGPoint();
          pt.x = event.clientX;
          pt.y = event.clientY;
          const svgPt = pt.matrixTransform(svgEl.getScreenCTM().inverse());

          this._showTooltip(h, count, color, svgPt.x, svgPt.y);
          this.centerTime.text(`${String(h).padStart(2, '0')}:00`);
        })
        .on('mousemove', (event) => {
          const svgEl = this.svg.node();
          const pt = svgEl.createSVGPoint();
          pt.x = event.clientX;
          pt.y = event.clientY;
          const svgPt = pt.matrixTransform(svgEl.getScreenCTM().inverse());
          this._showTooltip(h, count, color, svgPt.x, svgPt.y);
        })
        .on('mouseout', () => {
          path.attr('fill', color);
          this._hideTooltip();
          const displayH = Math.min(this.frameIdx, 23);
          this.centerTime.text(`${String(displayH).padStart(2, '0')}:00`);
        });
    }

    if (upToHour >= 0) {
      this.petalG.selectAll('path').attr('stroke-width', 1.2);
      this.petalG.select(`#petal-${upToHour}`).attr('stroke', '#fff').attr('stroke-width', 2);
    }
  }

  // ── Hand drag ────────────────────────────────────────────────────────────────
  _setupHandDrag(clockG, cx, cy) {
    let dragging = false;

    const svgToClockAngle = (clientX, clientY) => {
      const svgEl = this.svg.node();
      const pt = svgEl.createSVGPoint();
      pt.x = clientX; pt.y = clientY;
      const p = pt.matrixTransform(svgEl.getScreenCTM().inverse());
      return Math.atan2(p.x - cx, -(p.y - cy));
    };

    const angleToHour = (angle) => {
      const norm = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      return norm / (Math.PI * 2) * 24;
    };

    const onMove = (clientX, clientY) => {
      if (!dragging) return;
      const angle = svgToClockAngle(clientX, clientY);
      const rawHour = angleToHour(angle);
      const snappedHour = Math.round(rawHour) % 24;

      if (this.isPlaying) this.pause();

      const targetFrame = snappedHour === 0 ? 0 : snappedHour;
      this.seekTo(targetFrame, false);
    };

    const onStart = () => {
      dragging = true;
      // Hide overlay when user drags the hand
      this.playOverlay.transition().duration(200).attr('opacity', 0)
        .on('end', () => this.playOverlay.style('pointer-events', 'none'));
      this.handG.style('cursor', 'grabbing');
      this.handTip.style('cursor', 'grabbing');
      this.handG.style('transition', 'none');
    };

    const onEnd = () => {
      dragging = false;
      this.handG.style('cursor', 'default');
      this.handTip.style('cursor', 'grab');
    };

    this.handG.node().addEventListener('mousedown', (e) => {
      e.preventDefault();
      onStart();
    });

    this.handG.node().addEventListener('touchstart', (e) => {
      e.preventDefault();
      onStart();
    }, { passive: false });

    const svgEl = this.svg.node();

    svgEl.addEventListener('mousemove', (e) => {
      if (dragging) onMove(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', onEnd);

    svgEl.addEventListener('touchmove', (e) => {
      if (dragging && e.touches[0]) {
        e.preventDefault();
        onMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    }, { passive: false });
    window.addEventListener('touchend', onEnd);
  }

  updateHand(hour, animated = true) {
    const deg = (hour / 24) * 360;
    const duration = animated ? Math.max(150, (1000 / this.fps) * 0.6) : 0;
    this.handG
      .style('transition', `transform ${duration}ms cubic-bezier(0.4, 0, 0.2, 1)`)
      .style('transform', `rotate(${deg}deg)`);
    this.handLine.attr('opacity', 1);
    this.handDot.attr('opacity', 1);
    this.handTip.attr('opacity', 1);
    return duration;
  }

  // ── Data ──────────────────────────────────────────────────────────────────────
  processData(rawData) {
    const counts = new Array(24).fill(0);
    rawData.forEach(d => {
      if (d && d.Time) {
        const h = parseInt(d.Time.split(':')[0]);
        if (!isNaN(h) && h >= 0 && h < 24) counts[h]++;
      }
    });
    this.hourCounts = counts;
    this.maxCount = Math.max(...counts, 1);
    this.maxLabel && this.maxLabel.text(`${this.maxCount}+ delays`);
    return counts;
  }

  init(data) {
    this.processData(data);
    this.pause();
    this.clearPetals();

    this.frameIdx = 0;
    this.trackFill.style('width', '0%');
    this.thumb.style('left', '0%');
    this.scrubber.property('value', 0);
    this.timeDisplay.text('0:00');
    this._setPlayIcon();

    this.centerTime.text('00:00');
    this.updateHand(0, false);

    // Reset overlay to "play" mode and fade it in
    this._resetOverlayToPlay();
    this.playOverlay
      .style('pointer-events', 'all')
      .attr('opacity', 0)
      .transition().duration(500).delay(150)
      .attr('opacity', 1);
  }
}

// ── Bootstrap ────────────────────────────────────────────────────────────────
async function initTimeDelayVis() {
  try {
    if (!document.getElementById('dm-mono-font')) {
      const link = document.createElement('link');
      link.id = 'dm-mono-font';
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500;700&display=swap';
      document.head.appendChild(link);
    }

    const yearSelect = document.querySelector('#yearSelectVis2');
    const getYear = () => yearSelect ? yearSelect.value : '2025';

    const data = await d3_vis2.csv(`data/ttc-subway-delay-${getYear()}.csv`);

    const visualizer = new NightingaleTimeVis('#vis2', clockConfig);

    const vis2Section = document.querySelector('#vis2-section');
    if (!vis2Section) { console.error('vis2-section not found'); return; }

    let initialized = false;

    const observer = new MutationObserver(() => {
      const isActive = vis2Section.classList.contains('active');
      if (isActive && !initialized) {
        initialized = true;
        setTimeout(() => visualizer.init(data), 120);
      }
    });
    observer.observe(vis2Section, { attributes: true, attributeFilter: ['class'] });

    // ── Spacebar toggles play/pause when this section is active ──────────────
    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Space') return;
      if (!vis2Section.classList.contains('active')) return;
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      e.preventDefault();
      visualizer.playOverlay.transition().duration(200).attr('opacity', 0)
        .on('end', () => visualizer.playOverlay.style('pointer-events', 'none'));
      visualizer.togglePlay();
    });

    if (vis2Section.classList.contains('active')) {
      setTimeout(() => visualizer.init(data), 120);
      initialized = true;
    }

    if (yearSelect) {
      yearSelect.addEventListener('change', async () => {
        try {
          const newData = await d3_vis2.csv(`data/ttc-subway-delay-${getYear()}.csv`);
          visualizer.init(newData);
        } catch (err) {
          console.error('vis2 year change error:', err);
        }
      });
    }

  } catch (err) {
    console.error('vis2 error:', err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTimeDelayVis);
} else {
  initTimeDelayVis();
}