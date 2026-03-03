// If using a bundler like Vite, uncomment the next line and remove the window.d3 assignment:
// import * as d3 from 'd3';

/** @typedef {import('d3')} d3 */
/** @type {d3} */
const d3 = window.d3;

/**
 * The four+ letter codes are the actual codes found in the data (e.g. "EUAC").
 */
const delayCodes = {
    "equipment issue": {
        "EUAC": "Air Conditioning", "EUAL": "Alternating Current", "EUATC": "ATC RC&S Equipment", "EUBK": "Brakes", "EUBO": "Body", "EUCA": "Compressed Air", "EUCH": "Chopper Control", "EUCO": "Couplers", "EUDO": "Door Problems - Faulty Equipment", "EUHV": "High Voltage", "EULT": "Lighting System", "EULV": "Low Voltage", "EUNT": "Equipment - No Trouble Found", "EUPI": "Propulsion System", "EUSC": "Speed Control Equipment", "EUTL": "Trainline System", "EUTM": "Traction Motors", "EUTR": "Trucks", "PUATC": "ATC Signals Other", "PUCBI": "Central Logic Controller Failure", "PUCSC": "Signal Control Problem - Signals", "PUCSS": "Central Office Signalling System", "PUSSW": "Track Switch Failure - Signal Related Problem"
    },
    "employee issue": {
        "EUME": "RC&S Maintenance Error - (Human)", "EUOE": "Rail Cars & Shops Opr. Error", "MUCL": "Divisional Clerk Related", "MUESA": "No Operator Immediately Available", "MUIE": "Injured Employee", "MULD": "Labour Dispute - Subway", "MUNOA": "No Operator Immediately Available - Not E.S.A. Related", "MUTD": "Training Department Related Delays", "MUWR": "Work Refusal", "TUATC": "ATC Operator Related", "TUCC": "Transit Control Related Problems", "TUMVS": "Operator Violated Signal", "TUNIP": "Operator Not In Position", "TUOS": "Operator Overshot Platform", "TUSC": "Operator Overspeeding", "TUSUP": "Supervisory Error"
    },
    "passenger issue": {
        "MUD": "Door Problems - Passenger Related", "MUDD": "Door Problems - Debris Related", "MUI": "Injured or ill Customer (On Train) - Transported", "MUIR": "Injured or ill Customer (On Train) - Medical Aid Refused", "MUPAA": "Passenger Assistance Alarm Activated - No Trouble Found", "MUPR1": "Priority One - Train in Contact With Person", "PUTD": "Track Level Debris - Controllable", "PUTDN": "Debris At Track Level - Uncontrollable", "SUAE": "Assault / Employee Involved", "SUAP": "Assault / Patron Involved", "SUBT": "Bomb Threat", "SUDP": "Disorderly Patron", "SUEAS": "Emergency Alarm Station Activation", "SUG": "Graffiti / Scratchiti", "SUO": "Passenger Other", "SUPOL": "Held By Polce - Non-TTC Related", "SUSA": "Sexual Assault", "SUSP": "Suspicious Package", "SUUT": "Unauthorized at Track Level"
    }
}

const global_lowest = 0;
const global_highest = 2000;

// --- Global State ---
let selectedYear = "2024";
let selectedMonth = 0; // 0 means All Months
let selectedHour = -1; // -1 means All Hours
let selectedCauses = ["equipment issue", "employee issue", "passenger issue"];
let selectedStation = null;

/**
 * Generates the DOM structure inside the container so HTML doesn't need to be modified.
 */
function buildDOM() {
  const container = d3.select("#vis5-container");
  container.html(""); // Clear in case of re-render

  const sectionText = container.append("div").attr("class", "section-text");
  sectionText.append("h2").text("Fundamental Issues");
  sectionText.append("p").text("Explore the root causes of subway delays across the network.");
  
  // Top level constraints (Year, Causes)
  container.append("div").attr("id", "vis5-top-controls").style("margin-top", "20px").style("margin-bottom", "15px");

  // Flex layout for side-by-side components
  const mainLayout = container.append("div").style("display", "flex").style("flex-wrap", "wrap").style("gap", "20px");
  
  // Left Panel (Search, Sliders)
  mainLayout.append("div").attr("id", "vis5-left-controls")
    .style("flex", "1")
    .style("min-width", "250px")
    .style("display", "flex")
    .style("flex-direction", "column")
    .style("gap", "20px");
  
  // Right Panel (Map)
  const rightPanel = mainLayout.append("div").style("flex", "3").style("min-width", "300px");
  rightPanel.append("div").attr("id", "vis5").attr("class", "vis");

  // Bottom Panel (Histograms)
  container.append("div").attr("id", "vis5-histograms")
    .style("display", "flex")
    .style("flex-wrap", "wrap")
    .style("gap", "20px")
    .style("margin-top", "20px");

  // Tooltip element (appended to body to avoid clipping)
  if (d3.select("#vis5-tooltip").empty()) {
    d3.select("body").append("div").attr("id", "vis5-tooltip")
      .style("position", "absolute")
      .style("opacity", 0)
      .style("background", "white")
      .style("color", "black")
      .style("padding", "6px 10px")
      .style("border", "1px solid #ccc")
      .style("border-radius", "4px")
      .style("pointer-events", "none")
      .style("font-size", "12px")
      .style("z-index", 1000)
      .style("box-shadow", "0 2px 4px rgba(0,0,0,0.1)");
  }
}

