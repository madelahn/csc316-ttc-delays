    const sections = document.querySelectorAll('.vis-section');
    let currentSection = 0;
    let previousSection = 0;

    const prevBtn = document.getElementById('prev-btn');
    const nextBtn = document.getElementById('next-btn');
    const indicator = document.getElementById('section-indicator');

    function updateNavigation(direction) {
        const oldSection = sections[previousSection];
        const newSection = sections[currentSection];

        // Remove all transition classes
        sections.forEach(section => {
            section.classList.remove('active', 'slide-out-left', 'slide-out-right', 'slide-in-left', 'slide-in-right');
        });

        // Set up the slide direction
        if (direction === 'next') {
            // Old section slides out to the left
            oldSection.classList.add('slide-out-left');
            // New section slides in from the right
            newSection.classList.add('slide-in-right');
        } else {
            // Old section slides out to the right
            oldSection.classList.add('slide-out-right');
            // New section slides in from the left
            newSection.classList.add('slide-in-left');
        }

        // Make new section visible
        newSection.style.display = 'block';

        // Trigger reflow
        newSection.offsetHeight;

        // Start the animation
        setTimeout(() => {
            newSection.classList.remove('slide-in-left', 'slide-in-right');
            newSection.classList.add('active');
        }, 50);

        // Hide old section after animation
        setTimeout(() => {
            oldSection.style.display = 'none';
        }, 600); // Match CSS transition duration

        // Update indicator
        indicator.textContent = `${currentSection + 1} of ${sections.length}`;

        // Update button states
        prevBtn.disabled = currentSection === 0;
        nextBtn.disabled = currentSection === sections.length - 1;

        // Update previousSection
        previousSection = currentSection;

        // Scroll to top
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    prevBtn.addEventListener('click', () => {
        if (currentSection > 0) {
            currentSection--;
            updateNavigation('prev');
        }
    });

    nextBtn.addEventListener('click', () => {
        if (currentSection < sections.length - 1) {
            currentSection++;
            updateNavigation('next');
        }
    });

    // Init - show first section
    sections.forEach((section, index) => {
        if (index === 0) {
            section.style.display = 'block';
            section.classList.add('active');
        } else {
            section.style.display = 'none';
        }
    });
    indicator.textContent = `1 of ${sections.length}`;
    prevBtn.disabled = true;

    // Accent bar animation
    const accentBar = d3.select('#accent-bar');
    const barWidth = 1400;

    accentBar.selectAll('*')
        .attr('transform', `translate(-${barWidth}, 0)`)
        .transition()
        .duration(1200)
        .ease(d3.easeQuadOut)
        .attr('transform', 'translate(0, 0)');