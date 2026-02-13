/*
    TTC Delay Time-of-Day Visualization
    Shows when delays occur throughout the day using circular clock charts
*/

// Check if D3 is loaded
if (typeof window.d3 === 'undefined') {
  console.error('D3 is not loaded! Make sure d3.v7.min.js is included before this script.');
} else {
  console.log('D3 is loaded:', window.d3.version);
}

const d3_vis4 = window.d3;

// Configuration
const clockConfig = {
  width: 1400,
  height: 700,
  padding: 100,
  clockRadius: 250,
  innerRadius: 60,
  amColor: '#FF6B9D',
  pmColor: '#4ECDC4',
  colors: {
    '800+': '#E63946',
    '400-799': '#F77F00',
    '200-399': '#FCBF49',
    '100-199': '#EAE2B7',
    '50-99': '#90BE6D',
    '0-49': '#577590'
  }
};

class TimeDelayVisualizer {
  constructor(containerId, config) {
    console.log('TimeDelayVisualizer constructor called with:', containerId);
    this.container = d3_vis4.select(containerId);
    console.log('Container selected:', this.container.node());

    if (this.container.empty()) {
      console.error('Container not found!');
      return;
    }

    this.config = config;

    this.svg = this.container
      .append('svg')
      .attr('viewBox', `0 0 ${config.width} ${config.height}`)
      .attr('width', config.width)
      .attr('height', config.height)
      .style('transform', 'scale(0.9)')
      .style('transform-origin', 'top center')
      .style('display', 'block')
      .style('margin', '3rem auto');

    console.log('SVG created:', this.svg.node());

    this.amGroup = this.svg.append('g')
      .attr('class', 'am-clock')
      .attr('transform', `translate(${config.width * 0.3}, ${config.height * 0.5})`);

    this.pmGroup = this.svg.append('g')
      .attr('class', 'pm-clock')
      .attr('transform', `translate(${config.width * 0.7}, ${config.height * 0.5})`);

    this.legendGroup = this.svg.append('g')
      .attr('class', 'legend')
      .attr('transform', `translate(${config.width * 0.5}, ${config.height - 20})`);

    console.log('Groups created - AM:', this.amGroup.node(), 'PM:', this.pmGroup.node(), 'Legend:', this.legendGroup.node());
  }

  processData(rawData) {
    console.log('Processing data, raw data length:', rawData.length);
    console.log('First 3 rows:', rawData.slice(0, 3));

    // Count delays per hour
    const hourCounts = new Array(24).fill(0);

    rawData.forEach((d, index) => {
      if (d && d.Time) {
        const timeParts = d.Time.split(':');
        const hour = parseInt(timeParts[0]);
        if (!isNaN(hour) && hour >= 0 && hour < 24) {
          hourCounts[hour]++;
        }
      } else if (index < 5) {
        console.log('Row', index, 'missing Time field:', d);
      }
    });

    console.log('Processed hour counts:', hourCounts);
    return hourCounts;
  }

  getColorForCount(count) {
    // Use a continuous color scale instead of buckets
    const maxCount = this.maxCount || 1500;

    // Create a smooth gradient from cool to hot colors
    const colorScale = d3_vis4.scaleSequential()
      .domain([0, maxCount])
      .interpolator(d3_vis4.interpolateYlOrRd);

    return colorScale(count);
  }

