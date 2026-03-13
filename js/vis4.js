(function() {

    const lineMapper = { "1": "YU", "2": "BD", "4": "SHP" };

    const stationOrders = {
        "1": ["VAUGHAN MC STATION", "HIGHWAY 407 STATION", "PIONEER VILLAGE STATION", "YORK UNIVERSITY STATION", "FINCH WEST STATION", "DOWNSVIEW PARK STATION", "SHEPPARD WEST STATION", "WILSON STATION", "YORKDALE STATION", "LAWRENCE WEST STATION", "GLENCAIRN STATION", "EGLINTON WEST STATION", "ST CLAIR WEST STATION", "DUPONT STATION", "SPADINA YUS STATION", "ST GEORGE YUS STATION", "MUSEUM STATION", "QUEEN'S PARK STATION", "ST PATRICK STATION", "OSGOODE STATION", "ST ANDREW STATION", "UNION STATION", "KING STATION", "QUEEN STATION", "DUNDAS STATION", "COLLEGE STATION", "WELLESLEY STATION", "BLOOR STATION", "ROSEDALE STATION", "SUMMERHILL STATION", "ST CLAIR STATION", "DAVISVILLE STATION", "EGLINTON STATION", "LAWRENCE STATION", "YORK MILLS STATION", "SHEPPARD-YONGE STATION", "NORTH YORK CENTRE STATION", "FINCH STATION"],
        "2": ["KIPLING STATION", "ISLINGTON STATION", "ROYAL YORK STATION", "OLD MILL STATION", "JANE STATION", "RUNNYMEDE STATION", "HIGH PARK STATION", "KEELE STATION", "DUNDAS WEST STATION", "LANSDOWNE STATION", "DUFFERIN STATION", "OSSINGTON STATION", "CHRISTIE STATION", "BATHURST STATION", "SPADINA BD STATION", "ST GEORGE BD STATION", "BAY STATION", "YONGE BD STATION", "SHERBOURNE STATION", "CASTLE FRANK STATION", "BROADVIEW STATION", "CHESTER STATION", "PAPE STATION", "DONLANDS STATION", "GREENWOOD STATION", "COXWELL STATION", "WOODBINE STATION", "MAIN STREET STATION", "VICTORIA PARK STATION", "WARDEN STATION", "KENNEDY BD STATION"],
        "4": ["SHEPPARD-YONGE STATION", "BAYVIEW STATION", "BESSARION STATION", "LESLIE STATION", "DON MILLS STATION"]
    };

    const margin = { top: 120, right: 200, bottom: 50, left: 120 },
        size = 1000 - margin.left - margin.right;

    const totalW = size + margin.left + margin.right;
    const totalH = size + margin.top + margin.bottom;

    const svg = d3.select("#propagation-matrix")
        .attr("viewBox", `0 0 ${totalW} ${totalH}`)
        .attr("preserveAspectRatio", "xMidYMid meet")
        .attr("width", "100%")
        .append("g")
        .attr("transform", `translate(${margin.left},${margin.top})`);

    const tooltip = d3.select("body").append("div")
        .attr("class", "vis4-tooltip")
        .style("position", "absolute")
        .style("background", "rgba(10,10,18,0.96)")
        .style("color", "white")
        .style("padding", "12px 16px")
        .style("border-radius", "8px")
        .style("pointer-events", "none")
        .style("display", "none")
        .style("z-index", "2000")
        .style("border", "1px solid rgba(248,195,0,0.35)")
        .style("font-size", "13px")
        .style("max-width", "300px")
        .style("line-height", "1.6")
        .style("box-shadow", "0 4px 20px rgba(0,0,0,0.6)");

    const ZERO_COLOR = "#111118";

    let currentThreshold = 0;

    function cleanName(name) {
        return name.replace(" STATION", "").replace(" YUS", "").replace(" BD", "");
    }

    function drawLegend(colorScale, maxVal) {
        svg.selectAll(".matrix-legend").remove();
        svg.selectAll("defs").remove();

        const legendHeight = 200;
        const legendWidth = 18;

        const legendG = svg.append("g")
            .attr("class", "matrix-legend")
            .attr("transform", `translate(${size + 85}, 20)`);

        const legendScale = d3.scaleLinear()
            .domain([0, maxVal])
            .range([legendHeight, 0]);

        const legendAxis = d3.axisRight(legendScale)
            .ticks(6)
            .tickFormat(d3.format("d"));

        const defs = svg.append("defs");
        const linearGradient = defs.append("linearGradient")
            .attr("id", "matrix-gradient")
            .attr("x1", "0%").attr("y1", "100%")
            .attr("x2", "0%").attr("y2", "0%");

        linearGradient.selectAll("stop")
            .data(d3.range(0, 1.01, 0.05))
            .enter().append("stop")
            .attr("offset", d => (d * 100) + "%")
            .attr("stop-color", d => d === 0 ? ZERO_COLOR : colorScale(d * maxVal));

        legendG.append("rect")
            .attr("width", legendWidth)
            .attr("height", legendHeight)
            .attr("rx", 3)
            .style("fill", "url(#matrix-gradient)");

        const axisG = legendG.append("g")
            .attr("transform", `translate(${legendWidth}, 0)`)
            .call(legendAxis);

        axisG.selectAll("text").style("fill", "#e8e8e8").style("font-size", "11px");
        axisG.selectAll("line").style("stroke", "#555");
        axisG.select(".domain").style("stroke", "#555");

        legendG.append("text")
            .attr("transform", "rotate(-90)")
            .attr("y", -16)
            .attr("x", -legendHeight / 2)
            .attr("text-anchor", "middle")
            .style("font-size", "12px")
            .style("fill", "#e8e8e8")
            .style("letter-spacing", "0.03em")
            .text("Co-occurring delays (within 30 min)");
    }

    function createThresholdControl() {
        if (!document.getElementById("threshold-control")) {
            const sectionText = document.querySelector("#vis4-section .control-group");
            const wrapper = document.createElement("div");
            wrapper.id = "threshold-control";
            wrapper.innerHTML = `
                <label for="threshold-slider" class="vis4-threshold-label">Hide pairs with less than</label>
                <input type="range" id="threshold-slider" min="0" max="20" value="0" step="1" class="vis4-slider">
                <span id="threshold-value" class="vis4-threshold-value">0 co-occurring delays</span>
            `;
            sectionText.appendChild(wrapper);
        }
    }

    d3.csv("data/ttc-subway-delay-2025.csv").then(data => {
        const parseTime = d3.timeParse("%Y-%m-%d %H:%M");
        data.forEach(d => { d.datetime = parseTime(`${d.Date} ${d.Time}`); });

        createThresholdControl();

        function populateStationDropdown(lineId) {
            const stationSelect = d3.select("#station-selector");
            stationSelect.selectAll("option").remove();
            stationSelect.append("option").attr("value", "All").text("All Stations");
            stationOrders[lineId].forEach(station => {
                stationSelect.append("option").attr("value", station).text(cleanName(station));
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
                    const d_j = filteredData[j];
                    const diffMinutes = (d_j.datetime - d_i.datetime) / (1000 * 60);
                    if (diffMinutes > 30) break;
                    if (d_i.Station !== d_j.Station) {
                        const key = `${d_i.Station}||${d_j.Station}`;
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

            // Update slider max to half the max value so the slider is useful
            const sliderMax = Math.max(5, Math.floor(maxVal * 0.5));
            d3.select("#threshold-slider").attr("max", sliderMax);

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

            // TTC brand colour scale: near-black → dark red → TTC red → TTC yellow
            const color = d3.scaleLinear()
                .domain([1, maxVal * 0.25, maxVal * 0.65, maxVal])
                .range(["#f8c300", "#da251d", "#b01818", "#5a0808"])
                .interpolate(d3.interpolateLab);

            function getCellColor(d) {
                if (d.value === 0 || d.value < currentThreshold) return ZERO_COLOR;
                return color(d.value);
            }

            // Crosshair layer sits below cells
            const crosshairLayer = svg.append("g").attr("class", "crosshair-layer");
            const cellLayer = svg.append("g").attr("class", "cell-layer");

            const cells = cellLayer.selectAll("rect.cell")
                .data(matrixDataToDraw)
                .join("rect")
                .attr("class", "cell")
                .attr("x", d => scaleX(d.target))
                .attr("y", d => scaleY(d.source))
                .attr("width", scaleX.bandwidth())
                .attr("height", scaleY.bandwidth())
                .style("fill", d => getCellColor(d))
                .on("mouseover", function(_event, d) {
                    // Crosshair highlight
                    crosshairLayer.selectAll("*").remove();
                    if (selectedStation === "All") {
                        crosshairLayer.append("rect")
                            .attr("x", 0)
                            .attr("y", scaleY(d.source))
                            .attr("width", size)
                            .attr("height", scaleY.bandwidth())
                            .style("fill", "rgba(255,255,255,0.055)")
                            .style("pointer-events", "none");
                        crosshairLayer.append("rect")
                            .attr("x", scaleX(d.target))
                            .attr("y", 0)
                            .attr("width", scaleX.bandwidth())
                            .attr("height", yHeight)
                            .style("fill", "rgba(255,255,255,0.055)")
                            .style("pointer-events", "none");
                    }

                    // Dim cells not in the hovered row or column
                    cells.style("opacity", c =>
                        (c.source === d.source || c.target === d.target) ? 1 : 0.2
                    );

                    // Tooltip
                    const srcName = cleanName(d.source);
                    const tgtName = cleanName(d.target);
                    let detail;
                    if (d.value === 0) {
                        detail = `<span style="color:#777">No co-occurring delays between these stations.</span>`;
                    } else if (d.value < currentThreshold) {
                        detail = `<span style="color:#777">Below current threshold (${d.value} occurrence${d.value === 1 ? "" : "s"}).</span>`;
                    } else {
                        const intensity = d.value >= maxVal * 0.65 ? "strong" : d.value >= maxVal * 0.25 ? "moderate" : "weak";
                        detail = `<b style="color:#f8c300;font-size:15px">${d.value} times</b>
                            <span style="color:#ccc"> — a delay at <b style="color:#fff">${srcName}</b>
                            was followed by a delay at <b style="color:#fff">${tgtName}</b>
                            within 30 minutes.</span>`;
                    }

                    tooltip.style("display", "block").html(`
                        <div style="font-weight:700;font-size:11px;margin-bottom:8px;color:#f8c300;letter-spacing:0.08em;text-transform:uppercase">Delay Cascade</div>
                        <div style="margin-bottom:2px"><span style="color:#777;font-size:11px">FROM</span>&nbsp;&nbsp;<b>${srcName}</b></div>
                        <div style="margin-bottom:10px"><span style="color:#777;font-size:11px">TO </span>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<b>  ${tgtName}</b></div>
                        <div style="border-top:1px solid rgba(255,255,255,0.12);padding-top:8px;font-size:12px">${detail}</div>
                    `);
                })
                .on("mousemove", (event) => {
                    tooltip
                        .style("left", (event.pageX + 16) + "px")
                        .style("top", (event.pageY - 16) + "px");
                })
                .on("mouseout", function() {
                    crosshairLayer.selectAll("*").remove();
                    cells.style("opacity", 1);
                    tooltip.style("display", "none");
                });

            // Axes
            const topAxis = svg.append("g")
                .call(d3.axisTop(scaleX).tickFormat(d => cleanName(d)));
            topAxis.selectAll("text")
                .attr("transform", "rotate(-40)")
                .style("text-anchor", "start")
                .style("font-size", "10px")
                .style("fill", "#e8e8e8");
            topAxis.selectAll("line").style("stroke", "#333");
            topAxis.select(".domain").style("stroke", "#333");

            const leftAxis = svg.append("g")
                .call(d3.axisLeft(scaleY).tickFormat(d => cleanName(d)));
            leftAxis.selectAll("text")
                .style("font-size", selectedStation === "All" ? "11px" : "13px")
                .style("fill", "#e8e8e8");
            leftAxis.selectAll("line").style("stroke", "#333");
            leftAxis.select(".domain").style("stroke", "#333");

            drawLegend(color, maxVal);

            // Threshold slider — re-wire each redraw so it targets the current cells
            d3.select("#threshold-slider").on("input", function() {
                currentThreshold = +this.value;
                d3.select("#threshold-value").text(
                    `${currentThreshold} co-occurring delay${currentThreshold === 1 ? "" : "s"}`
                );
                cells.style("fill", d => getCellColor(d));
            });
        }

        d3.select("#line-selector").property("value", "1");
        d3.select("#station-selector").property("value", "All");
        populateStationDropdown("1");
        updateMatrix("1", "All");

        d3.select("#line-selector").on("change", function() {
            currentThreshold = 0;
            d3.select("#threshold-slider").property("value", 0);
            d3.select("#threshold-value").text("0 co-occurring delays");
            populateStationDropdown(this.value);
            updateMatrix(this.value, "All");
        });

        d3.select("#station-selector").on("change", function() {
            const currentLine = d3.select("#line-selector").property("value");
            updateMatrix(currentLine, this.value);
        });
    });

})();
