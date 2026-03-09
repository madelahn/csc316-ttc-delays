// HELPED HEAVILY BY GEMINI
const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Read shared colour palette from CSS variables
const vis1Style = getComputedStyle(document.documentElement);
const vis1Color = vis1Style.getPropertyValue('--vis1').trim(); // low counts
const vis1Color2 = vis1Style.getPropertyValue('--vis2').trim(); // mid counts
const vis1Color3 = vis1Style.getPropertyValue('--vis3').trim(); // trend line
const vis1Color4 = vis1Style.getPropertyValue('--vis4').trim(); // high counts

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
    .attr("y", -15)
    .attr("text-anchor", "middle")
    .attr("font-size", "16px")
    .attr("fill", "#f3f3f3")
    .attr("font-weight", "bold"); // Fixed font-width to font-weight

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

    const colorScale = d3.scaleLinear()
        .domain([0, globalMax / 2, globalMax])
        .range([vis1Color, vis1Color2, vis1Color4]);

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
                .attr("stroke", vis1Color3)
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
