const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Read shared colour palette from CSS variables
const vis1Colour  = getCSSVar('--vis1');
const vis1Colour2 = getCSSVar('--vis2');
const vis1Colour3 = getCSSVar('--vis3');
const vis1Colour4 = getCSSVar('--vis4');
const vis1Colour5 = getCSSVar('--vis5');

// State
let cachedMonthData = [];
let cachedTempData  = null;
let cachedYear      = '2025';
let tempVisible     = false;

const globalMax    = 950;
const minBaseline  = 400;   // colour gradient starts here

// Bar colour scale: low count → vis5 (green), mid → vis3 (yellow), high → vis1 (red)
const barColorScale = d3.scaleLinear()
    .domain([minBaseline, (minBaseline + globalMax) / 2, globalMax])
    .range([vis1Colour5, vis1Colour3, vis1Colour])
    .clamp(true);

// Temperature colour scale for dots/tooltip (blue=cold → red=warm)
const tempColorScale = d3.scaleSequential(d3.interpolateRdYlBu)
    .domain([28, -15]);

// ─── SVG ─────────────────────────────────────────────────────────────────────
const svg = d3.select("#vis1")
    .append("svg")
    .attr("width",  width  + margin.left + margin.right)
    .attr("height", height + margin.top  + margin.bottom)
    .append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

// ─── Scales ──────────────────────────────────────────────────────────────────
const xScale = d3.scaleBand()
    .domain(monthNames)
    .range([0, width])
    .padding(0.2);

const yScale = d3.scaleLinear()
    .domain([0, globalMax])
    .range([height, 0]);

// ─── Axes ─────────────────────────────────────────────────────────────────────
const xAxisGroup = svg.append("g")
    .attr("transform", `translate(0,${height})`)
    .call(d3.axisBottom(xScale));

const yAxisGroup = svg.append("g")
    .call(d3.axisLeft(yScale));

function styleAxes() {
    xAxisGroup.selectAll("text").attr("fill", "#f3f3f3");
    xAxisGroup.selectAll(".domain, .tick line").attr("stroke", "#555");
    yAxisGroup.selectAll("text").attr("fill", "#f3f3f3");
    yAxisGroup.selectAll(".domain, .tick line").attr("stroke", "#555");
}
styleAxes();

// ─── Axis label ───────────────────────────────────────────────────────────────
svg.append("text")
    .attr("transform", "rotate(-90)")
    .attr("y", -margin.left + 15)
    .attr("x", -(height / 2))
    .attr("text-anchor", "middle")
    .attr("font-size", "12px")
    .attr("font-weight", "bold")
    .attr("fill", "#f3f3f3")
    .text("Number of Delays");

// ─── Filters ──────────────────────────────────────────────────────────────────
const defs = svg.append("defs");
const tempShadowFilter = defs.append("filter")
    .attr("id", "temp-shadow")
    .attr("x", "-20%").attr("y", "-20%")
    .attr("width", "140%").attr("height", "140%");
tempShadowFilter.append("feDropShadow")
    .attr("dx", 0).attr("dy", 0)
    .attr("stdDeviation", 4)
    .attr("flood-color", "#00e5ff")
    .attr("flood-opacity", 0.7);

// ─── Drawing groups ───────────────────────────────────────────────────────────
const barsGroup     = svg.append("g");
const tempLineGroup = svg.append("g").attr("opacity", 0);
const labelsGroup   = svg.append("g");

// ─── Correlation annotation (top-right, shown when temp is visible) ───────────
const corrText = svg.append("text")
    .attr("x", width - 4)
    .attr("y", 14)
    .attr("text-anchor", "end")
    .attr("font-size", "11px")
    .attr("fill", "#00e5ff")
    .attr("opacity", 0);

// ─── Chart title ─────────────────────────────────────────────────────────────
const chartTitle = svg.append("text")
    .attr("x", width / 2)
    .attr("class", "vis-title")
    .attr("y", -10)
    .attr("text-anchor", "middle")
    .attr("fill", "#f3f3f3")
    .attr("font-weight", "bold");

// ─── SVG tooltip (appended last → always on top) ─────────────────────────────
const tooltip = svg.append("g")
    .attr("pointer-events", "none")
    .attr("opacity", 0);

const tooltipBg = tooltip.append("rect")
    .attr("rx", 6).attr("ry", 6)
    .attr("fill", "rgba(20,20,20,0.93)")
    .attr("stroke", "rgba(255,255,255,0.15)")
    .attr("stroke-width", 1);

const ttLines = [0, 1, 2, 3].map(() =>
    tooltip.append("text").attr("font-size", "12px").attr("fill", "#f3f3f3")
);

