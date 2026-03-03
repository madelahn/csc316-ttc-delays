// If using a bundler like Vite, uncomment the next line and remove the window.d3 assignment:
// import * as d3 from 'd3';

/** @typedef {import('d3')} d3 */
/** @type {d3} */
const d3 = window.d3;


/**
 * The four+ letter codes are the actual codes found in the data (e.g. "EUAC").
 * When displayed to the user, consolidate all the delay codes to
 * "equipment issue" or "employee issue" or "passenger issue"
 */
 const delayCodes = {
    "equipment issue": {
        "EUAC": "Air Conditioning",
        "EUAL": "Alternating Current",
        "EUATC": "ATC RC&S Equipment",
        "EUBK": "Brakes",
        "EUBO": "Body",
        "EUCA": "Compressed Air",
        "EUCH": "Chopper Control",
        "EUCO": "Couplers",
        "EUDO": "Door Problems - Faulty Equipment",
        "EUHV": "High Voltage",
        "EULT": "Lighting System",
        "EULV": "Low Voltage",
        "EUNT": "Equipment - No Trouble Found",
        "EUPI": "Propulsion System",
        "EUSC": "Speed Control Equipment",
        "EUTL": "Trainline System",
        "EUTM": "Traction Motors",
        "EUTR": "Trucks",
        "PUATC": "ATC Signals Other",
        "PUCBI": "Central Logic Controller Failure",
        "PUCSC": "Signal Control Problem - Signals",
        "PUCSS": "Central Office Signalling System",
        "PUSSW": "Track Switch Failure - Signal Related Problem"
    },
    "employee issue": {
        "EUME": "RC&S Maintenance Error - (Human)",
        "EUOE": "Rail Cars & Shops Opr. Error",
        "MUCL": "Divisional Clerk Related",
        "MUESA": "No Operator Immediately Available",
        "MUIE": "Injured Employee",
        "MULD": "Labour Dispute - Subway",
        "MUNOA": "No Operator Immediately Available - Not E.S.A. Related",
        "MUTD": "Training Department Related Delays",
        "MUWR": "Work Refusal",
        "TUATC": "ATC Operator Related",
        "TUCC": "Transit Control Related Problems",
        "TUMVS": "Operator Violated Signal",
        "TUNIP": "Operator Not In Position",
        "TUOS": "Operator Overshot Platform",
        "TUSC": "Operator Overspeeding",
        "TUSUP": "Supervisory Error"
    },
    "passenger issue": {
        "MUD": "Door Problems - Passenger Related",
        "MUDD": "Door Problems - Debris Related",
        "MUI": "Injured or ill Customer (On Train) - Transported",
        "MUIR": "Injured or ill Customer (On Train) - Medical Aid Refused",
        "MUPAA": "Passenger Assistance Alarm Activated - No Trouble Found",
        "MUPR1": "Priority One - Train in Contact With Person",
        "PUTD": "Track Level Debris - Controllable",
        "PUTDN": "Debris At Track Level - Uncontrollable",
        "SUAE": "Assault / Employee Involved",
        "SUAP": "Assault / Patron Involved",
        "SUBT": "Bomb Threat",
        "SUDP": "Disorderly Patron",
        "SUEAS": "Emergency Alarm Station Activation",
        "SUG": "Graffiti / Scratchiti",
        "SUO": "Passenger Other",
        "SUPOL": "Held By Polce - Non-TTC Related",
        "SUSA": "Sexual Assault",
        "SUSP": "Suspicious Package",
        "SUUT": "Unauthorized at Track Level"
    }
}


const global_lowest = 0;
const global_highest = 2600;

let selectedYear = "2024";
/** @type {string[]} */
let selectedMonths = [];
/** @type {string[]} */
let selectedCodes = [];

/**
 * Generates the DOM structure inside the container so HTML doesn't need to be modified.
 */
