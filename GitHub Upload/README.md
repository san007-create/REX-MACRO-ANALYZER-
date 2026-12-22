# Session Desk

## Mobile and online hosting

Session Desk includes a gold app icon, web app manifest and an offline copy of the page layout. Market data still requires an internet connection.

For access from anywhere, deploy the project to a Node web service. A `render.yaml` Blueprint is included for Render.

1. Put the project files in your own Git repository. Keep `.env` and `.sessiondesk` out of the repository.
2. In Render, create a Blueprint from that repository, or create a Node Web Service with build command `npm install` and start command `npm start`.
3. Enter your optional `FRED_API_KEY` and `TWELVE_DATA_API_KEY` in Render's environment settings.
4. Deploy and open the HTTPS address Render provides on your phone.
5. In Chrome on Android, open the menu, choose **Install and create shortcut**, then **Create shortcut** and **Add**.

The hosted page is publicly reachable. Journal entries and preferences remain in the browser where you entered them. Cross-device journal sync and a personal login are not included.

On iPhone, open the hosted address in Safari and use **Share → Add to Home Screen**.

Session Desk runs locally at http://127.0.0.1:28765. The Node server uses built-in modules and requires Node.js 18 or newer.

## Start and stop

1. Close the old PowerShell dashboard window with Ctrl+C if it is still running.
2. Double-click **Start Dashboard.cmd**. The browser opens the dashboard.
3. Use Ctrl+C in the server window, or **Stop Dashboard.cmd** to stop the new server.

The launcher uses Node from PATH or the local runtime path in `.sessiondesk/node-path.txt`. If neither is available, install Node.js 18 or newer and start again.

## Market data

Copy `.env.example` to `.env` in this folder and enter your own keys if you have them. Restart the server after changing the file.

- `FRED_API_KEY` enables the official FRED observations API. Without a key, the server uses FRED's public CSV endpoint.
- `TWELVE_DATA_API_KEY` enables Twelve Data quotes and candles where your plan covers the instrument. Without a key, the server tries Yahoo Finance chart data.
- Yahoo and other providers may delay, limit or deny requests. Gold may fall back to the explicitly labelled GC futures contract. The broad dollar index is different from DXY.
- The weekly calendar comes from the Forex Factory weekly export. Forecasts and actuals appear when provided by the feed.
- Lightweight Charts is loaded from its public CDN. If it cannot load, the dashboard draws a basic local candlestick chart.

The **Refresh** button requests new data. Cached values retain their source timestamps. Daily FRED changes compare the latest two published observations, which may span weekends or holidays. The macro score is a simple heuristic and is not a forecast.

## CSV and saved data

Import candles with columns `timestamp,open,high,low,close`. Timestamps must include `Z` or a UTC offset. Use 15-minute or finer candles for session levels. **Use live feed** switches back to the provider.

Scenarios, checklists, theme preferences and risk settings are saved in the browser. Journal trades, screenshots, plans and imported candles are saved in IndexedDB. Keep using the same address and port to retain access to that browser's saved data. Journal CSV export is available in the Journal tab.

Server response cache and optional runtime path live in `.sessiondesk`. Keep `.env` private. Neither is committed by the supplied ignore rules.

Session levels use Tokyo 09:00–15:00 and London 08:00–16:30 local time. Trading dates roll at 17:00 New York time. Weekly open is shown only when the first Sunday 17:00 New York candle is present. Broker session conventions can differ.

Risk presets are examples. Confirm your broker's contract value, price increment and lot step before relying on the calculator.
