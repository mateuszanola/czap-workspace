# DESIGN.md: Frente de Relé

The CZAP Workspace looks like the front panel of a protection relay. It has a light grey faceplate (RAL 7035, the colour of switchgear cabinets) with legends engraved on it. In the middle sits a recessed dark display that runs the real Claude Code terminal. The user is an electrical engineer, so the panel borrows from equipment she already reads every day.

## Rules

- **Amber means one thing: "Claude needs you".** It is used for the LED, the answer band and the taskbar flash. Never use amber for decoration, buttons or brand flourishes.
- **LEDs show state.** Green pulsing means working, green steady means ready, amber means needs you, and grey means stopped. Every LED has a word next to it, so colour is never the only signal.
- **Legends are engraved, not printed on cards.** Section labels use Barlow Semi Condensed 600, uppercase, with 0.1em tracking, in `--tinta-2`. Grooves are made from an inset `--sulco`/`--brilho` shadow pair, not from borders.
- **The display is the only dark surface.** Dialogs open as right-side drawers on the faceplate, never as dark modals.
- **Keys are physical.** Shortcuts appear as F1 to F12 keys (min-height 60px). Keys are dimmed until a work folder is chosen.
- **Paths read from the right.** `.caminho` uses `direction: rtl` with an ellipsis, so the folder name stays visible.

## Tokens (renderer/style.css `:root`)

| Token | Value | Use |
|---|---|---|
| `--chapa` | #d5d8d3 | faceplate |
| `--chapa-clara` / `--chapa-alta` | #e6e8e3 / #f4f5f1 | raised controls, inputs |
| `--chapa-funda` | #c4c8c2 | recessed wells |
| `--tinta` / `--tinta-2` / `--tinta-3` | #1d2125 / #474e54 / #4f565c | ink, secondary ink, tertiary ink |
| `--moldura` / `--display` | #2a2f34 / #111417 | former bezel / the screen |
| `--ambar` | #ffb400 | needs-you only (CZAP brand orange) |
| `--verde` / `--vermelho` | #2f9e57 / #b83a2b | working or ready / stop |
| `--raio` | 8px | corner radius |
| `--saida` | cubic-bezier(.16,1,.3,1) | all transitions |

## Type

- Barlow 400/500/600 for the UI.
- Barlow Semi Condensed 500/600 for engraved legends.
- Cascadia Mono or Consolas for the terminal.

The fonts are bundled locally under `renderer/fonts/` (OFL licence). The window itself makes no network calls; the optional phone site listens on 127.0.0.1 only, and the WhatsApp and e-mail connections are opt-in.

## Entry animation

On launch the panel "powers up" over the faceplate: an engraved line draws, the vector logo is revealed piece by piece (C and slash wipe left to right, the two orange Z bars slide in from opposite sides, the A rises, the P wipes in), a soft light glint sweeps across the letters, the WORKSPACE legend fades in and its LED goes amber, then green. Then the logo flies to its slot in the header (FLIP with the Web Animations API) while the faceplate fades. Click or any key skips it. With `prefers-reduced-motion` it shows a static frame and fades. Easing is exponential (`--saida`); nothing bounces.

## Terminal

The display has no heavy bezel. It is one rounded (14px) dark surface with a hairline edge and a thin readout strip on top (work folder on the left, model on the right, in engraved legend type). When Claude needs you, the edge glows amber, very softly, as an overlay above the terminal. The terminal text uses a muted palette (sage green, soft red, steel blue), a 2px bar cursor and 1.28 line height. A round "?" key in the bottom-right corner opens the searchable guide (`Ctrl+/`).

## Layout

The body grid is 220px for conversations, 1fr for the display, and 208px for shortcuts. The header row is 58px. Below 1240px wide, the model selector shrinks instead of hiding its labels. The minimum window size is 960×560.

## Motion

Only the working LED pulse and the drawer slide move. Both stop under `prefers-reduced-motion`.
