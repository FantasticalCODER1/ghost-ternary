# Ghost Ternary

Ghost Ternary is a local-only invisible-text cipher tool. It turns simple text into a framed signal made from ordinary spaces and line breaks, then decodes that signal back into readable text.

The interface is designed like a small alien signal terminal: minimal, dark, fast, and fully client-side.

## Features

- Encode lowercase text and spaces into invisible Ghost Ternary.
- Decode framed ghost signals by themselves, inside normal text, or across multiple blocks.
- Copy framed output using visible start and end markers.
- Optional reveal mode for debugging the hidden ternary signal.
- Optional shift/passphrase distortion for lightweight pattern hiding.
- Runs locally in the browser with no backend, database, analytics, or accounts.

## Tech stack

- Next.js
- TypeScript
- Tailwind CSS
- Vitest

## Run locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Commands

```bash
npm test       # cipher utility tests
npm run lint   # Next.js and React lint checks
npm run typecheck
npm run build  # production build
```

## How the cipher works

Ghost Ternary supports spaces and lowercase `a-z`. During encoding, text is lowercased, repeated whitespace becomes one space, and unsupported punctuation is gently removed.

Each supported character becomes a three-line ternary block:

- `0` is a blank line.
- `1` is one ordinary space.
- `2` is two ordinary spaces.

Character values are converted to three base-3 digits:

- space = `000`
- `a` = `001`
- `b` = `002`
- `c` = `010`
- `z` = `222`

A numeric shift or passphrase-derived shift can optionally scramble letters before encoding. Use the same shift or passphrase to decode.

## Framed ghost messages

Encoded messages use visible framing characters so chat apps can carry the invisible payload:

```text
˛
[ghost whitespace]
¸
```

The decoder also finds one or more framed signals inside ordinary visible text. Raw unframed payloads remain supported internally for backwards compatibility.

Reveal telemetry is only a visual debugger. The single copy action preserves the exact framed signal.

## Security note

This is obfuscation/steganography, not real encryption. Do not use Ghost Ternary to protect sensitive information.
