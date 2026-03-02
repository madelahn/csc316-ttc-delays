/*
    AI USE DISCLOSURE

    This would've been impossible for me to do completely
    on my own and is a lot of overhead that wouldn't be
    conductive to my learning.

    This was AI generated, although tweaked:
    - Most of the SubwayVisualizer
    - What draws the lines
    - What could add circles and highlights between segments

    These had more input from me - this had more line-by-line work:
    - Mapping out the stations as seen in line_export.json. I drew this out
      myself, but I used AI to process that into a format that this
      file can understand.
    - Making very small specific tweaks to cleaning up the dataset 
      that AI missed (e.g. station renamings)
    - Many (but not all) of the code in makeVisualization, since this has
      to be tailored to my datasource. That being said, certain "how-tos"
      were AI assisted, such as knowing how to interpolate and
      how to use linear scales with three or more checkpoints.
*/

const global_lowest = 0;
const global_highest = 2600;

let selectedYear = "2024";
/**
 * @type {string[]}
 */
let selectedMonths = [];
/**
 * @type {string[]}
 */
let selectedCodes = [];

/** @typedef {import('d3')} d3 */
/** @type {d3} */
const d3 = window.d3;

/*
    {
        "name": "keelesdale",
        "minutesLost": 0
    }

    {name: string, minutesLost: number}
*/

/**
 * @typedef {Object} StationEntry
 * @property {string} station_name - The display name of the station.
 * @property {number} x - X coordinate on the grid.
 * @property {number} y - Y coordinate on the grid.
 * @property {string} name_location - Label placement: TL|TM|TR|ML|MM|MR|BL|BM|BR|-.
 * '-' indicates an interchange where label is suppressed.
 */

/**
 * @typedef {Object} StationHighlight
 * @property {string} color - CSS-compatible color for the highlight.
 * @property {radius} number - How big the circle highlighting the station is.
 */

/**
 * @typedef {Object} SegmentEntry
 * @property {lineId} number
 * @property {string} stationA
 * @property {string} stationB
 * @property {string} color
 */

/**
 * @typedef {Object} LineEntry
 * @property {number} id - Unique identifier for the line.
 * @property {string} name - Display name of the subway line.
 * @property {[number, number, number]} color - RGB color array [0-255, 0-255, 0-255].
 * @property {StationEntry[]} stations - Ordered list of stations on this line.
 */

/**
 * @typedef {Object} ExportFormat
 * @property {number} grid_width - The width of the coordinate system.
 * @property {number} grid_height - The height of the coordinate system.
 * @property {LineEntry[]} lines - Array of subway lines to render.
 */

/**
 * @typedef {Object} VisualizerOptions
 * @property {number} [width=800] - SVG width in pixels.
 * @property {number} [height=600] - SVG height in pixels.
 * @property {number} [padding=50] - Padding around the map in pixels.
 * @property {number} [lineThickness=4] - Stroke width of the subway lines.
 * @property {number} [dotRadius=4] - Radius of the station circles.
 * @property {string} [fontFamily='sans-serif'] - Font family for station labels.
 * @property {string} [backgroundColor='white'] - CSS compatible background color.
 * @property {string} [textColor='black'] - CSS compatible Text color.
 */

/**
 * @typedef {Object} HighlightStyle
 * @property {string} [color] - CSS color string (e.g., "red", "rgba(0,0,0,0.5)").
 * @property {number} [radius] - Radius size for the highlight bubble.
 */

/**
 * @typedef {Object} SegmentDefinition
 * @property {number} lineId - The ID of the line the segment belongs to.
 * @property {string} stationA - Name of the starting station.
 * @property {string} stationB - Name of the ending station (must be adjacent to A).
 * @property {string} color - CSS color string for the segment highlight.
 */

/**
     * 
     * @param {{
    name: string;
    minutesLost: number;
}[]} minutesLostData 
     */