/**
 * @param {{name: string; minutesLost: number;}[]} minutesLostData 
 */
const getHighlightInfo = (minutesLostData) => {
  const lowest = global_lowest; 
  let highest = global_highest; 
  
  // Scale sensitivity dynamically based on time selection
  if (selectedMonth !== 0 && selectedHour !== -1) highest /= 18;
  else if (selectedMonth !== 0) highest /= 7;
  else if (selectedHour !== -1) highest /= 7;

  const middle = (lowest + highest) * 0.5;

  const colorScale = d3
    .scaleLinear()
    .domain([lowest, middle, highest])
    .range(["yellow", "red", "darkred"])
    .interpolate(d3.interpolateLab)
    .clamp(true); // CLIPPED: Prevents interpolation beyond darkred
  
  const radiusScale = d3.scaleLinear().domain([lowest, highest]).range([3, 25]).clamp(true);
  
  const highlightInfo = minutesLostData.map((mld) => {
    return {
      name: mld.name,
      color: colorScale(mld.minutesLost),
      radius: radiusScale(mld.minutesLost),
      minutesLost: mld.minutesLost
    };
  });
  
  return {
    highlights: highlightInfo.sort((a, b) => a.radius - b.radius),
    colorScale,
    lowest,
    highest
  };
};

// --- Main Class ---
class SubwayVisualizer {
  constructor(containerId, options = {}) {
    this.container = d3.select(containerId);
    this.width = options.width || 800;
    this.height = options.height || 600;
    this.padding = options.padding || 50;
    this.lineThickness = options.lineThickness || 4;
    this.dotRadius = options.dotRadius || 4;
    this.fontFamily = options.fontFamily || "sans-serif";
    this.backgroundColor = options.backgroundColor || "#f9f9f9";
    this.textColor = options.textColor || "black";
    
    this.delayLookup = new Map();
    this.onStationClick = null;

    this.svg = this.container
      .append("svg")
      .attr("viewBox", `0 0 ${this.width} ${this.height}`)
      .style("width", "100%")
      .style("height", "100%")
      .style("max-width", "100vw")
      .style("max-height", "75vh")
      .style("height", "auto")
      .style("display", "block")
      .style("margin", "auto")
      .style("background", this.backgroundColor);

    // Guaranteed Z-Index Ordering
    this.layers = {
      lines: this.svg.append("g").attr("class", "layer-lines"),
      stations: this.svg.append("g").attr("class", "layer-stations"),
      pulse: this.svg.append("g").attr("class", "layer-pulse"),     // Underneath ring
      rings: this.svg.append("g").attr("class", "layer-rings"),     // Underneath bubbles
      bubbles: this.svg.append("g").attr("class", "layer-bubbles"), // Main highlight
      labels: this.svg.append("g").attr("class", "layer-labels"),
      legend: this.svg.append("g").attr("class", "layer-legend"),
    };

    this.data = null;
    this.scales = { x: null, y: null };
  }

  showTooltip(e, stationName) {
    const minutes = this.delayLookup.get(stationName) || 0;
    d3.select("#vis5-tooltip")
        .html(`<strong>${stationName}</strong><br/>${minutes} mins lost`)
        .style("left", (e.pageX + 15) + "px")
        .style("top", (e.pageY - 25) + "px")
        .transition().duration(200)
        .style("opacity", 1);
  }

  hideTooltip() {
    d3.select("#vis5-tooltip").transition().duration(200).style("opacity", 0);
  }