function buildDOM() {
  const container = d3.select("#vis5-container");

  const sectionText = container.append("div").attr("class", "section-text");
  
  sectionText.append("h2").text("Fundamental Issues");
  
  sectionText.append("p").text("TEXT");
  sectionText.append("p").text("TEXT");
  
  sectionText.append("div").attr("id", "vis5-select");

  container.append("div").attr("id", "vis5").attr("class", "vis");
}

/**
 * @param {{name: string; minutesLost: number;}[]} minutesLostData 
 */
const getHighlightInfo = (minutesLostData) => {
  // console.log("getHighlightInfo -", minutesLostData);

  const lowest = global_lowest; 
  const highest = global_highest; 
  const middle = (lowest + highest) * 0.75;

  const colorScale = d3
    .scaleLinear()
    .domain([lowest, middle, highest])
    .range(["yellow", "red", "darkred"])
    .interpolate(d3.interpolateLab);
  
  const radiusScale = d3.scaleLinear().domain([lowest, highest]).range([3, 25]);
  
  const highlightInfo = minutesLostData.map((mld) => {
    const name = mld.name;
    const minsLost = mld.minutesLost;
    const color = colorScale(minsLost);
    const radius = radiusScale(minsLost);
    return {
      name: name,
      color: color,
      radius: radius,
    };
  });
  
  return highlightInfo.toSorted((a, b) => a.radius - b.radius);
};

// --- Main Class ---
class SubwayVisualizer {
  /**
   * @param {string} containerId - The CSS selector for the container.
   * @param {VisualizerOptions} [options={}] - Configuration options.
   */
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

    this.layers = {
      lines: this.svg.append("g").attr("class", "layer-lines"),
      highlights: this.svg.append("g").attr("class", "layer-highlights"),
      stations: this.svg.append("g").attr("class", "layer-stations"),
      bubbles: this.svg.append("g").attr("class", "layer-bubbles"),
      labels: this.svg.append("g").attr("class", "layer-labels"),
    };