const getHighlightInfo = (minutesLostData) => {

  console.log("getHighlightInfo -", minutesLostData);



  const lowest = global_lowest; // d3.min(minutesOnly);
  const highest = global_highest; // d3.max(minutesOnly);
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
      // .attr("width", this.width)
      // .attr("height", this.height)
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

    /**
     * Make it sentence case.
     * @param {string} text name of the station.
     */
    const sentence_case = (text) => {
      return text
        .toLowerCase()
        .split(/([ -])/) // capture spaces and dashes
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

  /**
   * Highlights stations with support for individual styling.
   * * @param {{ name: string, color?: string, radius?: number }[]} requests
   * List of stations to highlight. Can be a simple string name or an object with style overrides.
   * @param {Object} defaultStyle - Fallback styles if not specified in the request object.
   */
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

      // this ends up being unused since interchanges have to be disambiguated.
      // except for line 5, we can ignore that.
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
            .attr("r", 0) // Animate from 0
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

  /**
   * Highlights line segments when needed.
   *
   * @param {SegmentEntry[]} segments
   * @returns void
   */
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

        // Note: Because we are highlighting adjacent stations,
        // a simple linear line is cleaner than trying to re-calculate the CatmullRom spline segment.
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
      .attr("stroke-width", this.lineThickness + 4) // Make highlight slightly thicker
      .attr("stroke-linecap", "round")
      .attr("d", (d) => segmentLineGen(d.points));
  }
}

async function makeVisualization() {
  /**
   * @type {ExportFormat}
   */
  const subwayData = await d3.json("assets/vis5/line_export.json");

  const stationNamesList = (() => {
    /**
     * @type {string[]}
     */
    const stn_names = [];
    for (const line of subwayData.lines) {
      for (const stn of line.stations) {
        stn_names.push(stn.station_name);
      }
    }
    return stn_names;
  })();

  /**
   * A set of all station names
   */
  const allStationNames = new Set();

  // Original dimensions: 800x500, line thickness 6; mess around to see what works best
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

  // /**
  //  * @type {{name: string, minutesLost: number}[]}
  //  */
  // const minutesLostData = await d3.json("assets/vis5/delay_minutes_2024.json");

  const minutesLostData = await getDelayData(
    selectedYear,
    selectedMonths,
    selectedCodes,
  );
  // console.log(minutesLostData.toSorted((a, b) => a.name.localeCompare(b.name)));
  const minutesOnly = minutesLostData.map((m) => m.minutesLost);

  const highlightInfo = getHighlightInfo(minutesLostData);

  /*
        SETS THE HIGHLIGHT STATE!!!
        The MAX delay (darkest red) is 2209.
        The lighest can effectively be treated as 0.
        Radius is a linear scale, color uses a recommended scale for color.

        The data uses delays ONLY in 2024. Measure is total delay MINUTES
        in that year.
        Interchanges are distinct, and are distanced apart a bit.
        Line 5 is unused because it has not opened yet.
    */

  // Watch for when vis5 section becomes active via the navigation
  const vis4Section = document.querySelector("#vis5-section");

  if (vis4Section) {
    let wasActive = vis4Section.classList.contains("active");

    // If already active when the observer is set up, render immediately
    if (wasActive) {
      map.render(subwayData);
      map.highlightStations(highlightInfo);
    }

    // Use MutationObserver to watch for class changes
    const observer = new MutationObserver(() => {
      const isActive = vis4Section.classList.contains("active");

      // Only trigger when transitioning from inactive to active
      if (isActive && !wasActive) {
        // Clear data binding and remove elements
        map.layers.lines.selectAll(".subway-line").data([]).exit().remove();
        map.layers.stations.selectAll(".station-dot").data([]).exit().remove();
        map.layers.bubbles
          .selectAll(".highlight-bubble")
          .data([])
          .exit()
          .remove();
        map.layers.labels.selectAll(".station-label").data([]).exit().remove();

        // Small delay to let the section slide in first
        setTimeout(() => {
          map.render(subwayData);
          map.highlightStations(highlightInfo);
        }, 100);
      }

      wasActive = isActive;
    });

    observer.observe(vis4Section, {
      attributes: true,
      attributeFilter: ["class"],
    });
  }
  return map;
}

