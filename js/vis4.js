(function() { // Start of private scope

    const lineMapper = { "1": "YU", "2": "BD", "4": "SHP" };

    const stationOrders = {
        "1": ["VAUGHAN MC STATION", "HIGHWAY 407 STATION", "PIONEER VILLAGE STATION", "YORK UNIVERSITY STATION", "FINCH WEST STATION", "DOWNSVIEW PARK STATION", "SHEPPARD WEST STATION", "WILSON STATION", "YORKDALE STATION", "LAWRENCE WEST STATION", "GLENCAIRN STATION", "EGLINTON WEST STATION", "ST CLAIR WEST STATION", "DUPONT STATION", "SPADINA YUS STATION", "ST GEORGE YUS STATION", "MUSEUM STATION", "QUEEN'S PARK STATION", "ST PATRICK STATION", "OSGOODE STATION", "ST ANDREW STATION", "UNION STATION", "KING STATION", "QUEEN STATION", "DUNDAS STATION", "COLLEGE STATION", "WELLESLEY STATION", "BLOOR STATION", "ROSEDALE STATION", "SUMMERHILL STATION", "ST CLAIR STATION", "DAVISVILLE STATION", "EGLINTON STATION", "LAWRENCE STATION", "YORK MILLS STATION", "SHEPPARD-YONGE STATION", "NORTH YORK CENTRE STATION", "FINCH STATION"],
        "2": ["KIPLING STATION", "ISLINGTON STATION", "ROYAL YORK STATION", "OLD MILL STATION", "JANE STATION", "RUNNYMEDE STATION", "HIGH PARK STATION", "KEELE STATION", "DUNDAS WEST STATION", "LANSDOWNE STATION", "DUFFERIN STATION", "OSSINGTON STATION", "CHRISTIE STATION", "BATHURST STATION", "SPADINA BD STATION", "ST GEORGE BD STATION", "BAY STATION", "YONGE BD STATION", "SHERBOURNE STATION", "CASTLE FRANK STATION", "BROADVIEW STATION", "CHESTER STATION", "PAPE STATION", "DONLANDS STATION", "GREENWOOD STATION", "COXWELL STATION", "WOODBINE STATION", "MAIN STREET STATION", "VICTORIA PARK STATION", "WARDEN STATION", "KENNEDY BD STATION"],
        "4": ["SHEPPARD-YONGE STATION", "BAYVIEW STATION", "BESSARION STATION", "LESLIE STATION", "DON MILLS STATION"]
    };

    // Increased right margin to 180 to allow more space for the legend
    const margin = { top: 120, right: 180, bottom: 50, left: 160 },
        size = 1000 - margin.left - margin.right;

    const svg = d3.select("#propagation-matrix")
        .attr("width", size + margin.left + margin.right)
        .attr("height", size + margin.top + margin.bottom)
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    const tooltip = d3.select("body").append("div")
        .style("position", "absolute")
        .style("background", "rgba(0,0,0,0.9)")
        .style("color", "white")
        .style("padding", "10px")
        .style("border-radius", "5px")
        .style("pointer-events", "none")
        .style("display", "none")
        .style("z-index", "2000");

    function drawLegend(colorScale, maxVal) {
        svg.selectAll(".matrix-legend").remove();

        const legendHeight = 200;
        const legendWidth = 20;

        // Moved legendG translation further right (size + 80)
        const legendG = svg.append("g")
            .attr("class", "matrix-legend")
            .attr("transform", `translate(${size + 80}, 20)`);

        const legendScale = d3.scaleLinear()
            .domain([0, maxVal])
            .range([legendHeight, 0]);

        // Increased tick count to 10 for more marks
        const legendAxis = d3.axisRight(legendScale)
            .ticks(10)
            .tickFormat(d3.format("d"));

        const defs = svg.append("defs");
        const linearGradient = defs.append("linearGradient")
            .attr("id", "matrix-gradient")
            .attr("x1", "0%").attr("y1", "100%")
            .attr("x2", "0%").attr("y2", "0%");

        linearGradient.selectAll("stop")
            .data(d3.range(0, 1.1, 0.1))
            .enter().append("stop")
            .attr("offset", d => (d * 100) + "%")
            .attr("stop-color", d => colorScale(d * maxVal));

        legendG.append("rect")
            .attr("width", legendWidth)
            .attr("height", legendHeight)
            .style("fill", "url(#matrix-gradient)");

        const axisG = legendG.append("g")
            .attr("transform", `translate(${legendWidth}, 0)`)
            .call(legendAxis);

        axisG.selectAll("text").style("fill", "#fff");
        axisG.selectAll("line").style("stroke", "#fff");
        axisG.select(".domain").style("stroke", "#fff");

        // "Incidents" label: Closer to legend bar, white color
        legendG.append("text")
            .attr("transform", "rotate(-90)")
            .attr("y", -12)
            .attr("x", -legendHeight / 2)
            .attr("text-anchor", "middle")
            .style("font-size", "12px")
            .style("fill", "#fff")
            .text("Incidents");
    }

    d3.csv("data/ttc-subway-delay-2025.csv").then(data => {
        const parseTime = d3.timeParse("%Y-%m-%d %H:%M");
        data.forEach(d => { d.datetime = parseTime(`${d.Date} ${d.Time}`); });

        function populateStationDropdown(lineId) {
            const stationSelect = d3.select("#station-selector");
            stationSelect.selectAll("option").remove();
            stationSelect.append("option").attr("value", "All").text("All Stations");

            stationOrders[lineId].forEach(station => {
                const cleanedName = station.replace(" STATION", "").replace(" YUS", "").replace(" BD", "");
                stationSelect.append("option").attr("value", station).text(cleanedName);
            });
        }

        function updateMatrix(lineId, selectedStation = "All") {
            svg.selectAll("*").remove();
            const csvLineCode = lineMapper[lineId];
            const currentOrder = stationOrders[lineId];
            const filteredData = data.filter(d => d.Line === csvLineCode && d.datetime)
                .sort((a, b) => a.datetime - b.datetime);

            let propagationCounts = {};
            filteredData.forEach((d_i, i) => {
                for (let j = i + 1; j < filteredData.length; j++) {
                    let d_j = filteredData[j];
                    let diffMinutes = (d_j.datetime - d_i.datetime) / (1000 * 60);
                    if (diffMinutes > 30) break;
                    if (d_i.Station !== d_j.Station) {
                        let key = `${d_i.Station}||${d_j.Station}`;
                        propagationCounts[key] = (propagationCounts[key] || 0) + 1;
                    }
                }
            });

            const matrixData = [];
            currentOrder.forEach(s_i => {
                currentOrder.forEach(s_j => {
                    matrixData.push({ source: s_i, target: s_j, value: propagationCounts[`${s_i}||${s_j}`] || 0 });
                });
            });

            const maxVal = d3.max(matrixData, d => d.value) || 1;

            let matrixDataToDraw = matrixData;
            let yDomain = currentOrder;
            let yHeight = size;

           if (selectedStation !== "All") {
                matrixDataToDraw = matrixData.filter(d => d.source === selectedStation);
                yDomain = [selectedStation];
                yHeight = 100;
            }

            const scaleX = d3.scaleBand().domain(currentOrder).range([0, size]).padding(0.05);
            const scaleY = d3.scaleBand().domain(yDomain).range([0, yHeight]).padding(0.05);

            const root = document.documentElement;
            const visColors = ['--vis1', '--vis2', '--vis3', '--vis4', '--vis5']
                .map(v => getComputedStyle(root).getPropertyValue(v).trim());
            const color = d3.scaleLinear()
                .domain([0, maxVal*0.25, maxVal*0.5, maxVal*0.75, maxVal])
                .range(visColors)
                .interpolate(d3.interpolateLab);

            svg.selectAll("rect.cell")
                .data(matrixDataToDraw)
                .join("rect")
                .attr("class", "cell")
                .attr("x", d => scaleX(d.target))
                .attr("y", d => scaleY(d.source))
                .attr("width", scaleX.bandwidth())
                .attr("height", scaleY.bandwidth())
                .style("fill", d => d.value === 0 ? "#f9f9f9" : color(d.value))
                .on("mouseover", (event, d) => {
                    tooltip.style("display", "block").html(`
                        <b>From:</b> ${d.source.replace(" STATION", "")}<br>
                        <b>To:</b> ${d.target.replace(" STATION", "")}<br>
                        <b>Frequency:</b> ${d.value}
                    `);
                })
                .on("mousemove", (event) => {
                    tooltip.style("left", (event.pageX + 15) + "px").style("top", (event.pageY - 15) + "px");
                })
                .on("mouseout", () => tooltip.style("display", "none"));

            svg.append("g").call(d3.axisTop(scaleX).tickFormat(d => d.replace(" STATION", "").replace(" YUS", "").replace(" BD", "")))
                .selectAll("text").attr("transform", "rotate(-45)").style("text-anchor", "start");

            svg.append("g").call(d3.axisLeft(scaleY).tickFormat(d => d.replace(" STATION", "").replace(" YUS", "").replace(" BD", "")));

            drawLegend(color, maxVal);
        }
        populateStationDropdown("1");
        updateMatrix("1", "All");

        d3.select("#line-selector").on("change", function() {
            populateStationDropdown(this.value);
            updateMatrix(this.value, "All");
        });

        d3.select("#station-selector").on("change", function() {
            const currentLine = d3.select("#line-selector").property("value");
            updateMatrix(currentLine, this.value);
        });
    });

})();