  render(data) {
    this.data = data;

    this.scales.x = d3
      .scaleLinear()
      .domain([0, data.grid_width])
      .range([this.padding, this.width - this.padding]);

    this.scales.y = d3
      .scaleLinear()
      .domain([0, data.grid_height])
      .range([this.padding, this.height - this.padding]);

    const lineGenerator = d3
      .line()
      .x((d) => this.scales.x(d.x))
      .y((d) => this.scales.y(d.y))
      .curve(d3.curveCatmullRom.alpha(0.5));

    this.layers.lines
      .selectAll(".subway-line")
      .data(data.lines, (d) => d.id)
      .join(
        (enter) =>
          enter
            .append("path")
            .attr("class", "subway-line")
            .attr("fill", "none")
            .attr("stroke-width", this.lineThickness)
            .attr("stroke-opacity", 0)
            .call((enter) =>
              enter.transition().duration(750).attr("stroke-opacity", 1),
            ),
        (update) => update,
        (exit) => exit.remove(),
      )
      .attr("d", (d) => lineGenerator(d.stations))
      .attr("stroke", (d) => `rgb(${d.color.join(",")})`);

    const allStations = data.lines.flatMap((line) =>
      line.stations.map((s) => ({
        ...s,
        lineColor: line.color,
        lineId: line.id,
      })),
    );

    this.layers.stations
      .selectAll(".station-dot")
      .data(allStations)
      .join("circle")
      .attr("class", "station-dot")
      .attr("id", (d) => `station-dot-${d.station_name}`)
      .attr("cx", (d) => this.scales.x(d.x))
      .attr("cy", (d) => this.scales.y(d.y))
      .attr("r", this.dotRadius)
      .attr("fill", "white")
      .attr("stroke", (d) => `rgb(${d.lineColor.join(",")})`)
      .attr("stroke-width", 2)
      .style("cursor", "pointer")
      .on("click", (e, d) => { if (this.onStationClick) this.onStationClick(d.station_name); })
      .on("mouseover", (e, d) => this.showTooltip(e, d.station_name))
      .on("mouseout", () => this.hideTooltip());

    const labelStations = allStations.filter((s) => s.name_location !== "-");

    const sentence_case = (text) => {
      return text
        .toLowerCase()
        .split(/([ -])/)
        .map((part) => {
          if (part === " " || part === "-") return part;
          return part.charAt(0).toUpperCase() + part.slice(1);
        })
        .join("");
    };

    this.layers.labels
      .selectAll(".station-label")
      .data(labelStations)
      .join("text")
      .attr("class", "station-label")
      .text((d) => sentence_case(d.station_name))
      .attr("font-family", this.fontFamily)
      .attr("font-size", "10px")
      .style("fill", this.textColor)
      .style("background-color", this.backgroundColor)
      .style("pointer-events", "none") // Prevent labels from interrupting hovers
      .each((d, i, nodes) => this._positionText(d, nodes[i]));
  }

  _positionText(d, element) {
    const el = d3.select(element);
    const x = this.scales.x(d.x);
    const y = this.scales.y(d.y);
    const offset = 8;

    el.attr("transform", null).attr("dy", "0.35em").attr("x", null).attr("y", null);

    switch (d.name_location) {
      case "TR": el.attr("transform", `translate(${x + offset}, ${y - offset}) rotate(-45)`).style("text-anchor", "start"); break;
      case "TL": el.attr("transform", `translate(${x - offset}, ${y - offset}) rotate(-45)`).style("text-anchor", "end"); break;
      case "TM": el.attr("x", x).attr("y", y - offset - 5).style("text-anchor", "middle"); break;
      case "MR": el.attr("x", x + offset).attr("y", y).style("text-anchor", "start"); break;
      case "ML": el.attr("x", x - offset).attr("y", y).style("text-anchor", "end"); break;
      case "MM": el.attr("x", x).attr("y", y).style("text-anchor", "middle"); break;
      case "BR": el.attr("transform", `translate(${x + offset}, ${y + offset}) rotate(45)`).style("text-anchor", "start"); break;
      case "BL": el.attr("transform", `translate(${x - offset}, ${y + offset}) rotate(-45)`).style("text-anchor", "end"); break;
      case "BM": el.attr("x", x).attr("y", y + offset + 8).style("text-anchor", "middle"); break;
      default:   el.attr("x", x + offset).attr("y", y).style("text-anchor", "start");
    }
  }

  drawLegend(colorScale, min, max) {
    this.layers.legend.selectAll("*").remove();

    const legendWidth = 200;
    const legendHeight = 15;
    const xOffset = 20;
    const yOffset = this.height - 40;

    const defs = this.svg.selectAll("defs").data([0]).join("defs");
    const gradientId = "legend-gradient";
    const gradient = defs.selectAll(`#${gradientId}`).data([0]).join("linearGradient")
        .attr("id", gradientId)
        .attr("x1", "0%").attr("y1", "0%")
        .attr("x2", "100%").attr("y2", "0%");

    const middle = (min + max) * 0.5;
    const middlePercent = ((middle - min) / (max - min)) * 100;

    gradient.selectAll("stop")
        .data([
            { offset: "0%", color: colorScale(min) },
            { offset: `${middlePercent}%`, color: colorScale(middle) },
            { offset: "100%", color: colorScale(max) }
        ])
        .join("stop")
        .attr("offset", d => d.offset)
        .attr("stop-color", d => d.color);

    const g = this.layers.legend.attr("transform", `translate(${xOffset}, ${yOffset})`);

    g.append("rect")
        .attr("width", legendWidth)
        .attr("height", legendHeight)
        .attr("fill", `url(#${gradientId})`)
        .attr("stroke", this.textColor)
        .attr("stroke-width", 0.5);

    const xScale = d3.scaleLinear().domain([min, max]).range([0, legendWidth]);
    const xAxis = d3.axisBottom(xScale).ticks(5).tickFormat(d => `${Math.round(d)}m`);

    g.append("g")
        .attr("transform", `translate(0, ${legendHeight})`)
        .call(xAxis)
        .selectAll("text")
        .style("fill", this.textColor)
        .style("font-family", this.fontFamily);

    g.selectAll(".domain, .tick line").style("stroke", this.textColor);

    g.append("text")
        .attr("x", 0).attr("y", -8)
        .text("Delay Minutes")
        .style("fill", this.textColor)
        .style("font-size", "12px")
        .style("font-family", this.fontFamily)
        .style("font-weight", "bold");
  }

