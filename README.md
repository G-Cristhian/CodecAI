# CodecAI

Codec's sibling app; details to come.

An agent factory for developers and students.
New Agent opens the Agent Builder, where you can configure and save an agent.
The New Project button is a placeholder.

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

Electron's entry and desktop lifecycle live in `src/`. The React renderer
lives in `ui/`, and all UI wording lives in `src/strings.ts`. Builds go to `dist/`.
