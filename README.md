# CodecAI

Codec's sibling app; details to come.

An agent factory for developers and students. This first scaffold contains only
the desktop shell, with Agent Library and Projects empty states. The New Agent
and New Project buttons do nothing yet.

## Requirements

- Node.js `^20.19.0 || >=22.12.0` and npm.
- A desktop session to open the Electron window.

## Run

```sh
npm install
npm run app
```

The app builds before opening. Use the sidebar's Auto, Light, and Dark controls
to choose a theme. Light is the default, and the choice is saved locally.

## Check

```sh
npm run typecheck
npm test
npm run build
```

Electron's main and sandboxed preload entries live in `src/`. The React renderer
lives in `ui/`, and all UI wording lives in `src/strings.ts`. Builds go to `dist/`.
