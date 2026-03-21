/** @typedef {import('d3')} d3 */
/** @type {d3} */
const d3 = window.d3;

// Inject custom styles. Applying margin/padding exclusively to the container rather than the body fixes the double-scrollbar issue.
if (!document.getElementById("vis5-custom-styles")) {
  const style = document.createElement("style");
  style.id = "vis5-custom-styles";
  style.innerHTML = `
    #vis5-container { padding-top: 15px; padding-bottom: 60px; }
    #vis5-container button { transition: filter 0.1s ease, transform 0.1s ease; }
    #vis5-container button:active { filter: brightness(0.7); transform: scale(0.97); }
  `;
  document.head.appendChild(style);
}

const CA_MONTHS = ["JA", "FE", "MR", "AL", "MA", "JN", "JL", "AU", "SE", "OC", "NO", "DE"];

/**
 * The four+ letter codes are the actual codes found in the data (e.g. "EUAC").
 */
const delayCodes = {
  "equipment issue": {
    EUAC: "Air Conditioning",
    EUAL: "Alternating Current",
    EUATC: "ATC RC&S Equipment",
    EUBK: "Brakes",
    EUBO: "Body",
    EUCA: "Compressed Air",
    EUCH: "Chopper Control",
    EUCO: "Couplers",
    EUDO: "Door Problems - Faulty Equipment",
    EUHV: "High Voltage",
    EULT: "Lighting System",
    EULV: "Low Voltage",
    EUNT: "Equipment - No Trouble Found",
    EUPI: "Propulsion System",
    EUSC: "Speed Control Equipment",
    EUTL: "Trainline System",
    EUTM: "Traction Motors",
    EUTR: "Trucks",
    PUATC: "ATC Signals Other",
    PUCBI: "Central Logic Controller Failure",
    PUCSC: "Signal Control Problem - Signals",
    PUCSS: "Central Office Signalling System",
    PUSSW: "Track Switch Failure - Signal Related Problem",
  },
  "employee issue": {
    EUME: "RC&S Maintenance Error - (Human)",
    EUOE: "Rail Cars & Shops Opr. Error",
    MUCL: "Divisional Clerk Related",
    MUESA: "No Operator Immediately Available",
    MUIE: "Injured Employee",
    MULD: "Labour Dispute - Subway",
    MUNOA: "No Operator Immediately Available - Not E.S.A. Related",
    MUTD: "Training Department Related Delays",
    MUWR: "Work Refusal",
    TUATC: "ATC Operator Related",
    TUCC: "Transit Control Related Problems",
    TUMVS: "Operator Violated Signal",
    TUNIP: "Operator Not In Position",
    TUOS: "Operator Overshot Platform",
    TUSC: "Operator Overspeeding",
    TUSUP: "Supervisory Error",
  },
  "passenger issue": {
    MUD: "Door Problems - Passenger Related",
    MUDD: "Door Problems - Debris Related",
    MUI: "Injured or ill Customer (On Train) - Transported",
    MUIR: "Injured or ill Customer (On Train) - Medical Aid Refused",
    MUPAA: "Passenger Assistance Alarm Activated - No Trouble Found",
    MUPR1: "Priority One - Train in Contact With Person",
    PUTD: "Track Level Debris - Controllable",
    PUTDN: "Debris At Track Level - Uncontrollable",
    SUAE: "Assault / Employee Involved",
    SUAP: "Assault / Patron Involved",
    SUBT: "Bomb Threat",
    SUDP: "Disorderly Patron",
    SUEAS: "Emergency Alarm Station Activation",
    SUG: "Graffiti / Scratchiti",
    SUO: "Passenger Other",
    SUPOL: "Held By Polce - Non-TTC Related",
    SUSA: "Sexual Assault",
    SUSP: "Suspicious Package",
    SUUT: "Unauthorized at Track Level",
  },
};

const codeToCause = {};
for (const [cause, codes] of Object.entries(delayCodes)) {
  for (const code of Object.keys(codes)) {
    codeToCause[code] = cause;
  }
}

const global_lowest = 0;
const global_highest = 2000;

let selectedYear = "2024";
let selectedMonth = 0; 
let selectedHour = -1; 
let selectedCauses = ["equipment issue", "employee issue", "passenger issue"];
let selectedStation = null;

// File-scoped toggles
let toggleSidebar = () => {};
let isSidebarLocked = false;
let isSidebarOpen = false;

