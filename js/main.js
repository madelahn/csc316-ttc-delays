const margin = { top: 40, right: 30, bottom: 50, left: 60 };
const width = 800 - margin.left - margin.right;
const height = 450 - margin.top - margin.bottom;

function createSvg(selector) {
    return d3.select(selector)
        .append("svg")
        .attr("width", width + margin.left + margin.right)
        .attr("height", height + margin.top + margin.bottom)
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);
}

// Load data, then initialize all visualizations
// d3.csv("data/transit.csv").then(data => {
//     drawVis1(data);
//     drawVis2(data);
//     drawVis3(data);
//     drawVis4(data);
//     drawVis5(data);
// });

const animationsPlayed = new Set();

function triggerVisAnimation(sectionIndex) {
    if (animationsPlayed.has(sectionIndex)) return;
    animationsPlayed.add(sectionIndex);

    const section = document.querySelectorAll('.vis-section')[sectionIndex];
    if (!section) return;

    if (section.id === 'intro') {
        initRailAnimation();
    }

    if (section.id === 'vis1-section') {
        initVis1();
    }
}