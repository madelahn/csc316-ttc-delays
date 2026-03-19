// HELPED HEAVILY BY GEMINI
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Read shared colour palette from CSS variables
const vis1Colour = getCSSVar('--vis1');
const vis1Colour2 = getCSSVar('--vis2');
const vis1Colour3 = getCSSVar('--vis3');
const vis1Colour4 = getCSSVar('--vis4');
const vis1Colour5 = getCSSVar('--vis5');

// 1. Create the SVG Container
const svg = d3.select("#vis1")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

// 2. Initialize Scales and Axes Groups
const xScale = d3.scaleBand()
    .domain(monthNames)
    .range([0, width])
    .padding(0.2);


const globalMax = 950; 

const yScale = d3.scaleLinear()
    .range([height, 0])
    .domain([0, globalMax]);

const xAxisGroup = svg.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xScale));

// Y-Axis Title
svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("y", -margin.left + 15) // Pushes it left into the margin
    .attr("x", -(height / 2))     // Centers it vertically
    .attr("text-anchor", "middle")
    .attr("font-size", "12px")
    .attr("font-weight", "bold")
    .attr("fill", "#f3f3f3")
    .text("Number of Delays"); // Updated text

// GRADIENT LEGEND 
const legendWidth = 280;
const legendHeight = 18;
const padding = 15

//
const legendSvg = d3.select("#vis1-legend")
    .append("svg")
    .attr("width", legendWidth + (padding * 2))
    .attr("height", 60)
    .style("display", "block")
    .style("margin", "0 auto")
    .append("g")
    .attr("transform", `translate(${padding}, 0)`);

const defs = legendSvg.append("defs");
const linearGradient = defs.append("linearGradient")
    .attr("id", "vis1-gradient")
    .attr("x1", "0%").attr("y1", "0%")
    .attr("x2", "100%").attr("y2", "0%");

// These colors MUST match your new colorScale in updateChart!
// ONLY changing the legend colors so they match the visual of the chart
linearGradient.append("stop").attr("offset", "0%").attr("stop-color", vis1Colour5); 
linearGradient.append("stop").attr("offset", "50%").attr("stop-color", vis1Colour3);
linearGradient.append("stop").attr("offset", "100%").attr("stop-color", vis1Colour); 

legendSvg.append("rect")
    .attr("width", legendWidth)
    .attr("height", legendHeight)
    .attr("rx", 4) 
    .style("fill", "url(#vis1-gradient)");

const legendScale = d3.scaleLinear()
        .domain([400, globalMax]) // <-- Change the 0 to 400 here!
        .range([0, legendWidth]);

const legendAxis = d3.axisBottom(legendScale)
    .ticks(5)
    .tickSize(5);

const legendAxisGroup = legendSvg.append("g")
    .attr("transform", `translate(0, ${legendHeight})`)
    .call(legendAxis);

legendAxisGroup.selectAll("text")
    .style("fill", "#f3f3f3")
    .style("font-size", "12px");

legendAxisGroup.selectAll(".domain").style("stroke", "none"); 
legendAxisGroup.selectAll(".tick line").style("stroke", "#f3f3f3");

legendSvg.append("text")
    .attr("x", 0)
    .attr("y", legendHeight + 38)
    .attr("font-size", "12px")
    .attr("fill", "#f3f3f3")
    .style("text-anchor", "start")
    .text("Fewer Delays");

legendSvg.append("text")
    .attr("x", legendWidth)
    .attr("y", legendHeight + 38)
    .attr("font-size", "12px")
    .attr("fill", "#f3f3f3")
    .style("text-anchor", "end")
    .text("More Delays");


const yAxisGroup = svg.append("g");

// Group to hold the bars, line, and text labels
const barsGroup = svg.append("g");
const lineGroup = svg.append("g"); 
const labelsGroup = svg.append("g");

// Line generator now points to 'd.count'
const lineGenerator = d3.line()
    .x(d => xScale(d.monthName) + xScale.bandwidth() / 2) // Center of the bar
    .y(d => yScale(d.count))                              // Top of the bar
    .curve(d3.curveLinear);

// Title
const chartTitle = svg.append("text")
    .attr("x", width / 2)
    .attr("class", "vis-title")
    .attr("y", -10)
    .attr("text-anchor", "middle")
    .attr("fill", "#f3f3f3")
    .attr("font-weight", "bold");