const sentence_case = (text) => {
  if (!text) return "";
  return text
    .toLowerCase()
    .split(/([ -])/)
    .map((part) => {
      if (part === " " || part === "-") return part;
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join("");
};

/**
 * Generates the DOM structure inside the container so HTML doesn't need to be modified.
 */
function buildDOM() {
  const container = d3.select("#vis5-container");
  container.html(""); 

  // Top header block configured for standard horizontal flexbox default
  const headerFlex = container.append("div")
    .style("display", "flex")
    .style("flex-wrap", "wrap")
    .style("gap", "30px")
    .style("margin-bottom", "30px")
    .style("align-items", "flex-start");

  // Left column: Text Content
  const textCol = headerFlex.append("div")
    .style("flex", "1 1 350px")
    .style("display", "flex")
    .style("flex-direction", "column")
    .style("gap", "15px");

  textCol.append("h2")
    .text("Where do the Delays Occur?")
    .style("margin", "0");

  textCol.append("p")
    .text("Some parts of the TTC subway network are more prone to delays than others. You can see which stations get the most delays. If your commute passes a weak point, plan ahead.")
    .style("margin", "0");

  // Right column: User interactive controls
  headerFlex.append("div")
    .attr("id", "vis5-controls-col")
    .style("flex", "1 1 400px")
    .style("display", "flex")
    .style("flex-direction", "column")
    .style("gap", "20px");

  // Bottom Wrapper: Visualisation & Collapsible Sidebar Panel
  const mapWrapper = container.append("div")
    .attr("id", "vis5-map-wrapper")
    .style("position", "relative")
    .style("width", "100%")
    .style("background", "#1a1a1e") 
    .style("border-radius", "16px")
    .style("overflow", "hidden")
    .style("box-shadow", "0 4px 6px rgba(0, 0, 0, 0.5)")
    .style("padding-bottom", "10px");

  // External SVGs loaded as images
  const _barChartSVG = '<img src="https://unpkg.com/bootstrap-icons@1.11.3/icons/bar-chart-fill.svg" width="16" height="16" alt="Chart" style="vertical-align: middle; margin-right: 6px; filter: invert(1);" />';
  
  const sidebarToggleBtn = mapWrapper.append("button")
    .attr("id", "vis5-sidebar-toggle")
    .html(_barChartSVG + "Show Analytics")
    .style("position", "absolute")
    .style("top", "20px")
    .style("right", "20px")
    .style("z-index", "1001")
    .style("padding", "10px 16px")
    .style("background", "#111")
    .style("color", "#fff")
    .style("border", "1px solid #444")
    .style("border-radius", "20px")
    .style("cursor", "pointer")
    .style("font-weight", "bold")
    .style("box-shadow", "0 4px 6px rgba(0,0,0,0.3)");

  // Append Main Visualisation Node
  mapWrapper.append("div").attr("id", "vis5").attr("class", "vis");

  // Side bar creation
  const sidebar = mapWrapper.append("div")
    .attr("id", "vis5-sidebar")
    .style("position", "absolute")
    .style("top", "0")
    .style("right", "0")
    .style("width", "90%")
    .style("max-width", "22em") 
    .style("height", "100%")
    .style("background", "rgba(26, 26, 30, 0.98)")
    .style("box-shadow", "0 0 20px rgba(0,0,0,0.8)")
    .style("transform", "translateX(105%)")
    .style("z-index", "1002")
    .style("display", "flex")
    .style("flex-direction", "column")
    .style("border-left", "1px solid #333");

  const sidebarHeader = sidebar.append("div")
    .style("display", "flex")
    .style("justify-content", "space-between")
    .style("align-items", "center")
    .style("padding", "15px 20px")
    .style("border-bottom", "1px solid #333")
    .style("background", "transparent");

  sidebarHeader.append("h3")
    .text("Analytics")
    .style("margin", "0")
    .style("font-size", "1.1rem")
    .style("color", "#fff");

  const sidebarActions = sidebarHeader.append("div")
    .style("display", "flex")
    .style("gap", "8px")
    .style("align-items", "center");

  const lockBtn = sidebarActions.append("button")
    .attr("id", "vis5-lock-btn")
    .style("background", "transparent")
    .style("border-radius", "16px")
    .style("cursor", "pointer")
    .style("padding", "6px 12px")
    .style("display", "flex")
    .style("align-items", "center")
    .style("justify-content", "center")
    .style("box-shadow", "0 2px 4px rgba(0,0,0,0.3)");

  const _lockSVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M8 1a2 2 0 0 1 2 2v4H6V3a2 2 0 0 1 2-2zm3 6V3a3 3 0 0 0-6 0v4a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/></svg>';
  const _unlockSVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M11 1a2 2 0 0 0-2 2v4a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h5V3a3 3 0 0 1 6 0v4a.5.5 0 0 1-1 0V3a2 2 0 0 0-2-2z"/></svg>';

  const updateLockBtn = () => {
    lockBtn.html(isSidebarLocked ? _lockSVG : _unlockSVG);
    lockBtn.attr("title", isSidebarLocked ? 
      "Sidebar won't collapse when empty space on the map is clicked. Click here to toggle." : 
      "Sidebar will collapse when empty space on the map is clicked. Click here to toggle.");
    lockBtn.style("color", isSidebarLocked ? "#f8c300" : "#fff");
    lockBtn.style("border", isSidebarLocked ? "1px solid #f8c300" : "1px solid #666");

    const closeBtn = d3.select("#vis5-close-sidebar");
    if (isSidebarLocked) {
      closeBtn.style("opacity", 0.3)
              .style("cursor", "not-allowed")
              .attr("title", "Turn off the lock first");
    } else {
      closeBtn.style("opacity", 1)
              .style("cursor", "pointer")
              .attr("title", "X (ESC)");
    }
  };
  updateLockBtn();

  lockBtn.on("click", () => {
    isSidebarLocked = !isSidebarLocked;
    updateLockBtn();
  });

  sidebarActions.append("button")
    .attr("id", "vis5-deselect-btn")
    .text("Deselect")
    .style("background", "transparent")
    .style("color", "#da251d")
    .style("border", "1px solid #da251d")
    .style("border-radius", "16px")
    .style("cursor", "pointer")
    .style("padding", "6px 12px")
    .style("font-weight", "bold")
    .style("font-size", "0.8rem")
    .style("display", "none");

  sidebarActions.append("button")
    .attr("id", "vis5-close-sidebar")
    .text("X (ESC)")
    .style("background", "#da251d")
    .style("color", "#fff")
    .style("border", "none")
    .style("border-radius", "20px") 
    .style("cursor", "pointer")
    .style("padding", "6px 12px")
    .style("font-weight", "bold")
    .style("font-size", "0.8rem")
    .style("box-shadow", "0 2px 4px rgba(0,0,0,0.3)");

  sidebar.append("div")
    .attr("id", "vis5-histograms")
    .style("flex", "1")
    .style("overflow-y", "auto")
    .style("padding", "15px")
    .style("display", "flex")
    .style("flex-direction", "column")
    .style("gap", "20px")
    .style("color", "#fff");

  let currentSide = "right";

  // Handles seamlessly shifting sidebar location without buggy transitions
  toggleSidebar = (force, sidePreference = null) => {
    const willOpen = force !== undefined ? force : !isSidebarOpen;
    const targetSide = sidePreference || currentSide;
    
    if (willOpen) {
      if (!isSidebarOpen || targetSide !== currentSide) {
        
        sidebar.style("transition", "none"); // Disable transitions to snap to starting position
        
        if (targetSide === "left") {
          sidebar.style("left", "0").style("right", "auto").style("border-right", "1px solid #333").style("border-left", "none");
          sidebar.style("transform", "translateX(-105%)");
        } else {
          sidebar.style("right", "0").style("left", "auto").style("border-left", "1px solid #333").style("border-right", "none");
          sidebar.style("transform", "translateX(105%)");
        }
        
        currentSide = targetSide;
        isSidebarOpen = true;
        sidebarToggleBtn.style("display", "none");

        // Force browser layout repaint to apply the invisible shift
        sidebar.node().getBoundingClientRect();

        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            sidebar.style("transition", "transform 0.4s cubic-bezier(0.4, 0, 0.2, 1)");
            sidebar.style("transform", "translateX(0)");
          });
        });
      }
    } else if (!willOpen && isSidebarOpen) {
      isSidebarOpen = false;
      sidebar.style("transform", currentSide === "left" ? "translateX(-105%)" : "translateX(105%)");
      sidebarToggleBtn.style("display", "block");
    }

    // Dynamic Zoom Controls Logic
    const zc = d3.select("#vis5-zoom-controls");
    if (isSidebarOpen) {
      if (currentSide === "left") {
        zc.style("left", "auto").style("right", "20px").style("flex-direction", "column");
      } else {
        zc.style("left", "20px").style("right", "auto").style("flex-direction", "column");
      }
    } else {
      zc.style("left", "auto").style("right", "20px").style("flex-direction", "row");
    }

    if (window.vis5MapInstance) window.vis5MapInstance.updateCursor();
  };

  sidebarToggleBtn.on("click", () => toggleSidebar(true));
  d3.select("#vis5-close-sidebar").on("click", () => {
    if(!isSidebarLocked) toggleSidebar(false);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isSidebarOpen && !isSidebarLocked) {
      toggleSidebar(false);
    }
  });

  if (d3.select("#vis5-tooltip").empty()) {
    d3.select("body")
      .append("div")
      .attr("id", "vis5-tooltip")
      .style("position", "absolute")
      .style("opacity", 0)
      .style("background", "#1a1a1e") 
      .style("color", "#fff") 
      .style("padding", "8px 12px")
      .style("border", "1px solid #444")
      .style("border-radius", "6px")
      .style("pointer-events", "none")
      .style("font-size", "13px")
      .style("z-index", 1000)
      .style("box-shadow", "0 4px 8px rgba(0,0,0,0.5)");
  }
}