  highlightStations(requests) {
    if (!this.data) return;

    const baseColor = "rgba(255, 215, 0, 0.5)";
    const baseRadius = this.dotRadius * 4;

    this.delayLookup.clear();
    const standardizedRequests = requests.map((req) => {
      if (typeof req === "string") return { name: req, color: baseColor, radius: baseRadius, minutesLost: 0 };
      return { name: req.name, color: req.color || baseColor, radius: req.radius || baseRadius, minutesLost: req.minutesLost || 0 };
    });

    const targets = [];
    standardizedRequests.forEach((req) => {
      this.delayLookup.set(req.name, req.minutesLost);
      let foundStation = null;
      for (const line of this.data.lines) {
        const s = line.stations.find((st) => st.station_name === req.name);
        if (s) { foundStation = s; break; }
      }

      if (foundStation) {
        const isDuplicate = targets.some((t) => t.x === foundStation.x && t.y === foundStation.y);
        if (!isDuplicate) {
          targets.push({
            x: foundStation.x,
            y: foundStation.y,
            station_name: foundStation.station_name,
            fillColor: req.color,
            targetRadius: req.radius,
          });
        }
      }
    });

    const selectedTargets = targets.filter(d => d.station_name === selectedStation);

    // 0. Pulse Circle (Behind everything, Translucent Growing White)
    this.layers.pulse
      .selectAll(".pulse-circle")
      .data(selectedTargets, d => d.station_name)
      .join(
        enter => enter.append("circle")
          .attr("class", "pulse-circle")
          .attr("fill", "rgba(255, 255, 255, 0.4)")
          .attr("cx", d => this.scales.x(d.x))
          .attr("cy", d => this.scales.y(d.y))
          .attr("r", d => d.targetRadius)
          .call(animatePulse),
        update => update
          .attr("cx", d => this.scales.x(d.x))
          .attr("cy", d => this.scales.y(d.y)),
        exit => exit.remove()
      );

    // Recursive animation for pulse
    function animatePulse(selection) {
        selection.transition()
          .duration(1500)
          .ease(d3.easeCubicOut)
          .attr("r", d => d.targetRadius + 50) // Larger pulse
          .style("opacity", 0)
          .transition()
          .duration(0)
          .attr("r", d => d.targetRadius)
          .style("opacity", 1)
          .on("end", function() { d3.select(this).call(animatePulse); });
    }

    // 1. Draw the Black Selection Outline Ring (Behind the bubbles)
    this.layers.rings
      .selectAll(".selection-ring")
      .data(selectedTargets, (d) => d.station_name)
      .join(
        (enter) => enter.append("circle")
          .attr("class", "selection-ring")
          .attr("fill", "none")
          .attr("stroke", "black")
          .attr("stroke-width", 6)
          .attr("cx", (d) => this.scales.x(d.x))
          .attr("cy", (d) => this.scales.y(d.y))
          .attr("r", 0)
          .call(enter => enter.transition().duration(500).attr("r", d => d.targetRadius)),
        (update) => update
          .attr("cx", (d) => this.scales.x(d.x))
          .attr("cy", (d) => this.scales.y(d.y))
          .transition().duration(500).attr("r", (d) => d.targetRadius),
        (exit) => exit.remove()
      );

    // 2. Draw the Main Highlight Bubbles (Top-most)
    this.layers.bubbles
      .selectAll(".highlight-bubble")
      .data(targets, (d) => d.station_name + d.x + d.y)
      .join(
        (enter) =>
          enter
            .append("circle")
            .attr("class", "highlight-bubble")
            .attr("r", 0) 
            .attr("cx", (d) => this.scales.x(d.x))
            .attr("cy", (d) => this.scales.y(d.y))
            .attr("fill", (d) => d.fillColor)
            .call((enter) =>
              enter.transition().duration(500).attr("r", (d) => d.targetRadius)
            ),
        (update) =>
          update
            .transition()
            .duration(500)
            .attr("r", (d) => d.targetRadius)
            .attr("fill", (d) => d.fillColor),
        (exit) => exit.transition().duration(300).attr("r", 0).remove(),
      )
      .attr("stroke", "none")
      .style("cursor", "pointer")
      .on("click", (e, d) => { if (this.onStationClick) this.onStationClick(d.station_name); })
      .on("mouseover", (e, d) => this.showTooltip(e, d.station_name))
      .on("mouseout", () => this.hideTooltip());
  }
}

// --- Data Layer Utilities ---
const validYears = {
  2022: "ttc-subway-delay-data-2022.csv",
  2023: "ttc-subway-delay-data-2023.csv",
  2024: "ttc-subway-delay-data-2024.csv",
  2025: "TTC Subway Delay Data since 2025.csv",
};