const validYears = {
  2025: "TTC Subway Delay Data since 2025.csv",
  // 2018: "ttc-subway-delay-data-2018.csv",
  // 2019: "ttc-subway-delay-data-2019.csv",
  // 2020: "ttc-subway-delay-data-2020.csv",
  // 2021: "ttc-subway-delay-data-2021.csv",
  2022: "ttc-subway-delay-data-2022.csv",
  2023: "ttc-subway-delay-data-2023.csv",
  2024: "ttc-subway-delay-data-2024.csv",
};

/**
 * Returns the delay data. Most of the code was done by myself,
 * although I did ask AI for the existence of some functions.
 *
 * @param {string} year determines the dataset used (valid: 2018-2025)
 * @param {number[]} months_ COUNTS FROM 1 / only display these months, or blank for all.
 * @param {string[]} delay_codes filter by these delay codes, or blank for all
 * @returns {Promise<{name: string, minutesLost: number}[]>}
 */
async function getDelayData(year, months_, delay_codes) {
  const months = months_.map((v) => {
    if (typeof v === "string") {
      return safeParseInt(v) || 1;
    } else {
      return v;
    }
  });

  /**
   * @type {{changeFrom: string, changeTo: string}[]}
   */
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
  /**
   *
   * @param {string} s station. or something. MUST BE IN LOWERCASE
   * @return {string}
   */
  const stripStation = (s) => {
    return s.replace(" station", "").replace("statio", "");
  };
  /**
   *
   * @param {string} s
   * @returns {string}
   */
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
  /*
    Relative URL to the corresponding CSV file.
  */
  const filePath = `data/vis5_delays/${fileName}`;

  const safeParseInt = (s) => {
    try {
      return parseInt(s);
    } catch (e) {
      return undefined;
    }
  };
  // Date,Time,Day,Station,Code,Min Delay,Min Gap,Bound,Line,Vehicle
  const csvContent = await d3.csv(filePath, (d) => {
    const dateObj = d["Date"].split("/");
    const timeObj = d["Time"].split(":");
    // if ANY of these fields are null or undefined,
    // this row shall be filtered out
    const prelimObject = {
      year: safeParseInt(dateObj[0]),
      month: safeParseInt(dateObj[1]),
      day: safeParseInt(dateObj[2]),
      hour: safeParseInt(timeObj[0]),
      minute: safeParseInt(timeObj[1]),
      station: d["Station"],
      code: d["Code"],
      minDelay: d["Min Delay"],
      minGap: d["Min Gap"],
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
    /**
     * @type {{ [K in keyof (typeof prelimObject)]-?: NonNullable<(typeof prelimObject)[K]> }}
     */
    const prelimObj2 = prelimObject;
    return prelimObj2;
  });

  const mappedCsv = csvContent.map((v) => v);

  // contains delay instances only I want to ever deal with
  const filtered = mappedCsv.filter((d) => {
    const monthsSet = new Set(months);
    const delayCodesSet = new Set(delay_codes);
    return (
      (months.length === 0 || monthsSet.has(d.month)) &&
      (delay_codes.length === 0 || delayCodesSet.has(d.code))
    );
  });
  // thanks gpt for telling me that rollup exists
  const rolledUp = d3.rollup(
    filtered,
    (v) => d3.sum(v, (d) => d.minDelay),
    (d) => d.station,
  );
  const preRename = Array.from(rolledUp, ([k, v]) => ({
    name: k,
    minutesLost: v,
  }));
  // processing stuff to be compatible with my code
  const renamed = preRename.map((d) => ({
    name: renameStation(
      stripStation(d.name.toLowerCase().trim()).trim(),
    ).trim(),
    minutesLost: d.minutesLost,
  }));

  // can't use d3 rollup here - so again AI carried the rollup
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

/**
 * most code here was generated with some tweaking
 * @param {SubwayVisualizer} map
 */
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

  select.on("change", function (event) {
    const selectedValue = d3.select(this).property("value");
    selectedYear = selectedValue;
    reloadMap().then(()=>{});
  });
}

makeVisualization().then((map) => {
  makeSelect(map);
});