/**
 * @param {{name: string; minutesLost: number;}[]} minutesLostData
 */
const getHighlightInfo = (minutesLostData) => {
  const lowest = global_lowest;
  let highest = global_highest;

  if (selectedMonth !== 0 && selectedHour !== -1) highest /= 18;
  else if (selectedMonth !== 0) highest /= 7;
  else if (selectedHour !== -1) highest /= 7;

  const middle = (lowest + highest) * 0.5;

  const colorScale = d3
    .scaleLinear()
    .domain([lowest, middle, highest])
    .range(["#ffcc00", "#ed790f", "#da251d"])
    .interpolate(d3.interpolateLab)
    .clamp(true); 

  const radiusScale = d3
    .scaleLinear()
    .domain([lowest, highest])
    .range([3, 25])
    .clamp(true);

  const highlightInfo = minutesLostData.map((mld) => {
    return {
      name: mld.name,
      color: colorScale(mld.minutesLost),
      radius: radiusScale(mld.minutesLost),
      minutesLost: mld.minutesLost,
    };
  });

  return {
    highlights: highlightInfo.sort((a, b) => a.radius - b.radius),
    colorScale,
    lowest,
    highest,
  };
};

class SubwayVisualizer {
  constructor(containerId, options = {}) {
    this.container = d3.select(containerId);
    this.width = options.width || 800;
    this.height = options.height || 600;
    this.padding = options.padding || 50;
    this.lineThickness = options.lineThickness || 4;
    this.dotRadius = options.dotRadius || 4;
    this.backgroundColor = options.backgroundColor || "transparent";
    this.textColor = options.textColor || "#fff";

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
      .style("background", this.backgroundColor)
      .style("touch-action", "none"); // Mitigate scroll jump and native zooming actions

    this.mainGroup = this.svg.append("g")
      .attr("class", "main-zoom-group")
      .style("will-change", "transform"); // Hardware acceleration optimization for zoom dragging

    // Setting up the zoom configuration
    this.zoom = d3.zoom()
      .scaleExtent([1, 5])
      .translateExtent([[0, 0], [this.width, this.height]]) // Prevents panning outside bounds
      .on("zoom", (e) => {
        this.mainGroup.attr("transform", e.transform);
        this.updateCursor();
      });

    this.svg.call(this.zoom);

    // Clicking map background collapses sidebar, but dragging works safely.
    this.svg.on("click", () => {
      if (typeof toggleSidebar === "function" && !isSidebarLocked) toggleSidebar(false);
    });

    this.svg.on("mousedown", () => {
      const k = d3.zoomTransform(this.svg.node()).k;
      if (k > 1 && !isSidebarOpen) {
          this.svg.style("cursor", "grabbing");
      }
    }).on("mouseup", () => {
      this.updateCursor();
    }).on("mouseleave", () => {
      this.updateCursor();
    });

    this.layers = {
      lines: this.mainGroup.append("g").attr("class", "layer-lines"),
      stations: this.mainGroup.append("g").attr("class", "layer-stations"),
      pulse: this.mainGroup.append("g").attr("class", "layer-pulse"), 
      rings: this.mainGroup.append("g").attr("class", "layer-rings"), 
      bubbles: this.mainGroup.append("g").attr("class", "layer-bubbles"), 
      labels: this.mainGroup.append("g").attr("class", "layer-labels"),
      legend: this.svg.append("g").attr("class", "layer-legend"), // Stays fixed visually on screen
    };

    this.data = null;
    this.scales = { x: null, y: null };
  }

  updateCursor() {
    const k = d3.zoomTransform(this.svg.node()).k;
    if (k > 1 && !isSidebarOpen) {
      this.svg.style("cursor", "grab");
    } else {
      this.svg.style("cursor", "default");
    }
  }

  zoomIn() {
    this.svg.transition().duration(300).call(this.zoom.scaleBy, 1.5);
  }

  zoomOut() {
    this.svg.transition().duration(300).call(this.zoom.scaleBy, 1 / 1.5);
  }

  resetZoom() {
    this.svg.transition().duration(500).call(this.zoom.transform, d3.zoomIdentity);
  }