// ─── Helpers ──────────────────────────────────────────────────────────────────
function pearsonR(xs, ys) {
    if (xs.length < 2) return null;
    const mx = d3.mean(xs), my = d3.mean(ys);
    const num = d3.sum(xs.map((x, i) => (x - mx) * (ys[i] - my)));
    const den = Math.sqrt(
        d3.sum(xs.map(x => (x - mx) ** 2)) *
        d3.sum(ys.map(y => (y - my) ** 2))
    );
    return den === 0 ? null : num / den;
}

// Normalise temperature to the delay y-axis [5 %–90 % of globalMax].
// Keeps cold low and warm high on the chart — so when bars are tall (cold months)
// the temperature line sits low, making the inverse relationship visually obvious.
function normTemps(tempArr) {
    const vals  = tempArr.map(t => t.avgTemp).filter(v => v != null);
    if (!vals.length) return tempArr;
    const lo = d3.min(vals), hi = d3.max(vals), range = hi - lo || 1;
    return tempArr.map(d => ({
        ...d,
        normTemp: d.avgTemp != null
            ? globalMax * 0.05 + ((d.avgTemp - lo) / range) * (globalMax * 0.85)
            : null
    }));
}

const normTempLineGen = d3.line()
    .defined(d => d.normTemp != null)
    .x(d => xScale(d.monthName) + xScale.bandwidth() / 2)
    .y(d => yScale(d.normTemp))
    .curve(d3.curveMonotoneX);

// ─── Tooltip ──────────────────────────────────────────────────────────────────
function showTooltip(d, totalDelays, barX, barY) {
    const pad   = { x: 10, y: 8 };
    const lineH = 18;
    const pct   = totalDelays > 0 ? ((d.count / totalDelays) * 100).toFixed(1) : "0.0";

    const lines = [
        { text: `${d.monthName} ${cachedYear}`,  color: "#ffffff", bold: true  },
        { text: `${d.count} delays`,             color: "#f3f3f3", bold: false },
        { text: `${pct}% of ${cachedYear}`,      color: "#888888", bold: false },
    ];
    if (d.avgTemp != null) {
        lines.push({ text: `Avg temp: ${d.avgTemp}°C`, color: tempColorScale(d.avgTemp), bold: false });
    }

    const boxW = 160;
    const boxH = pad.y * 2 + lineH * lines.length;

    ttLines.forEach((tl, i) => {
        if (i < lines.length) {
            tl.text(lines[i].text)
                .attr("fill",        lines[i].color)
                .attr("font-weight", lines[i].bold ? "bold" : "normal")
                .attr("x",  pad.x)
                .attr("y",  pad.y + lineH * i + 12)
                .attr("opacity", 1);
        } else {
            tl.attr("opacity", 0);
        }
    });

    tooltipBg.attr("width", boxW).attr("height", boxH);

    const tx = barX + xScale.bandwidth() + 8 + boxW > width
        ? barX - boxW - 6
        : barX + xScale.bandwidth() + 6;
    const ty = Math.max(0, Math.min(height - boxH, barY - boxH / 2));

    tooltip.attr("transform", `translate(${tx},${ty})`).attr("opacity", 1);
}

function hideTooltip() {
    tooltip.attr("opacity", 0);
}

// ─── Legend ───────────────────────────────────────────────────────────────────
function drawLegend() {
    const container = d3.select("#vis1-legend");
    container.html("");

    const legendWidth  = 280;
    const legendHeight = 18;
    const padding      = 15;
    const totalWidth   = legendWidth + padding * 2;
    const svgH         = tempVisible ? 80 : 60;

    const legendSvg = container.append("svg")
        .attr("width",  totalWidth)
        .attr("height", svgH)
        .style("display", "block")
        .style("margin", "0 auto")
        .append("g")
        .attr("transform", `translate(${padding}, 0)`);

    // Gradient bar (delay count)
    const defs = legendSvg.append("defs");
    const grad = defs.append("linearGradient")
        .attr("id", "vis1-gradient")
        .attr("x1", "0%").attr("x2", "100%");
    grad.append("stop").attr("offset",   "0%").attr("stop-color", vis1Colour5);
    grad.append("stop").attr("offset",  "50%").attr("stop-color", vis1Colour3);
    grad.append("stop").attr("offset", "100%").attr("stop-color", vis1Colour);

    legendSvg.append("rect")
        .attr("width", legendWidth).attr("height", legendHeight)
        .attr("rx", 4).style("fill", "url(#vis1-gradient)");

    const legendScale = d3.scaleLinear()
        .domain([minBaseline, globalMax]).range([0, legendWidth]);
    const legendAxisGroup = legendSvg.append("g")
        .attr("transform", `translate(0, ${legendHeight})`)
        .call(d3.axisBottom(legendScale).ticks(5).tickSize(5));

    legendAxisGroup.selectAll("text").style("fill", "#f3f3f3").style("font-size", "12px");
    legendAxisGroup.selectAll(".domain").style("stroke", "none");
    legendAxisGroup.selectAll(".tick line").style("stroke", "#f3f3f3");

    legendSvg.append("text").attr("x", 0).attr("y", legendHeight + 36)
        .attr("font-size", "12px").attr("fill", "#f3f3f3")
        .style("text-anchor", "start").text("Fewer Delays");
    legendSvg.append("text").attr("x", legendWidth).attr("y", legendHeight + 36)
        .attr("font-size", "12px").attr("fill", "#f3f3f3")
        .style("text-anchor", "end").text("More Delays");

    // Temperature line indicator (shown below when active)
    if (tempVisible) {
        const row2 = legendSvg.append("g")
            .attr("transform", `translate(${legendWidth / 2 - 75}, 64)`);
        row2.append("line")
            .attr("x1", 0).attr("y1", 9).attr("x2", 22).attr("y2", 9)
            .attr("stroke", "#00e5ff").attr("stroke-width", 2)
            .attr("stroke-dasharray", "6,3");
        row2.append("circle").attr("cx", 11).attr("cy", 9).attr("r", 3)
            .attr("fill", "#00e5ff");
        row2.append("text").attr("x", 28).attr("y", 12)
            .attr("font-size", "12px").attr("fill", "#00e5ff")
            .text("Avg temp (scaled)");
    }
}

