function initRailAnimation() {
	const W = window.innerWidth;
	const H = window.innerHeight;

	const RAIL_COLOR      = 'gray';
	const TRAIN_COLOR     = '#f8c300';
	const RAIL_OPACITY    = 0.15;
	const SLEEPER_OPACITY = 0.15;
	const RAIL_GAP        = 0;
	const SLEEPER_HANG    = 12;
	const SLEEPER_STEP    = 50;
	const RAIL_STROKE     = 10;
	const SLEEPER_STROKE  = 15;
	const DRAW_DURATION   = 1200;

	const svg = d3.select('#intro')
		.insert('svg', ':first-child')
		.attr('id', 'rail-bg')
		.attr('width', W)
		.attr('height', H)
		.style('position', 'absolute')
		.style('top', 0)
		.style('left', 0)
		.style('pointer-events', 'none');

	// Diagonal track: top-left corner of page to stop point at bottom-right.
	const STOP_X = W * 0.80;
	const STOP_Y = H * 0.80;
	const realDiag      = Math.sqrt(STOP_X * STOP_X + STOP_Y * STOP_Y);
	const trackAngle    = Math.atan2(STOP_Y, STOP_X);
	const trackAngleDeg = trackAngle * 180 / Math.PI;

	// Buffer before (0,0) and after stop so rails bleed off-screen cleanly.
	const TRACK_BEFORE = realDiag + 200;
	const TRACK_AFTER  = 200;
	const TRACK_TOTAL  = TRACK_BEFORE + TRACK_AFTER;

	// trackG: y-axis points along the diagonal.
	//   y = 0   →  stop point (STOP_X, STOP_Y) in screen space
	//   y < 0   →  toward top-left (where train enters)
	const trackG = svg.append('g')
		.attr('transform',
			`translate(${STOP_X}, ${STOP_Y}) rotate(${trackAngleDeg - 90})`);

	// Rails — two parallel lines revealed from top-left toward stop
	[-RAIL_GAP, RAIL_GAP].forEach(x => {
		trackG.append('line')
			.attr('x1', x).attr('y1', -TRACK_BEFORE)
			.attr('x2', x).attr('y2',  TRACK_AFTER)
			.attr('stroke', RAIL_COLOR)
			.attr('stroke-width', RAIL_STROKE)
			.attr('opacity', RAIL_OPACITY)
			.attr('stroke-dasharray', TRACK_TOTAL)
			.attr('stroke-dashoffset', TRACK_TOTAL)
			.transition()
			.duration(DRAW_DURATION)
			.ease(d3.easeLinear)
			.attr('stroke-dashoffset', 0);
	});

	// Sleepers — fade in as the rail draw reaches each one
	const sleeperCount = Math.ceil(TRACK_TOTAL / SLEEPER_STEP) + 1;
	for (let i = 0; i < sleeperCount; i++) {
		const y            = -TRACK_BEFORE + i * SLEEPER_STEP;
		const sleeperDelay = (i / sleeperCount) * DRAW_DURATION;
		trackG.append('line')
			.attr('x1', -(RAIL_GAP + SLEEPER_HANG)).attr('y1', y)
			.attr('x2',  (RAIL_GAP + SLEEPER_HANG)).attr('y2', y)
			.attr('stroke', RAIL_COLOR)
			.attr('stroke-width', SLEEPER_STROKE)
			.attr('opacity', 0)
			.transition()
			.delay(sleeperDelay)
			.duration(180)
			.attr('opacity', SLEEPER_OPACITY);
	}

	// Train — inside trackG so positioning uses track-space coordinates
	const NUM_CARS     = 5;
	const CAR_SIZE     = 90;
	const CAR_GAP      = 0;
	const TRAIN_LENGTH = NUM_CARS * CAR_SIZE + (NUM_CARS - 1) * CAR_GAP;
	const TRAIN_DELAY  = DRAW_DURATION + 400;
	const TRAIN_DUR    = 2000;

	const CAR_PATH    = 'M21 7H3c-1.1 0-2 .9-2 2v8h1a2 2 0 1 0 4 0h12a2 2 0 1 0 4 0h1V9a2 2 0 0 0-2-2M7 12H3V9h4zm8 0H9V9h6zm6 0h-4V9h4z';
	const CONNECTOR_W = Math.round((10 / 24) * CAR_SIZE);
	const CONNECTOR_H = 8;
	const CAR_X_OFFSET = -20; // shifts cars off-center in the track's perpendicular axis

	const trainG = trackG.append('g');

	for (let i = 0; i < NUM_CARS; i++) {
		const carY = i * (CAR_SIZE + CAR_GAP);

		// rotate(90,12,12) aligns the car body with the track y-axis,
		// which maps to the diagonal direction in screen space.
		trainG.append('svg')
			.attr('x', -CAR_SIZE / 2 - CAR_X_OFFSET)
			.attr('y', carY)
			.attr('width', CAR_SIZE)
			.attr('height', CAR_SIZE)
			.attr('viewBox', '0 0 24 24')
			.append('g')
				.attr('transform', 'rotate(90, 12, 12)')
				.append('path')
					.attr('fill', TRAIN_COLOR)
					.attr('opacity', 0.75)
					.attr('d', CAR_PATH);

		if (i < NUM_CARS - 1) {
			const junctionY = carY + CAR_SIZE;
			trainG.append('rect')
				.attr('x', -(CONNECTOR_W / 2) / 2 - CAR_X_OFFSET)
				.attr('y', junctionY - CONNECTOR_H / 2)
				.attr('width', CONNECTOR_W / 3)
				.attr('height', CONNECTOR_H)
				.attr('fill', TRAIN_COLOR)
				.attr('opacity', 0.75);
		}
	}

	// Slide train from off-screen top-left to the stop point (y=0 in track-space)
	trainG
		.attr('transform', `translate(0, ${-(TRACK_BEFORE + TRAIN_LENGTH)})`)
		.transition()
		.delay(TRAIN_DELAY)
		.duration(TRAIN_DUR)
		.ease(d3.easeCubicOut)
		.attr('transform', `translate(0, ${-TRAIN_LENGTH})`)
		.on('end', () => {
			// Chat bubble in screen space, to the right of the stop point
			const QM_SIZE = 64;
			const baseY   = STOP_Y - QM_SIZE / 2 - 48;
			const qmSvg   = svg.append('svg')
				.attr('x', STOP_X + CAR_SIZE / 2 - 24)
				.attr('y', baseY)
				.attr('width', QM_SIZE)
				.attr('height', QM_SIZE)
				.attr('viewBox', '0 0 24 24');

			qmSvg.append('path')
				.attr('fill', 'none')
				.attr('stroke', '#da251d')
				.attr('stroke-dasharray', 54)
				.attr('stroke-dashoffset', 54)
				.attr('stroke-linecap', 'round')
				.attr('stroke-linejoin', 'round')
				.attr('stroke-width', 2)
				.attr('d', 'M7 16.82c-2.41 -1.25 -4 -3.39 -4 -5.82c0 -3.87 4.03 -7 9 -7c4.97 0 9 3.13 9 7c0 3.87 -4.03 7 -9 7c-1.85 0 -3.57 -0.43 -5 -1.18Z')
				.transition()
				.duration(300)
				.ease(d3.easeLinear)
				.attr('stroke-dashoffset', 0);

			qmSvg.append('path')
				.attr('fill', '#da251d')
				.attr('opacity', 0)
				.attr('d', 'M5 15.5c1 1 2.5 2 4 2.5c-0.71 -0.24 -1.43 -0.59 -2.09 -1c-0.72 -0.45 -1.39 -0.98 -1.91 -1.5Z')
				.transition()
				.delay(420)
				.duration(100)
				.ease(d3.easeLinear)
				.attr('opacity', 1)
				.attr('d', 'M5 15.5c1 1 2.5 2 4 2.5c-2 2 -5 3 -7 3c2 -2 3 -3.5 3 -5.5Z');

			const exclamG = qmSvg.append('g');

			exclamG.append('path')
				.attr('fill', 'none')
				.attr('stroke', '#da251d')
				.attr('stroke-dasharray', 4)
				.attr('stroke-dashoffset', 4)
				.attr('stroke-linecap', 'round')
				.attr('stroke-linejoin', 'round')
				.attr('stroke-width', 2)
				.attr('d', 'M12 8v2')
				.transition()
				.delay(420)
				.duration(100)
				.ease(d3.easeLinear)
				.attr('stroke-dashoffset', 0);

			exclamG.append('path')
				.attr('fill', 'none')
				.attr('stroke', '#da251d')
				.attr('stroke-dasharray', 4)
				.attr('stroke-dashoffset', 4)
				.attr('stroke-linecap', 'round')
				.attr('stroke-linejoin', 'round')
				.attr('stroke-width', 2)
				.attr('d', 'M12 14v0.01')
				.transition()
				.delay(440)
				.duration(100)
				.ease(d3.easeLinear)
				.attr('stroke-dashoffset', 0)
				.on('end', function bounce() {
					qmSvg.transition()
						.duration(500)
						.ease(d3.easeSinInOut)
						.attr('y', baseY - 8)
						.transition()
						.duration(500)
						.ease(d3.easeSinInOut)
						.attr('y', baseY)
						.on('end', bounce);
				});
		});
}

// Trigger on initial page load if the intro section is already active.
triggerVisAnimation(currentSection);