  showTooltip(e, stationName, nameLocation) {
    const minutes = this.delayLookup.get(stationName) || 0;
    const tooltip = d3.select("#vis5-tooltip");

    let timeContext = "";
    if (selectedMonth !== 0) {
      const standardMonth = d3.timeFormat("%b")(new Date(2000, selectedMonth - 1, 1));
      timeContext = ` (in ${standardMonth} ${selectedYear})`;
    } else {
      timeContext = ` (in ${selectedYear})`;
    }

    let hourContext = "";
    if (selectedHour !== -1) {
      const h1 = selectedHour.toString().padStart(2, '0');
      const h2 = (selectedHour + 1).toString().padStart(2, '0');
      hourContext = `, ${h1}:00 to ${h2}:00 only`;
    }

    let days = 365;
    if (selectedMonth !== 0 && selectedHour !== -1) {
      days = 365 / (24 * 12);
    } else if (selectedMonth !== 0) {
      days = 365 / 12;
    } else if (selectedHour !== -1) {
      days = 365 / 24;
    }
    
    const perDay = (minutes / days).toFixed(2);
    const perDayText = `(${perDay} minutes per day)`;

    tooltip.html(`<strong>${sentence_case(stationName)}</strong><br/><span style="color: #f8c300;">${minutes} minutes lost</span>${timeContext}${hourContext}<br/><span style="color: #aaa; font-size: 0.9em;">${perDayText}</span>`);

    tooltip.style("opacity", 0.01);
    const tNode = tooltip.node();
    const tw = tNode.offsetWidth || 100;
    const th = tNode.offsetHeight || 40;

    let left, top;
    const gap = 15;

    switch (nameLocation) {
      case "TL":
        left = e.pageX - gap - tw;
        top = e.pageY - gap - th;
        break;
      case "BR":
        left = e.pageX + gap;
        top = e.pageY + gap;
        break;
      case "BL":
        left = e.pageX - gap - tw;
        top = e.pageY + gap;
        break;
      case "TM":
        left = e.pageX - tw / 2;
        top = e.pageY - gap - th;
        break;
      case "BM":
        left = e.pageX - tw / 2;
        top = e.pageY + gap;
        break;
      case "ML":
        left = e.pageX - gap - tw;
        top = e.pageY - th / 2;
        break;
      case "MR":
        left = e.pageX + gap;
        top = e.pageY - th / 2;
        break;
      case "MM":
        left = e.pageX - tw / 2;
        top = e.pageY - th / 2;
        break;
      default:
        left = e.pageX + gap;
        top = e.pageY - gap - th;
        break; 
    }

    tooltip
      .style("left", left + "px")
      .style("top", top + "px")
      .transition()
      .duration(200)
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
      .attr("stroke", (d) => `rgb(${d.color.join(",")})`)
      .on("click", (e) => {
        // Prevent click events on lines from bubbling to SVG map background
        e.stopPropagation(); 
      });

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
      .attr("fill", "#fff")
      .attr("stroke", (d) => `rgb(${d.lineColor.join(",")})`)
      .attr("stroke-width", 2)
      .style("cursor", "pointer")
      .on("click", (e, d) => {
        e.stopPropagation(); 
        if (this.onStationClick) {
          const svgRect = this.svg.node().getBoundingClientRect();
          const relativeX = e.clientX - svgRect.left;
          this.onStationClick(d.station_name, relativeX, svgRect.width);
        }
      })
      .on("mouseover", (e, d) =>
        this.showTooltip(e, d.station_name, d.name_location),
      )
      .on("mouseout", () => this.hideTooltip());

    const labelStations = allStations.filter((s) => s.name_location !== "-");

    this.layers.labels
      .selectAll(".station-label")
      .data(labelStations)
      .join("text")
      .attr("class", "station-label")
      .text((d) => sentence_case(d.station_name))
      .attr("font-size", "10px")
      .style("fill", this.textColor)
      .style("text-shadow", "0px 1px 3px rgba(0,0,0,0.8)") 
      .style("pointer-events", "none") 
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

  drawLegend(colorScale, min, max) {
    this.layers.legend.selectAll("*").remove();

    const legendWidth = 200;
    const legendHeight = 15;
    const xOffset = 20;
    const yOffset = this.height - 40;

    const defs = this.svg.selectAll("defs").data([0]).join("defs");
    const gradientId = "legend-gradient";
    const gradient = defs
      .selectAll(`#${gradientId}`)
      .data([0])
      .join("linearGradient")
      .attr("id", gradientId)
      .attr("x1", "0%")
      .attr("y1", "0%")
      .attr("x2", "100%")
      .attr("y2", "0%");

    const middle = (min + max) * 0.5;
    const middlePercent = ((middle - min) / (max - min)) * 100;

    gradient
      .selectAll("stop")
      .data([
        { offset: "0%", color: colorScale(min) },
        { offset: `${middlePercent}%`, color: colorScale(middle) },
        { offset: "100%", color: colorScale(max) },
      ])
      .join("stop")
      .attr("offset", (d) => d.offset)
      .attr("stop-color", (d) => d.color);

    const g = this.layers.legend.attr(
      "transform",
      `translate(${xOffset}, ${yOffset})`,
    );

    g.append("rect")
      .attr("width", legendWidth)
      .attr("height", legendHeight)
      .attr("fill", `url(#${gradientId})`)
      .attr("stroke", "#444")
      .attr("stroke-width", 1);

    const xScale = d3.scaleLinear().domain([min, max]).range([0, legendWidth]);
    const xAxis = d3
      .axisBottom(xScale)
      .ticks(5)
      .tickFormat((d) => `${Math.round(d)}m`);

    g.append("g")
      .attr("transform", `translate(0, ${legendHeight})`)
      .call(xAxis)
      .selectAll("text")
      .style("fill", this.textColor);

    g.selectAll(".domain, .tick line").style("stroke", "#666");

    g.append("text")
      .attr("x", 0)
      .attr("y", -8)
      .text("Delay Minutes")
      .style("fill", this.textColor)
      .style("font-size", "12px")
      .style("font-weight", "bold");
  }

  highlightStations(requests) {
    if (!this.data) return;

    const baseColor = "rgba(255, 215, 0, 0.5)";
    const baseRadius = this.dotRadius * 4;

    this.delayLookup.clear();
    const standardizedRequests = requests.map((req) => {
      if (typeof req === "string")
        return {
          name: req,
          color: baseColor,
          radius: baseRadius,
          minutesLost: 0,
        };
      return {
        name: req.name,
        color: req.color || baseColor,
        radius: req.radius || baseRadius,
        minutesLost: req.minutesLost || 0,
      };
    });

    const targets = [];
    standardizedRequests.forEach((req) => {
      this.delayLookup.set(req.name, req.minutesLost);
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
            name_location: foundStation.name_location,
          });
        }
      }
    });

    const selectedTargets = targets.filter(
      (d) => d.station_name === selectedStation,
    );

    this.layers.pulse
      .selectAll(".pulse-circle")
      .data(selectedTargets, (d) => d.station_name)
      .join(
        (enter) =>
          enter
            .append("circle")
            .attr("class", "pulse-circle")
            .attr("fill", "rgba(255, 255, 255, 0.15)")
            .attr("cx", (d) => this.scales.x(d.x))
            .attr("cy", (d) => this.scales.y(d.y))
            .attr("r", (d) => d.targetRadius)
            .call(animatePulse),
        (update) =>
          update
            .attr("cx", (d) => this.scales.x(d.x))
            .attr("cy", (d) => this.scales.y(d.y)),
        (exit) => exit.remove(),
      );

    function animatePulse(selection) {
      selection
        .transition()
        .duration(1500)
        .ease(d3.easeCubicOut)
        .attr("r", (d) => d.targetRadius + 50) 
        .style("opacity", 0)
        .transition()
        .duration(0)
        .attr("r", (d) => d.targetRadius)
        .style("opacity", 1)
        .on("end", function () {
          d3.select(this).call(animatePulse);
        });
    }

    this.layers.rings
      .selectAll(".selection-ring")
      .data(selectedTargets, (d) => d.station_name)
      .join(
        (enter) =>
          enter
            .append("circle")
            .attr("class", "selection-ring")
            .attr("fill", "none")
            .attr("stroke", "#fff")
            .attr("stroke-width", 4)
            .attr("cx", (d) => this.scales.x(d.x))
            .attr("cy", (d) => this.scales.y(d.y))
            .attr("r", 0)
            .call((enter) =>
              enter
                .transition()
                .duration(500)
                .attr("r", (d) => d.targetRadius),
            ),
        (update) =>
          update
            .attr("cx", (d) => this.scales.x(d.x))
            .attr("cy", (d) => this.scales.y(d.y))
            .transition()
            .duration(500)
            .attr("r", (d) => d.targetRadius),
        (exit) => exit.remove(),
      );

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
      )
      .attr("stroke", "none")
      .style("cursor", "pointer")
      .on("click", (e, d) => {
        e.stopPropagation(); 
        if (this.onStationClick) {
          const svgRect = this.svg.node().getBoundingClientRect();
          const relativeX = e.clientX - svgRect.left;
          this.onStationClick(d.station_name, relativeX, svgRect.width);
        }
      })
      .on("mouseover", (e, d) =>
        this.showTooltip(e, d.station_name, d.name_location),
      )
      .on("mouseout", () => this.hideTooltip());
  }
}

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

let cachedYear = null;
let cachedCsv = [];

