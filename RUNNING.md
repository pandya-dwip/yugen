# Running Yūgen

Run everything in a terminal from `e:\yugen`. Both servers open at http://localhost:4003.

| I want to… | Run |
|---|---|
| Change the code | `npm run dev` |
| Play it or show it to someone | `npm run build`, then `npm run preview` |

Press `Ctrl + C` in the terminal to stop a server.

## Dev server

```
npm run dev
```

Code changes show up right away.

## Production server

```
npm run build
npm run preview
```

This serves the last build, not the live code. After any code change, run both commands again.

## If port 4003 is already in use

Only one server can use the port at a time. If it is taken, `npm run dev` moves to the next free port (it prints the
address) and `npm run preview` refuses to start. To stop whatever is using the port, run this in PowerShell:

```powershell
Stop-Process -Id (Get-NetTCPConnection -LocalPort 4003 -State Listen).OwningProcess
```

## Why production loads faster

Measured on this PC in December 2026: about 26 s, against 32 s for dev.

| | Dev | Production |
|---|---|---|
| Files | About 250 requests, converted as the browser asks for them | 6 requests, already bundled and compressed |
| React | Development version, with extra checks and warnings | Slim version without them |
| Made for | Editing code | Playing and sharing |

The gap is small because most of the loading time isn't downloading. The browser builds the islands, houses and graphics
from code each time, and that work is the same in both.