// ─── Weather fetch ────────────────────────────────────────────────────────────
async function fetchWeather(year) {
    const url =
        `https://archive-api.open-meteo.com/v1/archive` +
        `?latitude=43.70&longitude=-79.42` +
        `&start_date=${year}-01-01&end_date=${year}-12-31` +
        `&daily=temperature_2m_mean&timezone=America%2FToronto`;
    try {
        const json = await d3.json(url);
        if (!json?.daily?.temperature_2m_mean) return null;
        const buckets = Array.from({ length: 12 }, () => ({ sum: 0, n: 0 }));
        json.daily.time.forEach((dateStr, i) => {
            const m   = new Date(dateStr).getMonth();
            const val = json.daily.temperature_2m_mean[i];
            if (val != null) { buckets[m].sum += val; buckets[m].n++; }
        });
        return buckets.map((b, i) => ({
            month: i, monthName: monthNames[i],
            avgTemp: b.n > 0 ? Math.round(b.sum / b.n * 10) / 10 : null
        }));
    } catch {
        return null;
    }
}

// ─── Main update ──────────────────────────────────────────────────────────────
function updateChart(monthData, year) {
    const totalDelays = d3.sum(monthData, d => d.count);

    const withTemp = monthData.map(d => ({
        ...d,
        avgTemp: cachedTempData?.find(t => t.month === d.month)?.avgTemp ?? null
    }));

    // ── Axes ──────────────────────────────────────────────────────────────────
    xAxisGroup.transition().duration(750).call(d3.axisBottom(xScale));
    yAxisGroup.transition().duration(750).call(d3.axisLeft(yScale));
    styleAxes();

    // ── Bars (count gradient) ──────────────────────────────────────────────────
    barsGroup.selectAll("rect")
        .data(monthData, d => d.month)
        .join(
            enter => enter.append("rect")
                .attr("x",      d => xScale(d.monthName))
                .attr("y",      height)
                .attr("width",  xScale.bandwidth())
                .attr("height", 0)
                .attr("rx",     2)
                .attr("fill",   d => barColorScale(d.count))
                .call(enter => enter.transition().duration(750)
                    .attr("y",      d => yScale(d.count))
                    .attr("height", d => height - yScale(d.count))),
            update => update
                .call(update => update.transition().duration(750)
                    .attr("fill",   d => barColorScale(d.count))
                    .attr("y",      d => yScale(d.count))
                    .attr("height", d => height - yScale(d.count))),
            exit => exit.transition().duration(400)
                .attr("height", 0).attr("y", height).remove()
        );

    barsGroup.selectAll("rect")
        .on("mouseover", function(_event, d) {
            d3.select(this).attr("opacity", 0.75);
            showTooltip(
                withTemp.find(w => w.month === d.month),
                totalDelays,
                xScale(d.monthName), yScale(d.count)
            );
        })
        .on("mouseout", function() {
            d3.select(this).attr("opacity", 1);
            hideTooltip();
        });

    // ── Count labels ──────────────────────────────────────────────────────────
    labelsGroup.selectAll("text")
        .data(monthData, d => d.month)
        .join(
            enter => enter.append("text")
                .attr("x",           d => xScale(d.monthName) + xScale.bandwidth() / 2)
                .attr("y",           height)
                .attr("text-anchor", "middle")
                .attr("font-size",   "11px")
                .attr("fill",        "#f3f3f3")
                .text(d => d.count > 0 ? d.count : "")
                .call(enter => enter.transition().duration(750)
                    .attr("y", d => yScale(d.count) - 5)),
            update => update
                .call(update => update.transition().duration(750)
                    .text(d => d.count > 0 ? d.count : "")
                    .attr("y", d => yScale(d.count) - 5)),
            exit => exit.remove()
        );

    // ── Temperature normalised line ───────────────────────────────────────────
    if (cachedTempData) {
        const normed = normTemps(withTemp);

        tempLineGroup.selectAll(".temp-line")
            .data([normed])
            .join(
                enter => enter.append("path")
                    .attr("class",            "temp-line")
                    .attr("fill",             "none")
                    .attr("stroke",           "#00e5ff")
                    .attr("stroke-width",     2)
                    .attr("stroke-dasharray", "6,3")
                    .attr("filter",           "url(#temp-shadow)")
                    .attr("d",                normTempLineGen),
                update => update
                    .call(u => u.transition().duration(750).attr("d", normTempLineGen)),
                exit => exit.remove()
            );

        tempLineGroup.selectAll(".temp-dot")
            .data(normed.filter(d => d.normTemp != null), d => d.month)
            .join(
                enter => enter.append("circle")
                    .attr("class",        "temp-dot")
                    .attr("cx",           d => xScale(d.monthName) + xScale.bandwidth() / 2)
                    .attr("cy",           d => yScale(d.normTemp))
                    .attr("r",            3.5)
                    .attr("fill",         d => tempColorScale(d.avgTemp))
                    .attr("stroke",       "#00e5ff")
                    .attr("stroke-width", 1),
                update => update
                    .call(u => u.transition().duration(750)
                        .attr("cx", d => xScale(d.monthName) + xScale.bandwidth() / 2)
                        .attr("cy", d => yScale(d.normTemp))),
                exit => exit.remove()
            );

        tempLineGroup.selectAll(".temp-dot")
            .on("mouseover", function(_event, d) {
                d3.select(this).attr("r", 5.5);
                const bar = monthData.find(m => m.month === d.month);
                showTooltip({ ...bar, avgTemp: d.avgTemp },
                    totalDelays, xScale(d.monthName), yScale(bar.count));
            })
            .on("mouseout", function() {
                d3.select(this).attr("r", 3.5);
                hideTooltip();
            });

        // Pearson r annotation
        const pairs = withTemp.filter(d => d.avgTemp != null);
        const r = pearsonR(pairs.map(d => d.avgTemp), pairs.map(d => d.count));
        if (r != null) {
            const relation = r < -0.3 ? "delays ↑ as temp ↓"
                           : r >  0.3 ? "delays ↑ as temp ↑"
                           : "weak correlation";
            corrText.text(`r = ${r.toFixed(2)}  (${relation})`)
                .transition().duration(400).attr("opacity", 1);
        }
    } else {
        corrText.transition().duration(300).attr("opacity", 0);
    }

    chartTitle.text(`Total Subway Disruptions in ${year}`);
    drawLegend();
}