  drawClock(group, startHour, endHour, hourCounts, label, baseColor) {
    console.log(`Drawing clock: ${label}, startHour: ${startHour}, endHour: ${endHour}`);
    const radius = this.config.clockRadius;
    const innerRadius = this.config.innerRadius;

    // Draw clock circle
    const outerCircle = group.append('circle')
      .attr('cx', 0)
      .attr('cy', 0)
      .attr('r', radius)
      .attr('fill', 'none')
      .attr('stroke', '#ddd')
      .attr('stroke-width', 2);
    console.log('Outer circle created:', outerCircle.node());

    // Draw inner circle
    const innerCircle = group.append('circle')
      .attr('cx', 0)
      .attr('cy', 0)
      .attr('r', innerRadius)
      .attr('fill', 'none')
      .attr('stroke', '#ddd')
      .attr('stroke-width', 2);
    console.log('Inner circle created:', innerCircle.node());

    // Draw hour segments
    const hourSegments = [];
    for (let i = 0; i < 12; i++) {
      const hour = startHour + i;
      const count = hourCounts[hour];

      const startAngle = (i * 30 - 90) * Math.PI / 180;
      const endAngle = ((i + 1) * 30 - 90) * Math.PI / 180;

      hourSegments.push({
        hour: hour,
        displayHour: (hour % 12) || 12,
        count: count,
        startAngle: startAngle,
        endAngle: endAngle,
        color: this.getColorForCount(count)
      });
    }

    console.log(`${label} hour segments:`, hourSegments);

    // Draw arc segments
    const arc = d3_vis4.arc()
      .innerRadius(innerRadius)
      .outerRadius(radius);

    const segments = group.selectAll('.hour-segment')
      .data(hourSegments)
      .join('path')
      .attr('class', 'hour-segment')
      .attr('d', d => {
        const path = arc({
          startAngle: d.startAngle,
          endAngle: d.endAngle
        });
        return path;
      })
      .attr('fill', d => d.color)
      .attr('stroke', '#fff')
      .attr('stroke-width', 2)
      .style('opacity', 0.8)
      .style('cursor', 'pointer');

    console.log(`${label} segments created:`, segments.size(), 'elements');
    segments.each(function (d, i) {
      if (i < 3) {
        console.log(`Segment ${i}:`, this, 'd attribute:', d3_vis4.select(this).attr('d'));
      }
    });

    // Add hover effects
    segments
      .on('mouseover', function (event, d) {
        d3_vis4.select(this)
          .transition()
          .duration(200)
          .style('opacity', 1)
          .attr('transform', 'scale(1.05)');

        // Show tooltip
        const tooltip = group.append('text')
          .attr('class', 'tooltip-text')
          .attr('x', 0)
          .attr('y', 0)
          .attr('text-anchor', 'middle')
          .attr('font-size', '14px')
          .attr('font-weight', 'bold')
          .attr('fill', '#333');

        tooltip.append('tspan')
          .attr('x', 0)
          .attr('dy', 0)
          .text(`${d.hour}:00`);

        tooltip.append('tspan')
          .attr('x', 0)
          .attr('dy', '1.2em')
          .text(`${d.count} delays`);
      })
      .on('mouseout', function (event, d) {
        d3_vis4.select(this)
          .transition()
          .duration(200)
          .style('opacity', 0.8)
          .attr('transform', 'scale(1)');

        group.selectAll('.tooltip-text').remove();
      });

    // Draw hour labels
    const labelRadius = radius + 35;
    hourSegments.forEach(d => {
      const angle = (d.startAngle + d.endAngle) / 2;
      const x = Math.cos(angle) * labelRadius;
      const y = Math.sin(angle) * labelRadius;

      group.append('text')
        .attr('x', x)
        .attr('y', y)
        .attr('text-anchor', 'middle')
        .attr('dominant-baseline', 'middle')
        .attr('font-size', '16px')
        .attr('font-weight', 'bold')
        .attr('fill', '#f9f9f9')
        .text(d.displayHour);
    });

    console.log(`${label} hour labels added`);

    // Add center label
    group.append('text')
      .attr('x', 0)
      .attr('y', -15)
      .attr('text-anchor', 'middle')
      .attr('font-size', '32px')
      .attr('font-weight', 'bold')
      .attr('fill', baseColor)
      .text(label);

    // Add total count
    const totalCount = hourSegments.reduce((sum, d) => sum + d.count, 0);
    group.append('text')
      .attr('x', 0)
      .attr('y', 20)
      .attr('text-anchor', 'middle')
      .attr('font-size', '18px')
      .attr('fill', '#ccc')
      .text(`${totalCount} delays`);

    console.log(`${label} clock complete, total count: ${totalCount}`);
  }

