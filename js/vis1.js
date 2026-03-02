d3.csv("data/ttc-subway-delay-2025.csv").then(data => {
    data.forEach(d => {
        d.date = new Date(d.Date);
        d.month = d.date.getMonth(); 
        d.delay = +d["Min Delay"];
    });

    // Below were inspired by Claude
    const monthlyAvg = d3.rollup(data, 
        v => d3.mean(v, d => d.delay), 
        d => d.month
    );

    const monthData = Array.from(monthlyAvg, ([month, avg]) => ({
        month, avg
    })).sort((a, b) => a.month - b.month);

    drawVis1(monthData);
});

function drawVis1(data) {
    const w = 500, h = 620;
    const radius = Math.min(w, h) / 2 - 40;

    const svg = d3.select("#vis1")
        .append("svg")
        .attr("width", w)
        .attr("height", h)
        .append("g")
        .attr("transform", `translate(${w/2},${h/2})`);

    const monthNames = ["January","February","March","April","May","June",
                        "July","August","September","October","November","December"];

    // Equal slices (one per month)
    const pie = d3.pie()
        .value(1)           // equal-sized slices
        .sort(null)         // keep month order
        .startAngle(-Math.PI / 2)  // start at top
        .endAngle(3 * Math.PI / 2);

    const arc = d3.arc()
        .innerRadius(0)
        .outerRadius(radius);

    // Heatmap color scale
    const extent = d3.extent(data, d => d.avg);
    const root = document.documentElement;
    const visColors = ['--vis1', '--vis2', '--vis3', '--vis4', '--vis5']
        .map(v => getComputedStyle(root).getPropertyValue(v).trim());
    const [min, max] = extent;
    const color = d3.scaleLinear()
        .domain([min, min*0.75+max*0.25, (min+max)/2, min*0.25+max*0.75, max])
        .range(visColors)
        .interpolate(d3.interpolateLab);

    const arcs = pie(data);


    svg.selectAll("path")
        .data(arcs)
        .join("path")
        .attr("d", arc)
        .attr("fill", d => color(d.data.avg))
        .attr("stroke", "#ffffff")
        .attr("stroke-width", 1.5);

    // Labels (month name + avg), helped by Claude
    svg.selectAll("text")
        .data(arcs)
        .join("text")
        .attr("transform", d => {
            const [x, y] = arc.centroid(d);
            // Push labels outward
            const factor = 1.6;
            return `translate(${x * factor},${y * factor})`;
        })
        .attr("text-anchor", "middle")
        .each(function(d) {
            const el = d3.select(this);
            el.append("tspan")
                .attr("x", 0)
                .attr("font-weight", "bold")
                .text(monthNames[d.data.month]);
            el.append("tspan")
                .attr("x", 0)
                .attr("dy", "1.2em")
                .attr("font-size", "11px")
                .text(d.data.avg.toFixed(2) + " mins");
        });


    svg.append("text")
        .attr("y", radius + 60)       
        .attr("text-anchor", "middle")
        .attr("font-size", "14px")
        .attr("fill", "#ffffff")
        .text("Based on 2025 TTC Subway Delay Data");
        
}