async function fetchCsvData() {
  if (cachedYear === selectedYear) return cachedCsv;

  const fileName = validYears[selectedYear];
  if (fileName === undefined) {
    console.error("Invalid year name!");
    return [];
  }

  const filePath = `data/vis5_delays/${fileName}`;
  const safeParseInt = (s) => {
    try {
      return parseInt(s);
    } catch (e) {
      return undefined;
    }
  };

  cachedCsv = await d3.csv(filePath, (d) => {
    const dateObj = d["Date"].replace(/-/g, "/").split("/");
    const timeObj = d["Time"].split(":");
    
    const y = safeParseInt(dateObj[0]);
    const m = safeParseInt(dateObj[1]);
    const d_val = safeParseInt(dateObj[2]);
    let dow = undefined;
    if (y !== undefined && m !== undefined && d_val !== undefined) {
      dow = new Date(y, m - 1, d_val).getDay();
    }
    
    const prelimObject = {
      year: y,
      month: m,
      day: d_val,
      dayOfWeek: dow,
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

    if (Object.values(prelimObject).some((v) => v === undefined || v === null))
      return undefined;
    return prelimObject;
  });

  cachedYear = selectedYear;
  return cachedCsv;
}

async function getDelayData() {
  const csvContent = await fetchCsvData();

  const validCodes = new Set();
  selectedCauses.forEach((cause) => {
    if (delayCodes[cause]) {
      Object.keys(delayCodes[cause]).forEach((c) => validCodes.add(c));
    }
  });

  const filtered = csvContent.filter((d) => {
    const monthMatch = selectedMonth === 0 || d.month === selectedMonth;
    const codeMatch = validCodes.has(d.code);
    let hourMatch = true;
    if (selectedHour !== -1) {
      const startHour = d.hour + d.minute / 60;
      const endHour = startHour + d.minDelay / 60;
      hourMatch = startHour < selectedHour + 1 && endHour >= selectedHour;
    }
    return monthMatch && codeMatch && hourMatch;
  });

  const rolledUp = d3.rollup(
    filtered,
    (v) => ({
      minutesLost: d3.sum(v, (d) => d.minDelay),
      lines: Array.from(
        new Set(v.map((d) => d.line).filter((l) => l && l.trim() !== "")),
      ),
    }),
    (d) => d.station,
  );

  const preRename = Array.from(rolledUp, ([k, v]) => ({
    name: k,
    minutesLost: v.minutesLost,
    lines: v.lines,
  }));

  const renamed = preRename.map((d) => ({
    name: renameStation(
      stripStation(d.name.toLowerCase().trim()).trim(),
    ).trim(),
    minutesLost: d.minutesLost,
    lines: d.lines,
  }));

  const renamed2 = Array.from(
    renamed
      .reduce((acc, { name, minutesLost, lines }) => {
        if (!acc.has(name))
          acc.set(name, { name, minutesLost: 0, lines: new Set() });
        const item = acc.get(name);
        item.minutesLost += minutesLost;
        lines.forEach((l) => item.lines.add(l));
        return acc;
      }, new Map())
      .values(),
  ).map((d) => ({ ...d, lines: Array.from(d.lines) }));

  return renamed2;
}

async function updateHistograms() {
  const container = d3.select("#vis5-histograms");
  container.html(""); 

  const csvContent = await fetchCsvData();

  const validCodes = new Set();
  selectedCauses.forEach((cause) => {
    if (delayCodes[cause])
      Object.keys(delayCodes[cause]).forEach((c) => validCodes.add(c));
  });

  const stationFiltered = csvContent.filter((d) => {
    if (!validCodes.has(d.code)) return false;
    
    if (selectedStation) {
      const sName = renameStation(
        stripStation(d.station.toLowerCase().trim()).trim(),
      ).trim();
      return sName === selectedStation;
    }
    return true; 
  });

  const stackKeys = ["equipment issue", "employee issue", "passenger issue"];
  const stackColors = d3
    .scaleOrdinal()
    .domain(stackKeys)
    .range(["#3498db", "#f39c12", "#2ecc71"]); 

  const processDataForStack = (data, timeKeyGetter, minKey, maxKey) => {
    const grouped = d3.group(data, timeKeyGetter);
    const plotData = [];
    for (let i = minKey; i <= maxKey; i++) {
      const binData = grouped.get(i) || [];
      const binObj = {
        key: i,
        "equipment issue": 0,
        "employee issue": 0,
        "passenger issue": 0,
      };
      binData.forEach((d) => {
        const cause = codeToCause[d.code];
        if (cause && binObj[cause] !== undefined) {
          binObj[cause] += d.minDelay;
        }
      });
      binObj.total =
        binObj["equipment issue"] +
        binObj["employee issue"] +
        binObj["passenger issue"];
      plotData.push(binObj);
    }
    return plotData;
  };

  const drawHistogram = (plotData, title, formatLabel) => {
    const outerWrapper = container.append("div").style("width", "100%").style("display", "flex").style("justify-content", "center");
    const wrapper = outerWrapper.append("div").style("width", "100%").style("max-width", "240px");

    wrapper
      .append("h4")
      .text(title)
      .style("margin-top", "0")
      .style("margin-bottom", "10px")
      .style("color", "#fff")
      .style("font-size", "0.95rem");

    const legendDiv = wrapper
      .append("div")
      .style("display", "flex")
      .style("gap", "10px")
      .style("margin-bottom", "5px")
      .style("font-size", "10px")
      .style("color", "#ccc");
    stackKeys.forEach((k) => {
      const l = legendDiv
        .append("div")
        .style("display", "flex")
        .style("align-items", "center")
        .style("gap", "4px");
      l.append("div")
        .style("width", "8px")
        .style("height", "8px")
        .style("background-color", stackColors(k));
      l.append("span").text(sentence_case(k));
    });

    const width = 240; 
    const height = 150; 
    const margin = { top: 10, right: 10, bottom: 30, left: 45 };

    const svg = wrapper
      .append("svg")
      .attr("viewBox", `0 0 ${width} ${height}`)
      .style("width", "100%")
      .style("height", "auto")
      .style("background", "transparent");

    const x = d3
      .scaleBand()
      .domain(plotData.map((d) => d.key))
      .range([margin.left, width - margin.right])
      .padding(0.1);

    const y = d3
      .scaleLinear()
      .domain([0, d3.max(plotData, (d) => d.total) || 1]) 
      .range([height - margin.bottom, margin.top]);

    const stack = d3.stack().keys(stackKeys);
    const series = stack(plotData);

    const groups = svg
      .append("g")
      .selectAll("g")
      .data(series)
      .join("g")
      .attr("fill", (d) => stackColors(d.key));

    groups
      .selectAll("rect")
      .data((d) =>
        d.map((item) => {
          item.cause = d.key;
          return item;
        }),
      )
      .join("rect")
      .attr("x", (d) => x(d.data.key))
      .attr("y", (d) => y(d[1]))
      .attr("height", (d) => y(d[0]) - y(d[1]))
      .attr("width", x.bandwidth())
      .style("cursor", "pointer")
      .on("mouseover", function(e, d) {
        const tooltip = d3.select("#vis5-tooltip");
        const xAxisVal = formatLabel(d.data.key);
        tooltip.html(`<strong>${sentence_case(d.cause)}</strong><br/><span style="color: #aaa;">${xAxisVal}</span><br/><span style="color: #f8c300;">${d[1] - d[0]} mins lost</span>`);
        tooltip.transition().duration(100).style("opacity", 1);
      })
      .on("mousemove", function(e) {
        const tooltip = d3.select("#vis5-tooltip");
        tooltip.style("left", (e.pageX + 15) + "px")
               .style("top", (e.pageY - 15) + "px");
      })
      .on("mouseout", function() {
        d3.select("#vis5-tooltip").transition().duration(200).style("opacity", 0);
      });

    const xAxis = d3.axisBottom(x).tickFormat(formatLabel);
    
    if (plotData.length > 12) {
      xAxis.tickValues(plotData.map((d) => d.key).filter((k) => k % 4 === 0)); 
    }

    svg.append("g")
       .attr("transform", `translate(0,${height - margin.bottom})`)
       .call(xAxis)
       .selectAll("text").style("fill", "#fff").style("font-size", "9px");

    svg.append("g")
       .attr("transform", `translate(${margin.left},0)`)
       .call(d3.axisLeft(y).ticks(5).tickFormat((d) => d + "m"))
       .selectAll("text").style("fill", "#fff").style("font-size", "9px");

    wrapper.selectAll(".domain, .tick line").style("stroke", "#666");
  };

  const displayTitle = selectedStation ? sentence_case(selectedStation) : "All Stations";

  if (selectedMonth === 0) {
    let monthData = stationFiltered;
    if (selectedHour !== -1) {
      monthData = monthData.filter((d) => {
        const startHour = d.hour + d.minute / 60;
        const endHour = startHour + d.minDelay / 60;
        return startHour < selectedHour + 1 && endHour >= selectedHour;
      });
    }
    const plotData = processDataForStack(monthData, (d) => d.month, 1, 12);
    drawHistogram(plotData, `Monthly Delays: ${displayTitle}`, (val) => CA_MONTHS[val - 1]);
  }

  if (selectedHour === -1) {
    let hourData = stationFiltered;
    if (selectedMonth !== 0) {
      hourData = hourData.filter((d) => d.month === selectedMonth);
    }
    const plotData = processDataForStack(hourData, (d) => d.hour, 0, 23);
    drawHistogram(
      plotData,
      `Hourly Delays: ${displayTitle}`,
      (val) => val.toString().padStart(2, "0")
    );
  }

  let dowData = stationFiltered;
  if (selectedMonth !== 0) {
    dowData = dowData.filter((d) => d.month === selectedMonth);
  }
  if (selectedHour !== -1) {
    dowData = dowData.filter((d) => {
      const startHour = d.hour + d.minute / 60;
      const endHour = startHour + d.minDelay / 60;
      return startHour < selectedHour + 1 && endHour >= selectedHour;
    });
  }
  const dowPlotData = processDataForStack(dowData, (d) => d.dayOfWeek, 0, 6);
  const daysOfWeek = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  drawHistogram(
    dowPlotData,
    `Day of Week Delays: ${displayTitle}`,
    (val) => daysOfWeek[val]
  );
}

function buildControls(map) {
  const controlsCol = d3.select("#vis5-controls-col");
  controlsCol.html("");

  // Map Zoom UI Controller
  const mapWrapper = d3.select("#vis5-map-wrapper");
  mapWrapper.select("#vis5-zoom-controls").remove();

  const zoomControls = mapWrapper.append("div")
    .attr("id", "vis5-zoom-controls")
    .style("position", "absolute")
    .style("bottom", "20px")
    .style("left", "auto")
    .style("right", "20px")
    .style("display", "flex")
    .style("flex-direction", "row")
    .style("gap", "5px")
    .style("z-index", "1000")
    .style("transition", "left 0.4s, right 0.4s, flex-direction 0.4s"); // Smooth transition when matching sidebar

  zoomControls.append("button")
    .html('<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path fill-rule="evenodd" d="M8 2a.5.5 0 0 1 .5.5v5h5a.5.5 0 0 1 0 1h-5v5a.5.5 0 0 1-1 0v-5h-5a.5.5 0 0 1 0-1h5v-5A.5.5 0 0 1 8 2Z"/></svg>')
    .attr("title", "Zoom In")
    .style("width", "36px").style("height", "36px")
    .style("border-radius", "8px")
    .style("border", "1px solid #444")
    .style("background", "#111")
    .style("color", "#fff")
    .style("cursor", "pointer")
    .style("display", "flex").style("align-items", "center").style("justify-content", "center")
    .on("click", () => map.zoomIn());

  zoomControls.append("button")
    .html('<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path fill-rule="evenodd" d="M2 8a.5.5 0 0 1 .5-.5h11a.5.5 0 0 1 0 1h-11A.5.5 0 0 1 2 8Z"/></svg>')
    .attr("title", "Zoom Out")
    .style("width", "36px").style("height", "36px")
    .style("border-radius", "8px")
    .style("border", "1px solid #444")
    .style("background", "#111")
    .style("color", "#fff")
    .style("cursor", "pointer")
    .style("display", "flex").style("align-items", "center").style("justify-content", "center")
    .on("click", () => map.zoomOut());

  zoomControls.append("button")
    .html('<svg width="16" height="16" fill="currentColor" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M8 3a5 5 0 1 1-4.546 2.914.5.5 0 0 0-.908-.417A6 6 0 1 0 8 2v1z"/><path d="M8 4.466V.534a.25.25 0 0 0-.41-.192L5.23 2.308a.25.25 0 0 0 0 .384l2.36 1.966A.25.25 0 0 0 8 4.466z"/></svg>')
    .attr("title", "Reset Zoom")
    .style("width", "36px").style("height", "36px")
    .style("border-radius", "8px")
    .style("border", "1px solid #444")
    .style("background", "#111")
    .style("color", "#fff")
    .style("cursor", "pointer")
    .style("display", "flex").style("align-items", "center").style("justify-content", "center")
    .on("click", () => map.resetZoom());

  d3.select("#vis5-deselect-btn").on("click", () => {
    selectedStation = null;
    const { highlights } = getHighlightInfo(rawDelayData);
    map.highlightStations(highlights);
    updateStationSearchList();
    updateHistograms();
    updateDeselectBtnVisibility();
  });

  let rawDelayData = [];

  const updateDeselectBtnVisibility = () => {
    const btn = d3.select("#vis5-deselect-btn");
    if (!btn.empty()) {
      btn.style("display", selectedStation ? "block" : "none");
    }
  };

  const updateMapAndList = async () => {
    rawDelayData = await getDelayData();
    const { highlights, colorScale, lowest, highest } =
      getHighlightInfo(rawDelayData);
    map.highlightStations(highlights);
    map.drawLegend(colorScale, lowest, highest);
    updateStationSearchList();
    updateHistograms();
    updateDeselectBtnVisibility();
  };

  map.onStationClick = (stationName, screenX, mapWidth) => {
    selectedStation = selectedStation === stationName ? null : stationName;
    const { highlights } = getHighlightInfo(rawDelayData);
    map.highlightStations(highlights);
    updateStationSearchList();
    updateHistograms();
    updateDeselectBtnVisibility();

    if (selectedStation) {
      const side = screenX > (mapWidth / 2) ? "left" : "right";
      if (!isSidebarLocked) {
        toggleSidebar(true, side);
      } else if (!isSidebarOpen) {
        toggleSidebar(true, side);
      }
    }
  };

  const topRowControls = controlsCol.append("div")
    .style("display", "flex")
    .style("gap", "15px")
    .style("align-items", "center")
    .style("flex-wrap", "wrap")
    .style("width", "100%");

  const yearOptions = Object.keys(validYears).sort((a, b) =>
    a.localeCompare(b),
  );
  let currentYearIndex = yearOptions.indexOf(selectedYear);

  const yearDiv = topRowControls
    .append("div")
    .style("display", "flex")
    .style("align-items", "center")
    .style("gap", "10px");

  const _yearBtnStyle = (btn) => btn
    .style("padding", "0.4rem 0.9rem")
    .style("background", "#f8c300")
    .style("color", "#000")
    .style("border", "1px solid #f8c300")
    .style("border-radius", "16px")
    .style("cursor", "pointer")
    .style("font-weight", "bold")
    .style("font-size", "1rem");

  const _prevYearSVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path fill-rule="evenodd" d="M11.354 1.646a.5.5 0 0 1 0 .708L5.707 8l5.647 5.646a.5.5 0 0 1-.708.708l-6-6a.5.5 0 0 1 0-.708l6-6a.5.5 0 0 1 .708 0z"/></svg>';
  const btnPrevYear = _yearBtnStyle(yearDiv.append("button").html(_prevYearSVG));
  
  const lblYear = yearDiv
    .append("span")
    .text(selectedYear)
    .style("font-weight", "bold")
    .style("color", "#fff")
    .style("width", "40px")
    .style("text-align", "center");

  const _nextYearSVG = '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path fill-rule="evenodd" d="M4.646 1.646a.5.5 0 0 1 .708 0l6 6a.5.5 0 0 1 0 .708l-6 6a.5.5 0 0 1-.708-.708L10.293 8 4.646 2.354a.5.5 0 0 1 0-.708z"/></svg>';
  const btnNextYear = _yearBtnStyle(yearDiv.append("button").html(_nextYearSVG));

  const _setYearBtnDisabled = (btn, disabled) => {
    btn.property("disabled", disabled)
      .style("background", disabled ? "#444" : "#f8c300")
      .style("border-color", disabled ? "#444" : "#f8c300")
      .style("color", disabled ? "#888" : "#000")
      .style("cursor", disabled ? "default" : "pointer");
  };

  const syncYearUI = () => {
    _setYearBtnDisabled(btnPrevYear, currentYearIndex === 0);
    _setYearBtnDisabled(btnNextYear, currentYearIndex === yearOptions.length - 1);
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

  const searchWrapper = topRowControls
    .append("div")
    .attr("id", "vis5-search-wrapper")
    .style("position", "relative")
    .style("z-index", "1001")
    .style("flex", "1");

  const slidersDiv = controlsCol
    .append("div")
    .attr("id", "vis5-sliders-div")
    .style("display", "flex")
    .style("flex-direction", "column")
    .style("gap", "20px");

  const createSlider = (parent, title, min, max, step, initialVal, formatLabel, tickInterval, onChange) => {
    const wrapper = parent.append("div").style("display", "flex").style("align-items", "center").style("gap", "10px");
    wrapper.append("span").text(title).style("width", "50px").style("font-weight", "bold").style("color", "#fff");
    
    const sliderCol = wrapper.append("div").style("flex", "1").style("display", "flex").style("flex-direction", "column");
    const input = sliderCol.append("input")
      .attr("type", "range")
      .attr("min", min).attr("max", max).attr("step", step)
      .property("value", initialVal);

    const updateTrack = (val) => {
      const pct = ((val - min) / (max - min)) * 100;
      input.node().style.setProperty("--pct", pct + "%");
    };
    updateTrack(initialVal);

    const ticks = sliderCol.append("div").style("display", "flex").style("justify-content", "space-between").style("font-size", "10px").style("color", "#999");
    for(let i = min; i <= max; i += tickInterval) {
      ticks.append("span").text(formatLabel(i));
    }

    const stateDisplay = wrapper.append("span").text(formatLabel(initialVal)).style("width", "50px").style("text-align", "right").style("color", "#fff");
    const _playIconSVG = '<img src="https://unpkg.com/bootstrap-icons@1.11.3/icons/play-fill.svg" width="16" height="16" alt="Play" style="vertical-align: middle;" />';
    const _pauseIconSVG = '<img src="https://unpkg.com/bootstrap-icons@1.11.3/icons/pause-fill.svg" width="16" height="16" alt="Pause" style="vertical-align: middle;" />';
    const playBtn = wrapper.append("button")
      .style("display", "flex").style("align-items", "center").style("justify-content", "center")
      .style("padding", "0.4rem 0.7rem").style("background", "#f8c300").style("color", "#000")
      .style("border", "1px solid #f8c300").style("border-radius", "16px").style("cursor", "pointer")
      .html(_playIconSVG);

    input.on("input", function() {
      const val = parseInt(this.value);
      updateTrack(val);
      stateDisplay.text(formatLabel(val));
      onChange(val);
    });

    let timer = null;

    const snapToNext = () => {
      let currentVal = parseInt(input.property("value"));
      let nextVal = currentVal + step;
      if (nextVal > max) nextVal = min;

      input.property("value", nextVal);
      updateTrack(nextVal);
      stateDisplay.text(formatLabel(nextVal));
      onChange(nextVal);
    };

    playBtn.on("click", () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
        playBtn.html(_playIconSVG);
        input.property("disabled", false);
      } else {
        playBtn.html(_pauseIconSVG);
        input.property("disabled", true);
        snapToNext(); 
        timer = setInterval(snapToNext, 1500); 
      }
    });

    return input;
  };

  createSlider(
    slidersDiv,
    "Month",
    0,
    12,
    1,
    selectedMonth,
    (val) => val === 0 ? "All" : d3.timeFormat("%b")(new Date(2000, val - 1, 1)), // 3 letters here
    3,
    (val) => {
      selectedMonth = val;
      updateMapAndList();
    },
  );

  createSlider(
    slidersDiv,
    "Hour",
    -1,
    23,
    1,
    selectedHour,
    (val) => val === -1 ? "All" : val.toString().padStart(2, "0"),
    6,
    (val) => {
      selectedHour = val;
      updateMapAndList();
    },
  );

  const causesCol = controlsCol.append("div")
    .attr("id", "vis5-causes-col")
    .style("margin-top", "5px");

  causesCol.append("strong").text("Filter by Cause:").style("display", "block").style("margin-bottom", "8px").style("color", "#fff");
  const causesDiv = causesCol.append("div")
    .style("display", "flex")
    .style("gap", "15px")
    .style("align-items", "center")
    .style("flex-wrap", "wrap")
    .style("color", "#fff");

  Object.keys(delayCodes).forEach((causeStr) => {
    const label = causesDiv
      .append("label")
      .style("cursor", "pointer")
      .style("display", "flex")
      .style("align-items", "center")
      .style("gap", "6px");

    label
      .append("input")
      .attr("type", "checkbox")
      .attr("class", "checkbox")
      .property("checked", selectedCauses.includes(causeStr))
      .style("width", "20px")
      .style("height", "20px")
      .style("cursor", "pointer")
      .style("margin", "0")
      .on("change", function () {
        if (this.checked) selectedCauses.push(causeStr);
        else selectedCauses = selectedCauses.filter((c) => c !== causeStr);
        updateMapAndList();
      });

    label
      .append("span")
      .text(causeStr.replace(/\b\w/g, (c) => c.toUpperCase()));
  });

  const searchTopRow = searchWrapper
    .append("div")
    .style("display", "flex")
    .style("gap", "10px")
    .style("align-items", "center");

  const searchHeader = searchTopRow
    .append("div")
    .style("flex", "1")
    .style("display", "flex")
    .style("justify-content", "space-between")
    .style("align-items", "center")
    .style("cursor", "pointer")
    .style("background", "#f8c300")
    .style("color", "#000")
    .style("padding", "0.4rem 1rem")
    .style("border", "1px solid #f8c300")
    .style("border-radius", "16px");

  searchHeader
    .append("span")
    .text("Search Station")
    .style("font-weight", "bold");
    
  const _caretDownSVG = '<img src="https://unpkg.com/bootstrap-icons@1.11.3/icons/caret-down-fill.svg" width="16" height="16" alt="Open" style="vertical-align: middle;" />';
  const _caretUpSVG = '<img src="https://unpkg.com/bootstrap-icons@1.11.3/icons/caret-up-fill.svg" width="16" height="16" alt="Close" style="vertical-align: middle;" />';
  const caret = searchHeader.append("span").style("display", "flex").style("align-items", "center").html(_caretDownSVG);

  const dropdownContainer = searchWrapper
    .append("div")
    .style("position", "absolute")
    .style("top", "100%")
    .style("left", "0")
    .style("width", "100%")
    .style("background", "#1a1a1e") 
    .style("border", "1px solid #444")
    .style("border-top", "none")
    .style("border-radius", "0 0 8px 8px")
    .style("z-index", "1000")
    .style("box-shadow", "0 4px 12px rgba(0,0,0,0.5)")
    .style("padding", "10px")
    .style("box-sizing", "border-box")
    .style("display", "none");

  let isDropdownOpen = false;
  const setDropdownToggle = (forceState) => {
    isDropdownOpen = forceState !== undefined ? forceState : !isDropdownOpen;
    dropdownContainer.style("display", isDropdownOpen ? "block" : "none");
    caret.html(isDropdownOpen ? _caretUpSVG : _caretDownSVG);
    searchHeader.style("border-radius", isDropdownOpen ? "16px 16px 0 0" : "16px");
  };

  searchHeader.on("click", () => setDropdownToggle());

  const searchInput = dropdownContainer
    .append("input")
    .attr("type", "text")
    .attr("placeholder", "e.g. bloor-yonge")
    .style("width", "100%")
    .style("box-sizing", "border-box")
    .style("padding", "8px")
    .style("margin-bottom", "10px")
    .style("background", "#111")
    .style("color", "#fff")
    .style("border", "1px solid #333")
    .style("border-radius", "4px");

  const resultsDiv = dropdownContainer
    .append("div")
    .style("max-height", "150px")
    .style("overflow-y", "auto");

  dropdownContainer.on("click", (e) => e.stopPropagation());

  const updateStationSearchList = () => {
    const query = searchInput.property("value").toLowerCase();
    
    const validMapStations = new Set();
    if (map.data && map.data.lines) {
      map.data.lines.forEach(line => line.stations.forEach(s => validMapStations.add(s.station_name)));
    }

    const filtered = rawDelayData
      .filter((d) => validMapStations.has(d.name) && d.name.toLowerCase().includes(query))
      .sort((a, b) => b.minutesLost - a.minutesLost);

    const items = resultsDiv
      .selectAll(".search-item")
      .data(filtered, (d) => d.name);

    items
      .enter()
      .append("div")
      .attr("class", "search-item")
      .style("padding", "8px 5px")
      .style("border-bottom", "1px solid #333")
      .style("cursor", "pointer")
      .style("color", "#fff")
      .on("click", (e, d) => {
        let matchingStation = null;
        if (map.data) {
          for (const line of map.data.lines) {
            const s = line.stations.find((st) => st.station_name === d.name);
            if (s) {
              matchingStation = s;
              break;
            }
          }
        }
        
        selectedStation = selectedStation === d.name ? null : d.name;
        const { highlights } = getHighlightInfo(rawDelayData);
        map.highlightStations(highlights);
        updateStationSearchList();
        setDropdownToggle(false);
        updateHistograms();
        updateDeselectBtnVisibility();

        if (selectedStation && matchingStation) {
            const mapX = map.scales.x(matchingStation.x);
            const side = mapX > (map.width / 2) ? "left" : "right";
            
            if (!isSidebarLocked) {
                toggleSidebar(true, side);
            } else if (!isSidebarOpen) {
                toggleSidebar(true, side);
            } else {
                toggleSidebar(true);
            }
        }
      })
      .merge(items)
      .style("background-color", (d) =>
        d.name === selectedStation ? "rgba(248,195,0,0.15)" : "transparent",
      )
      .html(
        (d) =>
          `<strong>${sentence_case(d.name)}</strong><br/><span style="color: #f8c300;">${d.minutesLost} mins lost</span>`,
      );

    items.exit().remove();
  };

  searchInput.on("input", updateStationSearchList);

  updateMapAndList();
}