    this.data = null;
    this.scales = { x: null, y: null };
  }

  render(data) {
    console.log("CALLING RENDER");
    this.data = data;

    this.scales.x = d3
      .scaleLinear()
      .domain([0, data.grid_width])
      .range([this.padding, this.width - this.padding]);

    this.scales.y = d3
      .scaleLinear()
      .domain([0, data.grid_height])
      .range([this.padding, this.height - this.padding]);

    // LINE GENERATOR
    const lineGenerator = d3
      .line()
      .x((d) => this.scales.x(d.x))
      .y((d) => this.scales.y(d.y))
      .curve(d3.curveCatmullRom.alpha(0.5));
    console.log("Line drawer data:", data);
    // LINE DRAWER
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

    // STATION DRAWER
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
      .attr("stroke-width", 2);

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
      .each((d, i, nodes) => this._positionText(d, nodes[i]));
  }

  _positionText(d, element) {
    const el = d3.select(element);
    const x = this.scales.x(d.x);
    const y = this.scales.y(d.y);
    const offset = 8;

    el.attr("transform", null)
      .attr("dy", "0.35em")
      .attr("x", null)
      .attr("y", null);

    switch (d.name_location) {
      case "TR":
        el.attr(
          "transform",
          `translate(${x + offset}, ${y - offset}) rotate(-45)`,
        ).style("text-anchor", "start");
        break;
      case "TL":
        el.attr(
          "transform",
          `translate(${x - offset}, ${y - offset}) rotate(-45)`,
        ).style("text-anchor", "end");
        break;
      case "TM":
        el.attr("x", x)
          .attr("y", y - offset - 5)
          .style("text-anchor", "middle");
        break;
      case "MR":
        el.attr("x", x + offset)
          .attr("y", y)
          .style("text-anchor", "start");
        break;
      case "ML":
        el.attr("x", x - offset)
          .attr("y", y)
          .style("text-anchor", "end");
        break;
      case "MM":
        el.attr("x", x).attr("y", y).style("text-anchor", "middle");
        break;
      case "BR":
        el.attr(
          "transform",
          `translate(${x + offset}, ${y + offset}) rotate(45)`,
        ).style("text-anchor", "start");
        break;
      case "BL":
        el.attr(
          "transform",
          `translate(${x - offset}, ${y + offset}) rotate(-45)`,
        ).style("text-anchor", "end");
        break;
      case "BM":
        el.attr("x", x)
          .attr("y", y + offset + 8)
          .style("text-anchor", "middle");
        break;
      default:
        el.attr("x", x + offset)
          .attr("y", y)
          .style("text-anchor", "start");
    }
  }

  highlightStations(requests) {
    const defaultStyle = {};
    if (!this.data) return;

    const baseColor = defaultStyle.color || "rgba(255, 215, 0, 0.5)";
    const baseRadius = defaultStyle.radius || this.dotRadius * 4;

    const standardizedRequests = requests.map((req) => {
      if (typeof req === "string") {
        return { name: req, color: baseColor, radius: baseRadius };
      }
      return {
        name: req.name,
        color: req.color || baseColor,
        radius: req.radius || baseRadius,
      };
    });

    const targets = [];
    standardizedRequests.forEach((req) => {
      let foundStation = null;

      for (const line of this.data.lines) {
        const s = line.stations.find((st) => st.station_name === req.name);
        if (s) {
          foundStation = s;
          break;
        }
      }

      if (foundStation) {
        const isDuplicate = targets.some(
          (t) => t.x === foundStation.x && t.y === foundStation.y,
        );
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
              enter
                .transition()
                .duration(500)
                .attr("r", (d) => d.targetRadius),
            ),
        (update) =>
          update
            .transition()
            .duration(500)
            .attr("r", (d) => d.targetRadius)
            .attr("fill", (d) => d.fillColor),
        (exit) => exit.transition().duration(300).attr("r", 0).remove(),
      );
  }

  highlightSegments(segments) {
    if (!this.data) return;

    const segmentData = segments
      .map((seg) => {
        const line = this.data.lines.find((l) => l.id === seg.lineId);
        if (!line) return null;

        const idxA = line.stations.findIndex(
          (s) => s.station_name === seg.stationA,
        );
        const idxB = line.stations.findIndex(
          (s) => s.station_name === seg.stationB,
        );

        if (idxA === -1 || idxB === -1) return null;

        const p1 = line.stations[idxA];
        const p2 = line.stations[idxB];

        return {
          id: `${seg.lineId}-${seg.stationA}-${seg.stationB}`,
          points: [p1, p2],
          color: seg.color,
        };
      })
      .filter(Boolean);

    const segmentLineGen = d3
      .line()
      .x((d) => this.scales.x(d.x))
      .y((d) => this.scales.y(d.y))
      .curve(d3.curveLinear);

    this.layers.highlights
      .selectAll(".segment-highlight")
      .data(segmentData, (d) => d.id)
      .join("path")
      .attr("class", "segment-highlight")
      .attr("fill", "none")
      .attr("stroke", (d) => d.color)
      .attr("stroke-width", this.lineThickness + 4)
      .attr("stroke-linecap", "round")
      .attr("d", (d) => segmentLineGen(d.points));
  }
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

  const minutesLostData = await getDelayData(
    selectedYear,
    selectedMonths,
    selectedCodes,
  );

  const highlightInfo = getHighlightInfo(minutesLostData);

  // Watch for when vis4 section becomes active
  // const currentSection = document.querySelector("#vis5-section");
// Watch for when the section becomes active or is forced to show
  const currentSection = document.querySelector("#vis5-section");
  if (currentSection) {
    // Check if it should be shown immediately on load
    const isInitiallyVisible = currentSection.classList.contains("active") || currentSection.classList.contains("force-show");
    let wasActive = isInitiallyVisible;

    // If it has 'force-show' or 'active' on page load, render immediately
    if (isInitiallyVisible) {
      map.render(subwayData);
      map.highlightStations(highlightInfo);
    }

    const observer = new MutationObserver(() => {
      // Treat both 'active' and 'force-show' as triggers to show the map
      const isActive = currentSection.classList.contains("active") || currentSection.classList.contains("force-show");
      
      if (isActive && !wasActive) {
        map.layers.lines.selectAll(".subway-line").data([]).exit().remove();
        map.layers.stations.selectAll(".station-dot").data([]).exit().remove();
        map.layers.bubbles.selectAll(".highlight-bubble").data([]).exit().remove();
        map.layers.labels.selectAll(".station-label").data([]).exit().remove();

        setTimeout(() => {
          map.render(subwayData);
          map.highlightStations(highlightInfo);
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

const validYears = {
  2025: "TTC Subway Delay Data since 2025.csv",
  2022: "ttc-subway-delay-data-2022.csv",
  2023: "ttc-subway-delay-data-2023.csv",
  2024: "ttc-subway-delay-data-2024.csv",
};

async function getDelayData(year, months_, delay_codes) {
  const months = months_.map((v) => {
    if (typeof v === "string") {
      return safeParseInt(v) || 1;
    } else {
      return v;
    }
  });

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
      if (s === staa.changeFrom) {
        return staa.changeTo;
      }
    }
    return s;
  };

  const fileName = validYears[year];
  if (fileName === undefined) {
    console.error("Invalid year name!");
    return undefined;
  }
  
  const filePath = `data/vis5_delays/${fileName}`;

  const safeParseInt = (s) => {
    try {
      return parseInt(s);
    } catch (e) {
      return undefined;
    }
  };
  
  const csvContent = await d3.csv(filePath, (d) => {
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
      minDelay: safeParseInt(d["Min Delay"]) || 0, // Ensure numbers are parsed
      minGap: safeParseInt(d["Min Gap"]) || 0,
      bound: d["Bound"],
      line: d["Line"],
      vehicle: d["Vehicle"],
    };
    
    const hasUndefined = Object.values(prelimObject).some(
      (v) => v === undefined || v === null,
    );
    if (hasUndefined) {
      return undefined;
    }
    return prelimObject;
  });

  const mappedCsv = csvContent.map((v) => v);

  const filtered = mappedCsv.filter((d) => {
    const monthsSet = new Set(months);
    const delayCodesSet = new Set(delay_codes);
    return (
      (months.length === 0 || monthsSet.has(d.month)) &&
      (delay_codes.length === 0 || delayCodesSet.has(d.code))
    );
  });
  
  const rolledUp = d3.rollup(
    filtered,
    (v) => d3.sum(v, (d) => d.minDelay),
    (d) => d.station,
  );
  
  const preRename = Array.from(rolledUp, ([k, v]) => ({
    name: k,
    minutesLost: v,
  }));
  
  const renamed = preRename.map((d) => ({
    name: renameStation(
      stripStation(d.name.toLowerCase().trim()).trim(),
    ).trim(),
    minutesLost: d.minutesLost,
  }));

  const renamed2 = Array.from(
    renamed.reduce((acc, { name, minutesLost }) => {
      if (!acc.has(name)) {
        acc.set(name, { name, minutesLost: 0 });
      }
      acc.get(name).minutesLost += minutesLost;
      return acc;
    }, new Map())
    .values()
  );
  return renamed2;
}

function makeSelect(map) {
  const reloadMap = async () => {
    const highlightInfo = getHighlightInfo(
      await getDelayData(selectedYear, selectedMonths, selectedCodes),
    );
    map.highlightStations(highlightInfo);
  };

  const selectId = "#vis5-select";
  const yearOptions = Object.keys(validYears).toSorted((a, b) =>
    a.localeCompare(b),
  );
  const select = d3
    .select(selectId)
    .append("select")
    .attr("class", "form-select w-50");

  select
    .selectAll("option")
    .data(yearOptions)
    .enter()
    .append("option")
    .text((d) => d)
    .attr("value", (d) => d)
    .property("selected", d => d === selectedYear);

  select.on("change", function () {
    const selectedValue = d3.select(this).property("value");
    selectedYear = selectedValue;
    reloadMap().then(()=>{});
  });
}

// --- Top Level Execution ---
// Because this is an ES module, we can use top-level await!

buildDOM(); 
const map = await makeVisualization();
makeSelect(map);