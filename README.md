# The Toronto Transit Reliability Project

An interactive data visualization project that explores the TTC subway delay patterns from a commuter's perspective.

**Live site:** https://madelahn.github.io/csc316-project/


## Screencast

https://youtu.be/QL5wGRziu1k

---

## Code Overview

```
csc316-project/
├── index.html                        # Main page
├── css/
│   └── style.css                     # Styling and CSS variables
├── js/
│   ├── main.js                       # Shared constants
│   ├── nav.js                        # Section navigation and slide transitions
│   ├── vis1.js                       #
│   ├── vis2.js                       # 
│   ├── vis4.js                       # 
│   └── vis5.js                       # Station map
├── data/
│   ├── ttc-subway-delay-2022.csv
│   ├── ttc-subway-delay-2023.csv
│   ├── ttc-subway-delay-2024.csv
│   ├── ttc-subway-delay-2025.csv
│   └── vis5_delays/                  # Extended historical data (2018–2024) for vis5
└── assets/
    ├── img/
    └── vis5/
```

### Data Sources

- **TTC Subway Delay Data (2022–2025):** Open data published by the City of Toronto
  - `data/ttc-subway-delay-2022.csv`
  - `data/ttc-subway-delay-2023.csv`
  - `data/ttc-subway-delay-2024.csv`
  - `data/ttc-subway-delay-2025.csv`

### Libraries

- D3.js - Data visualiizations and animations
- Google Fonts - Typography

---

## Running Locally

```bash
# Python
python3 -m http.server

# Node (if you have http-server installed)
npx http-server .
```

Then open `http://localhost:8000` in your browser.