  drawLegend() {
    // Create a continuous gradient legend
    const gradientId = 'delay-gradient';
    const maxCount = this.maxCount || 1500;

    // Define gradient
    const defs = this.svg.append('defs');
    const gradient = defs.append('linearGradient')
      .attr('id', gradientId)
      .attr('x1', '0%')
      .attr('x2', '100%')
      .attr('y1', '0%')
      .attr('y2', '0%');

    // Add color stops for the gradient
    const stops = [
      { offset: '0%', color: d3_vis4.interpolateYlOrRd(0) },
      { offset: '25%', color: d3_vis4.interpolateYlOrRd(0.25) },
      { offset: '50%', color: d3_vis4.interpolateYlOrRd(0.5) },
      { offset: '75%', color: d3_vis4.interpolateYlOrRd(0.75) },
      { offset: '100%', color: d3_vis4.interpolateYlOrRd(1) }
    ];

    stops.forEach(stop => {
      gradient.append('stop')
        .attr('offset', stop.offset)
        .attr('stop-color', stop.color);
    });

    // Draw gradient rectangle
    const gradientWidth = 400;
    const gradientHeight = 30;

    this.legendGroup.append('rect')
      .attr('x', -gradientWidth / 2)
      .attr('y', -15)
      .attr('width', gradientWidth)
      .attr('height', gradientHeight)
      .attr('fill', `url(#${gradientId})`)
      .attr('stroke', '#fff')
      .attr('stroke-width', 2);

    // Add labels with dynamic values
    const labels = [
      { text: '0', x: -gradientWidth / 2 },
      { text: Math.round(maxCount * 0.25).toString(), x: -gradientWidth / 4 },
      { text: Math.round(maxCount * 0.5).toString(), x: 0 },
      { text: Math.round(maxCount * 0.75).toString(), x: gradientWidth / 4 },
      { text: Math.round(maxCount) + '+', x: gradientWidth / 2 }
    ];

    labels.forEach(label => {
      this.legendGroup.append('text')
        .attr('x', label.x)
        .attr('y', gradientHeight + 5)
        .attr('text-anchor', 'middle')
        .attr('font-size', '12px')
        .attr('fill', '#ccc')
        .text(label.text);
    });

    // Add title
    this.legendGroup.append('text')
      .attr('x', 0)
      .attr('y', -25)
      .attr('text-anchor', 'middle')
      .attr('font-size', '14px')
      .attr('font-weight', 'bold')
      .attr('fill', '#f9f9f9')
      .text('Number of Delays per Hour');
  }

  render(data) {
    console.log('Render called with data:', data);
    console.log('Container element:', this.container.node());
    console.log('SVG element:', this.svg.node());

    const hourCounts = this.processData(data);
    console.log('Hour counts:', hourCounts);

    // Calculate max for color scaling
    this.maxCount = Math.max(...hourCounts);
    console.log('Max count:', this.maxCount);

    // Draw AM clock (12am - 11am, which is hours 0-11)
    console.log('Drawing AM clock...');
    this.drawClock(this.amGroup, 0, 12, hourCounts, 'AM', this.config.amColor);

    // Draw PM clock (12pm - 11pm, which is hours 12-23)
    console.log('Drawing PM clock...');
    this.drawClock(this.pmGroup, 12, 24, hourCounts, 'PM', this.config.pmColor);

    // Draw legend
    console.log('Drawing legend...');
    this.drawLegend();

    console.log('Render complete');
  }
}

// Initialize and load data
async function initTimeDelayVis() {
  console.log('Initializing TimeDelayVis...');
  try {
    console.log('Loading CSV data...');
    const data = await d3_vis4.csv('data/ttc-subway-delay-2025.csv');
    console.log('Data loaded:', data.length, 'records');

    const visualizer = new TimeDelayVisualizer('#vis4', clockConfig);

    // Watch for when vis4 section becomes active
    const vis4Section = document.querySelector('#vis4-section');

    if (vis4Section) {
      let wasActive = false;

      const observer = new MutationObserver(() => {
        const isActive = vis4Section.classList.contains('active');

        if (isActive && !wasActive) {
          console.log('vis4-section is now active, rendering...');
          // Clear previous visualization content, not the entire container
          visualizer.amGroup.selectAll('*').remove();
          visualizer.pmGroup.selectAll('*').remove();
          visualizer.legendGroup.selectAll('*').remove();

          // Small delay for smooth transition
          setTimeout(() => {
            visualizer.render(data);
          }, 100);
        }

        wasActive = isActive;
      });

      observer.observe(vis4Section, {
        attributes: true,
        attributeFilter: ['class']
      });

      // Also render immediately if already active
      if (vis4Section.classList.contains('active')) {
        console.log('Section already active, rendering immediately');
        setTimeout(() => {
          visualizer.render(data);
        }, 100);
      }
    } else {
      console.error('vis4-section not found');
    }

  } catch (error) {
    console.error('Error loading delay data:', error);
  }
}

// Run when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initTimeDelayVis);
} else {
  initTimeDelayVis();
}