const stationAliases = [
  { changeFrom: "bloor", changeTo: "bloor-yonge" },
  { changeFrom: "yonge bd", changeTo: "bloor-yonge-bd" },
  { changeFrom: "st george yus", changeTo: "st george" },
  { changeFrom: "st george bd", changeTo: "st george-bd" },
  { changeFrom: "spadina yus", changeTo: "spadina" },
  { changeFrom: "spadina bd", changeTo: "spadina-bd" },
  { changeFrom: "sheppard", changeTo: "sheppard-yonge" },
  { changeFrom: "eglinton west", changeTo: "cedarvale" },
  { changeFrom: "vaughan mc", changeTo: "vaughan metropolitan centre" },
  { changeFrom: "dundas", changeTo: "tmu" },
  { changeFrom: "sheppard-yonge", changeTo: "sheppard-yonge-sh" },
  { changeFrom: "kennedy bd", changeTo: "kennedy" },
  { changeFrom: "kennedy srt", changeTo: "kennedy-srt" },
];

const stripStation = (s) => s.replace(" station", "").replace("statio", "");

const renameStation = (s) => {
  s = s.replace(/\s*\(.*/, "").trim();
  s = s.replace("ctr", "centre");
  for (const staa of stationAliases) {
    if (s === staa.changeFrom) return staa.changeTo;
  }
  return s;
};

// Data caching layer for unaggregated data
let cachedYear = null;
let cachedCsv = [];

async function fetchCsvData() {
  if (cachedYear === selectedYear) return cachedCsv;
  
  const fileName = validYears[selectedYear];
  if (fileName === undefined) { console.error("Invalid year name!"); return []; }
  
  const filePath = `data/vis5_delays/${fileName}`;
  const safeParseInt = (s) => { try { return parseInt(s); } catch (e) { return undefined; } };
  
  cachedCsv = await d3.csv(filePath, (d) => {
    const dateObj = d["Date"].split("/");
    const timeObj = d["Time"].split(":");
    const prelimObject = {
      year: safeParseInt(dateObj[0]),
      month: safeParseInt(dateObj[1]),
      day: safeParseInt(dateObj[2]),
      hour: safeParseInt(timeObj[0]),
      minute: safeParseInt(timeObj[1]),
      station: d["Station"],
      code: d["Code"],
      minDelay: safeParseInt(d["Min Delay"]) || 0,
      minGap: safeParseInt(d["Min Gap"]) || 0,
      bound: d["Bound"],
      line: d["Line"],
      vehicle: d["Vehicle"],
    };
    
    if (Object.values(prelimObject).some((v) => v === undefined || v === null)) return undefined;
    return prelimObject;
  });
  
  cachedYear = selectedYear;
  return cachedCsv;
}

async function getDelayData() {
  const csvContent = await fetchCsvData();

  const validCodes = new Set();
  selectedCauses.forEach(cause => {
    if (delayCodes[cause]) {
      Object.keys(delayCodes[cause]).forEach(c => validCodes.add(c));
    }
  });

  const filtered = csvContent.filter((d) => {
    const monthMatch = selectedMonth === 0 || d.month === selectedMonth;
    const codeMatch = validCodes.has(d.code);
    let hourMatch = true;
    if (selectedHour !== -1) {
        const startHour = d.hour + (d.minute / 60);
        const endHour = startHour + (d.minDelay / 60);
        hourMatch = (startHour < selectedHour + 1) && (endHour >= selectedHour);
    }
    return monthMatch && codeMatch && hourMatch;
  });
  
  const rolledUp = d3.rollup(
    filtered,
    (v) => ({
      minutesLost: d3.sum(v, (d) => d.minDelay),
      lines: Array.from(new Set(v.map(d => d.line).filter(l => l && l.trim() !== "")))
    }),
    (d) => d.station,
  );
  
  const preRename = Array.from(rolledUp, ([k, v]) => ({
    name: k,
    minutesLost: v.minutesLost,
    lines: v.lines
  }));
  
  const renamed = preRename.map((d) => ({
    name: renameStation(stripStation(d.name.toLowerCase().trim()).trim()).trim(),
    minutesLost: d.minutesLost,
    lines: d.lines
  }));

  const renamed2 = Array.from(
    renamed.reduce((acc, { name, minutesLost, lines }) => {
      if (!acc.has(name)) acc.set(name, { name, minutesLost: 0, lines: new Set() });
      const item = acc.get(name);
      item.minutesLost += minutesLost;
      lines.forEach(l => item.lines.add(l));
      return acc;
    }, new Map()).values()
  ).map(d => ({ ...d, lines: Array.from(d.lines) }));

  return renamed2;
}

async function updateHistograms() {
    const container = d3.select("#vis5-histograms");
    container.html(""); // Clear existing

    if (!selectedStation) return;

    const csvContent = await fetchCsvData();
    
    const validCodes = new Set();
    selectedCauses.forEach(cause => {
        if (delayCodes[cause]) Object.keys(delayCodes[cause]).forEach(c => validCodes.add(c));
    });
    
    // Base filter for current station and valid causes
    const stationFiltered = csvContent.filter(d => {
        const sName = renameStation(stripStation(d.station.toLowerCase().trim()).trim()).trim();
        return sName === selectedStation && validCodes.has(d.code);
    });

    const drawHistogram = (rollupData, title, minKey, maxKey, formatLabel) => {
        const wrapper = container.append("div").style("flex", "1").style("min-width", "300px");
        wrapper.append("h4").text(title).style("margin-top", "0").style("margin-bottom", "10px");
        
        const width = 400;
        const height = 200;
        const margin = { top: 10, right: 10, bottom: 30, left: 45 };

        const svg = wrapper.append("svg")
            .attr("viewBox", `0 0 ${width} ${height}`)
            .style("width", "100%")
            .style("height", "auto")
            .style("background", "transparent");

        const plotData = [];
        for (let i = minKey; i <= maxKey; i++) {
            plotData.push({ key: i, value: rollupData.get(i) || 0 });
        }

        const x = d3.scaleBand()
            .domain(plotData.map(d => d.key))
            .range([margin.left, width - margin.right])
            .padding(0.1);

        const y = d3.scaleLinear()
            .domain([0, d3.max(plotData, d => d.value) || 1]) // Fallback to 1 if no delays
            .range([height - margin.bottom, margin.top]);

        svg.append("g")
            .attr("fill", "darkred")
            .selectAll("rect")
            .data(plotData)
            .join("rect")
            .attr("x", d => x(d.key))
            .attr("y", d => y(d.value))
            .attr("height", d => y(0) - y(d.value))
            .attr("width", x.bandwidth())
            .append("title")
            .text(d => `${d.value} mins lost`); // Standard tooltip

        const xAxis = d3.axisBottom(x).tickFormat(formatLabel);
        // Sparse ticks for hours to avoid overlap
        if (plotData.length > 12) xAxis.tickValues(plotData.map(d => d.key).filter(k => k % 3 === 0)); 

        svg.append("g")
            .attr("transform", `translate(0,${height - margin.bottom})`)
            .call(xAxis);

        svg.append("g")
            .attr("transform", `translate(${margin.left},0)`)
            .call(d3.axisLeft(y).ticks(5).tickFormat(d => d + "m"));
    };

    // 1. Draw Monthly Delays Histogram (Applies hour filter, ignores month filter)
    if (selectedMonth === 0) {
        let monthData = stationFiltered;
        if (selectedHour !== -1) {
            monthData = monthData.filter(d => {
                const startHour = d.hour + (d.minute / 60);
                const endHour = startHour + (d.minDelay / 60);
                return (startHour < selectedHour + 1) && (endHour >= selectedHour);
            });
        }
        const monthRollup = d3.rollup(monthData, v => d3.sum(v, d => d.minDelay), d => d.month);
        drawHistogram(monthRollup, `Monthly Delays: ${selectedStation}`, 1, 12, val => d3.timeFormat("%b")(new Date(2000, val - 1, 1)));
    }

    // 2. Draw Hourly Delays Histogram (Applies month filter, ignores hour filter)
    if (selectedHour === -1) {
        let hourData = stationFiltered;
        if (selectedMonth !== 0) {
            hourData = hourData.filter(d => d.month === selectedMonth);
        }
        const hourRollup = d3.rollup(hourData, v => d3.sum(v, d => d.minDelay), d => d.hour);
        drawHistogram(hourRollup, `Hourly Delays: ${selectedStation}`, 0, 23, val => `${val.toString().padStart(2, '0')}:00`);
    }
}

// --- Dynamic Control Builder ---
function buildControls(map) {
  const topContainer = d3.select("#vis5-top-controls");
  const leftContainer = d3.select("#vis5-left-controls");
  topContainer.html(""); 
  leftContainer.html("");

  let rawDelayData = [];

  const updateMapAndList = async () => {
    rawDelayData = await getDelayData();
    const { highlights, colorScale, lowest, highest } = getHighlightInfo(rawDelayData);
    map.highlightStations(highlights);
    map.drawLegend(colorScale, lowest, highest);
    updateStationSearchList(); 
    updateHistograms();
  };

  map.onStationClick = (stationName) => {
    selectedStation = selectedStation === stationName ? null : stationName;
    const { highlights } = getHighlightInfo(rawDelayData);
    map.highlightStations(highlights);
    updateStationSearchList(); 
    updateHistograms();
  };

  const topRow = topContainer.append("div").style("display", "flex").style("justify-content", "space-between").style("flex-wrap", "wrap").style("gap", "15px");
  
  // 1. Year Selector (Buttons)
  const yearOptions = Object.keys(validYears).sort((a, b) => a.localeCompare(b));
  let currentYearIndex = yearOptions.indexOf(selectedYear);
  
  const yearDiv = topRow.append("div").style("display", "flex").style("align-items", "center").style("gap", "10px");
  const btnPrevYear = yearDiv.append("button").text("<").style("padding", "5px 10px");
  const lblYear = yearDiv.append("span").text(selectedYear).style("font-weight", "bold").style("width", "40px").style("text-align", "center");
  const btnNextYear = yearDiv.append("button").text(">").style("padding", "5px 10px");

  const syncYearUI = () => {
    btnPrevYear.property("disabled", currentYearIndex === 0);
    btnNextYear.property("disabled", currentYearIndex === yearOptions.length - 1);
    lblYear.text(yearOptions[currentYearIndex]);
  };
  syncYearUI();

  btnPrevYear.on("click", () => {
    if (currentYearIndex > 0) {
      currentYearIndex--;
      selectedYear = yearOptions[currentYearIndex];
      syncYearUI();
      updateMapAndList();
    }
  });

  btnNextYear.on("click", () => {
    if (currentYearIndex < yearOptions.length - 1) {
      currentYearIndex++;
      selectedYear = yearOptions[currentYearIndex];
      syncYearUI();
      updateMapAndList();
    }
  });

  // 2. Cause Checkboxes
  const causesDiv = topRow.append("div").style("display", "flex").style("gap", "15px").style("align-items", "center").style("flex-wrap", "wrap");
  Object.keys(delayCodes).forEach(causeStr => {
    const label = causesDiv.append("label").style("cursor", "pointer");
    label.append("input")
      .attr("type", "checkbox")
      .property("checked", selectedCauses.includes(causeStr))
      .on("change", function() {
        if (this.checked) selectedCauses.push(causeStr);
        else selectedCauses = selectedCauses.filter(c => c !== causeStr);
        updateMapAndList();
      });
    label.append("span").text(" " + causeStr.replace(/\b\w/g, c => c.toUpperCase()));
  });

  // 3. Sliders & Search Layout (Left Panel)
  const searchWrapper = leftContainer.append("div").style("position", "relative").style("z-index", "1001");

  // Helper for Sliders
  const createSlider = (parent, title, min, max, step, initialVal, formatLabel, tickInterval, onChange) => {
    const wrapper = parent.append("div").style("display", "flex").style("align-items", "center").style("gap", "10px");
    wrapper.append("span").text(title).style("width", "50px").style("font-weight", "bold");
    
    const sliderCol = wrapper.append("div").style("flex", "1").style("display", "flex").style("flex-direction", "column");
    const input = sliderCol.append("input")
      .attr("type", "range")
      .attr("min", min).attr("max", max).attr("step", step)
      .property("value", initialVal);
    
    // Ticks underneath
    const ticks = sliderCol.append("div").style("display", "flex").style("justify-content", "space-between").style("font-size", "10px").style("color", "#666");
    for(let i = min; i <= max; i += tickInterval) {
      ticks.append("span").text(formatLabel(i));
    }

    const stateDisplay = wrapper.append("span").text(formatLabel(initialVal)).style("width", "50px").style("text-align", "right");
    const playBtn = wrapper.append("button").text("▶️");

    input.on("input", function() {
      const val = parseInt(this.value);
      stateDisplay.text(formatLabel(val));
      onChange(val);
    });

    const animateSliderStep = () => {
        if (!input.property("playing")) return;
        
        let startVal = parseInt(input.property("value"));
        let endVal = startVal + step;
        if (endVal > max) {
            startVal = min;
            endVal = min + step;
            input.property("value", startVal);
        }

        d3.select(input.node())
            .transition("sliderTween")
            .duration(2000)
            .ease(d3.easeLinear)
            .tween("value", function() {
                const i = d3.interpolateRound(startVal, endVal);
                return function(t) { this.value = i(t); };
            })
            .on("end", function() {
                this.value = endVal;
                stateDisplay.text(formatLabel(endVal));
                onChange(endVal); 
                if (input.property("playing")) animateSliderStep();
            });
    };

    playBtn.on("click", () => {
      const isPlaying = input.property("playing");
      if (isPlaying) {
        input.property("playing", false);
        playBtn.text("▶️");
        input.property("disabled", false);
        d3.select(input.node()).interrupt("sliderTween");
      } else {
        input.property("playing", true);
        playBtn.text("⏸️");
        input.property("disabled", true);
        animateSliderStep();
      }
    });

    return input;
  };

  const slidersDiv = leftContainer.append("div").style("display", "flex").style("flex-direction", "column").style("gap", "20px");

  // Month Slider
  createSlider(slidersDiv, "Month", 0, 12, 1, selectedMonth, 
    (val) => val === 0 ? "All" : d3.timeFormat("%b")(new Date(2000, val - 1, 1)), 
    3, 
    (val) => { selectedMonth = val; updateMapAndList(); }
  );

  // Hour Slider
  createSlider(slidersDiv, "Hour", -1, 23, 1, selectedHour, 
    (val) => val === -1 ? "All" : `${val.toString().padStart(2, '0')}:00`, 
    6, 
    (val) => { selectedHour = val; updateMapAndList(); }
  );

  // 4. Search Dropdown Module
  const searchHeader = searchWrapper.append("div")
    .style("display", "flex")
    .style("justify-content", "space-between")
    .style("align-items", "center")
    .style("cursor", "pointer")
    .style("background", "white")
    .style("color", "black")
    .style("padding", "8px 12px")
    .style("border", "1px solid #ccc")
    .style("border-radius", "4px");

  searchHeader.append("span").text("Search Station").style("font-weight", "bold");
  const caret = searchHeader.append("span").text("▼");

  const dropdownContainer = searchWrapper.append("div")
    .style("position", "absolute")
    .style("top", "100%")
    .style("left", "0")
    .style("width", "100%")
    .style("background", "white")
    .style("border", "1px solid #ccc")
    .style("border-top", "none")
    .style("border-radius", "0 0 4px 4px")
    .style("z-index", "1000")
    .style("box-shadow", "0 4px 6px rgba(0,0,0,0.1)")
    .style("padding", "10px")
    .style("box-sizing", "border-box")
    .style("display", "none");

  let isDropdownOpen = false;
  const toggleDropdown = (forceState) => {
    isDropdownOpen = forceState !== undefined ? forceState : !isDropdownOpen;
    dropdownContainer.style("display", isDropdownOpen ? "block" : "none");
    caret.text(isDropdownOpen ? "▲" : "▼");
  };

  searchHeader.on("click", () => toggleDropdown());

  const searchInput = dropdownContainer.append("input")
    .attr("type", "text")
    .attr("placeholder", "e.g. bloor-yonge")
    .style("width", "100%")
    .style("box-sizing", "border-box")
    .style("padding", "5px")
    .style("margin-bottom", "10px")
    .style("color", "black");
  
  const resultsDiv = dropdownContainer.append("div").style("max-height", "150px").style("overflow-y", "auto");

  dropdownContainer.on("click", (e) => e.stopPropagation());

  const updateStationSearchList = () => {
    const query = searchInput.property("value").toLowerCase();
    const filtered = rawDelayData
      .filter(d => d.name.toLowerCase().includes(query))
      .sort((a, b) => b.minutesLost - a.minutesLost); 
    
    const items = resultsDiv.selectAll(".search-item").data(filtered, d => d.name);
    
    items.enter()
      .append("div")
      .attr("class", "search-item")
      .style("padding", "5px")
      .style("border-bottom", "1px solid #eee")
      .style("cursor", "pointer")
      .style("color", "black")
      .on("click", (e, d) => {
        selectedStation = selectedStation === d.name ? null : d.name;
        const { highlights } = getHighlightInfo(rawDelayData);
        map.highlightStations(highlights);
        updateStationSearchList(); 
        toggleDropdown(false); 
        updateHistograms();
      })
      .merge(items)
      .style("background-color", d => d.name === selectedStation ? "#e0e0e0" : "transparent")
      .html(d => `<strong>${d.name}</strong> <span style="font-size:0.8em; color:gray">(${d.lines.join(", ")})</span><br/>${d.minutesLost} mins lost`);
      
    items.exit().remove();
  };

  searchInput.on("input", updateStationSearchList);

  // Initial Data Load
  updateMapAndList();
}


async function makeVisualization() {
  const subwayData = await d3.json("assets/vis5/line_export.json");

  const map = new SubwayVisualizer("#vis5", {
    width: 800,
    height: 600,
    padding: 50,
    lineThickness: 8,
    dotRadius: 5,
    fontFamily: "Helvetica, Arial, sans-serif",
    backgroundColor: "rgba(0, 0, 0, 0)",
    textColor: "#f9f9f9",
  });

  const currentSection = document.querySelector("#vis5-section");
  if (currentSection) {
    const isInitiallyVisible = currentSection.classList.contains("active") || currentSection.classList.contains("force-show");
    let wasActive = isInitiallyVisible;

    if (isInitiallyVisible) {
      map.render(subwayData);
      buildControls(map); 
    }

    const observer = new MutationObserver(() => {
      const isActive = currentSection.classList.contains("active") || currentSection.classList.contains("force-show");
      
      if (isActive && !wasActive) {
        map.layers.lines.selectAll(".subway-line").data([]).exit().remove();
        map.layers.stations.selectAll(".station-dot").data([]).exit().remove();
        map.layers.bubbles.selectAll(".highlight-bubble").data([]).exit().remove();
        map.layers.rings.selectAll(".selection-ring").data([]).exit().remove();
        map.layers.pulse.selectAll(".pulse-circle").data([]).exit().remove();
        map.layers.labels.selectAll(".station-label").data([]).exit().remove();
        map.layers.legend.selectAll("*").remove();
        d3.select("#vis5-histograms").html("");

        setTimeout(() => {
          map.render(subwayData);
          buildControls(map);
        }, 100);
      }
      wasActive = isActive;
    });

    observer.observe(currentSection, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }

  return map;
}

// --- Top Level Execution ---
buildDOM(); 
await makeVisualization();