// 3. Data Loading Function
function loadData(year) {
    d3.csv(`data/ttc-subway-delay-${year}.csv`).then(data => {
        
        const validDelays = [];
        data.forEach(d => {
            const minDelay = +d["Min Delay"];
            if (minDelay > 0) { // Filter out 0-minute delays
                const dateObj = new Date(d.Date);
                validDelays.push({
                    month: dateObj.getMonth(),
                    delay: minDelay
                });
            }
        });

        // Group by month and COUNT incidents (v.length)
        const monthlyCounts = d3.rollup(validDelays, 
            v => v.length, 
            d => d.month
        );

        // Map into an array, ensuring all 12 months exist
        const monthData = d3.range(12).map(month => ({
            month: month,
            monthName: monthNames[month],
            count: monthlyCounts.get(month) || 0 // Default to 0 if no data
        }));

        updateChart(monthData, year);
    });
}

// 4. The Update Pattern
function updateChart(data, year) {

    // Animate the Y-Axis
    yAxisGroup.transition().duration(750).call(d3.axisLeft(yScale));

    const minBaseline = 400; // Shift the start of the spectrum

    const colorScale = d3.scaleLinear()
        .domain([minBaseline, (minBaseline + globalMax) / 2, globalMax])
        .range([vis1Colour5, vis1Colour3, vis1Colour])
        .clamp(true); // Prevents colors from breaking if a value drops below 400

    // Data Join for Rectangles (Bars)
    barsGroup.selectAll("rect")
        .data(data, d => d.month)
        .join(
            enter => enter.append("rect")
                .attr("x", d => xScale(d.monthName))
                .attr("y", height) 
                .attr("width", xScale.bandwidth())
                .attr("height", 0)
                .attr("fill", d => colorScale(d.count))
                .call(enter => enter.transition().duration(750)
                    .attr("y", d => yScale(d.count))
                    .attr("height", d => height - yScale(d.count))),
            update => update
                .call(update => update.transition().duration(750)
                    .attr("y", d => yScale(d.count))
                    .attr("height", d => height - yScale(d.count))
                    .attr("fill", d => colorScale(d.count))),
            exit => exit.remove()
        );

    // Data Join for the Trend Line
    lineGroup.selectAll(".trend-line")
        .data([data]) 
        .join(
            enter => enter.append("path")
                .attr("class", "trend-line")
                .attr("fill", "none")
                .attr("stroke", vis1Colour5)
                .attr("stroke-width", 2.5)
                .attr("d", lineGenerator)
                .attr("opacity", 0) 
                .call(enter => enter.transition().duration(750)
                    .attr("opacity", 1)), 
            update => update
                .call(update => update.transition().duration(750)
                    .attr("d", lineGenerator)), 
            exit => exit.remove()
        );

    // Data Join for Text Labels (Numbers on top of bars)
    labelsGroup.selectAll("text")
        .data(data, d => d.month)
        .join(
            enter => enter.append("text")
                .attr("x", d => xScale(d.monthName) + xScale.bandwidth() / 2)
                .attr("y", height)
                .attr("text-anchor", "middle")
                .attr("font-size", "11px")
                .attr("fill", "#f3f3f3") // Changed to match your Y-axis title color
                .text(d => d.count > 0 ? d.count : "") // Integer instead of decimals
                .call(enter => enter.transition().duration(750)
                    .attr("y", d => yScale(d.count) - 5)),
            update => update
                .call(update => update.transition().duration(750)
                    .text(d => d.count > 0 ? d.count : "")
                    .attr("y", d => yScale(d.count) - 5)),
            exit => exit.remove()
        );

    // Update Title
    chartTitle.text(`Total Subway Disruptions in ${year}`);
}

// 5. Event Listener for Dropdown
d3.select("#yearSelect").on("change", function() {
    loadData(this.value);
});

// 6. Initial Load — called by nav when this section becomes active
function initVis1() {
    setTimeout(() => loadData("2025"), 400);
}

// If vis1-section is already the active section when this script loads, initialize now
if (document.getElementById('vis1-section')?.classList.contains('active')) {
    initVis1();
}
