const sections = document.querySelectorAll('.vis-section');
let currentSection = 0;
let previousSection = 0;

const prevBtn = document.getElementById('prev-btn');
const nextBtn = document.getElementById('next-btn');
const indexContainer = document.getElementById('section-index');

const mainContainer = document.querySelector('main');


function getIndexFromHash() {
	const hash = window.location.hash.replace('#', '');

	if (!hash) return 0;

	// If numeric hash (#3)
	if (!isNaN(parseInt(hash))) {
		const index = parseInt(hash) - 1;
		return (index >= 0 && index < sections.length) ? index : 0;
	}

	// If ID-based hash (#vis3-section)
	const target = document.getElementById(hash);
	if (!target) return 0;

	return Array.from(sections).indexOf(target);
}


function buildSectionIndex() {
	let first = true;
	sections.forEach((section, i) => {
		if (section.dataset.navHidden) return;

		if (!first) {
			const sep = document.createElement('span');
			sep.className = 'section-index-sep';
			sep.textContent = '•';
			sep.setAttribute('aria-hidden', 'true');
			indexContainer.appendChild(sep);
		}
		first = false;

		const label = section.dataset.title || `Section ${i + 1}`;
		const item = document.createElement('button');
		item.classList.add('section-index-item');
		item.dataset.sectionIndex = i;
		item.textContent = label;

		item.addEventListener('click', () => {
			goToSection(i);
		});

		indexContainer.appendChild(item);
	});
}


function goToSection(newIndex, direction = null) {
	if (newIndex < 0 || newIndex >= sections.length) return;
	if (newIndex === currentSection) return;

	previousSection = currentSection;
	currentSection = newIndex;

	if (!direction) {
		direction = newIndex > previousSection ? 'next' : 'prev';
	}

	updateNavigation(direction);
}


function updateNavigation(direction) {
	const oldSection = sections[previousSection];
	const newSection = sections[currentSection];

	window.location.hash = currentSection + 1;

	// Snap to top
	window.scrollTo(0, 0);

	// Adjust container height
	const sectionHeight = newSection.dataset.navHidden
		? window.innerHeight
		: newSection.scrollHeight;
	mainContainer.style.height = sectionHeight + 'px';

	// Reset classes
	sections.forEach(s =>
		s.classList.remove(
			'active',
			'slide-out-left',
			'slide-out-right',
			'slide-in-left',
			'slide-in-right'
		)
	);

	// Apply slide classes
	if (direction === 'next') {
		oldSection.classList.add('slide-out-left');
		newSection.classList.add('slide-in-right');
	} else {
		oldSection.classList.add('slide-out-right');
		newSection.classList.add('slide-in-left');
	}

	newSection.style.display = 'block';

	setTimeout(() => {
		newSection.classList.remove('slide-in-left', 'slide-in-right');
		newSection.classList.add('active');

		triggerVisAnimation(currentSection);
	}, 50);

	setTimeout(() => {
		if (oldSection !== newSection) oldSection.style.display = 'none';
	}, 600);

	prevBtn.style.visibility = currentSection === 0 ? 'hidden' : 'visible';
	nextBtn.style.visibility = currentSection === sections.length - 1 ? 'hidden' : 'visible';

	const indexItems = document.querySelectorAll('.section-index-item');
	indexItems.forEach((item) => {
		item.classList.toggle('active', parseInt(item.dataset.sectionIndex) === currentSection);
	});
}


prevBtn.addEventListener('click', () => {
	goToSection(currentSection - 1, 'prev');
});

nextBtn.addEventListener('click', () => {
	goToSection(currentSection + 1, 'next');
});


document.addEventListener('keydown', (e) => {
	if (e.key === 'ArrowRight') {
		goToSection(currentSection + 1, 'next');
	} else if (e.key === 'ArrowLeft') {
		goToSection(currentSection - 1, 'prev');
	}
});


window.addEventListener('hashchange', () => {
	const newIndex = getIndexFromHash();
	if (newIndex !== currentSection) {
		goToSection(newIndex);
	}
});


function init() {
	buildSectionIndex();
	currentSection = getIndexFromHash();
	previousSection = currentSection;

	sections.forEach((section, index) => {
		if (index === currentSection) {
			section.classList.add('no-transition');
			section.style.display = 'block';
			section.classList.add('active');

			requestAnimationFrame(() => {
				requestAnimationFrame(() => {
					section.classList.remove('no-transition');
				});
			});

			mainContainer.style.height = (section.dataset.navHidden
				? window.innerHeight
				: section.scrollHeight) + 'px';
		} else {
			section.style.display = 'none';
		}
	});

	prevBtn.style.visibility = currentSection === 0 ? 'hidden' : 'visible';
	nextBtn.style.visibility = currentSection === sections.length - 1 ? 'hidden' : 'visible';

	const indexItems = document.querySelectorAll('.section-index-item');
	indexItems.forEach((item) => {
		item.classList.toggle('active', parseInt(item.dataset.sectionIndex) === currentSection);
	});

	// Accent bar animation
	const accentBar = d3.select('#accent-bar');
	const barWidth = 1400;

	accentBar.selectAll('*')
		.attr('transform', `translate(-${barWidth}, 0)`)
		.transition()
		.duration(1200)
		.ease(d3.easeQuadOut)
		.attr('transform', 'translate(0, 0)');
}

init();