async function makeVisualization() {
  const subwayData = await d3.json("assets/vis5/line_export.json");

  // Retain the 800x600 coordinate framework for native D3 components
  const map = new SubwayVisualizer("#vis5", {
    width: 800,
    height: 600,
    padding: 50,
    lineThickness: 8,
    dotRadius: 5,
    fontFamily: "Inter, sans-serif",
    backgroundColor: "transparent",
    textColor: "#fff", 
  });
  window.vis5MapInstance = map;

  const currentSection = document.querySelector("#vis5-section");
  if (currentSection) {
    const isInitiallyVisible =
      currentSection.classList.contains("active") ||
      currentSection.classList.contains("force-show");
    let wasActive = isInitiallyVisible;

    if (isInitiallyVisible) {
      map.render(subwayData);
      buildControls(map);
    }

    const observer = new MutationObserver(() => {
      const isActive =
        currentSection.classList.contains("active") ||
        currentSection.classList.contains("force-show");

      if (isActive && !wasActive) {
        map.layers.lines.selectAll(".subway-line").data([]).exit().remove();
        map.layers.stations.selectAll(".station-dot").data([]).exit().remove();
        map.layers.bubbles
          .selectAll(".highlight-bubble")
          .data([])
          .exit()
          .remove();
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

buildDOM();
await makeVisualization();