// ─── Temperature toggle ───────────────────────────────────────────────────────
function setTempVisible(visible) {
    tempVisible = visible;
    tempLineGroup.transition().duration(400).attr("opacity", visible ? 1 : 0);
    if (!visible) corrText.transition().duration(300).attr("opacity", 0);
    else if (cachedTempData) corrText.transition().duration(300).attr("opacity", 1);
    d3.select("#btn-temp").classed("active", visible);
    drawLegend();
}

d3.select("#btn-temp").on("click", function() {
    setTempVisible(!tempVisible);
});

// ─── Data loading ─────────────────────────────────────────────────────────────
function loadData(year) {
    Promise.all([
        d3.csv(`data/ttc-subway-delay-${year}.csv`),
        fetchWeather(year)
    ]).then(([data, tempData]) => {
        const validDelays = [];
        data.forEach(d => {
            if (+d["Min Delay"] > 0)
                validDelays.push({ month: new Date(d.Date).getMonth() });
        });

        const monthlyCounts = d3.rollup(validDelays, v => v.length, d => d.month);
        const monthData = d3.range(12).map(month => ({
            month,
            monthName: monthNames[month],
            count:     monthlyCounts.get(month) || 0
        }));

        cachedMonthData = monthData;
        cachedTempData  = tempData;
        cachedYear      = year;

        updateChart(monthData, year);
    });
}

// ─── Year dropdown ─────────────────────────────────────────────────────────────
d3.select("#yearSelect").on("change", function() {
    loadData(this.value);
});

// ─── Initial load ─────────────────────────────────────────────────────────────
function initVis1() {
    setTimeout(() => loadData("2025"), 400);
}

if (document.getElementById('vis1-section')?.classList.contains('active')) {
    initVis1();
}
