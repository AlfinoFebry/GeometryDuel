---
name: "Ink Duel"
description: "A two-player fighting game drawn in black and vermilion on squared paper."
colors:
  ink: "#151517"
  red: "#df2019"
  sheet: "#fbfaf6"
  grid: "rgba(86,113,135,.145)"
  pad: "#fffefb"
  white: "white"
  fighter-ink: "#131318"
  fighter-red: "#e0241c"
  guide: "#a1a6acaa"
  selected-stroke: "#1d7d9b"
  used: "#b9b6b2"
  health-track: "#b8b5b0"
  guard-track: "#c4c1bc"
typography:
  display:
    fontFamily: "Barlow, Impact, sans-serif"
    fontSize: "clamp(40px,min(4.8vw,8vh),95px)"
    fontWeight: 800
    lineHeight: 1
  headline:
    fontFamily: "Barlow, Impact, sans-serif"
    fontSize: "clamp(36px,6.4vh,72px)"
    fontWeight: 800
    lineHeight: 1
  title:
    fontFamily: "Barlow, Impact, sans-serif"
    fontSize: "29px"
    fontWeight: 800
    lineHeight: 1
  action:
    fontFamily: "Barlow, Impact, sans-serif"
    fontSize: "32px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: ".02em"
  stat:
    fontFamily: "Barlow, Impact, sans-serif"
    fontSize: "23px"
    fontWeight: 800
    lineHeight: 1
  body:
    fontFamily: "Nunito, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.45
  label:
    fontFamily: "Nunito, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 700
  note:
    fontFamily: "Caveat, cursive"
    fontSize: "24px"
    fontWeight: 700
    lineHeight: 1.2
  clock:
    fontFamily: "Anton, sans-serif"
    fontSize: "clamp(38px,4.3vw,69px)"
    fontWeight: 400
    lineHeight: 1
  key:
    fontFamily: "Nunito, sans-serif"
    fontSize: "14px"
    fontWeight: 800
rounded:
  field: "3px"
  key: "4px"
  touch: "50%"
spacing:
  tally-gap: "5px"
  field-gap: "7px"
  tool-gap: "10px"
  row-inset: "12px"
  utility-gap: "14px"
  dialog-inset: "36px"
  page-gutter: "clamp(18px,3.25vw,64px)"
components:
  button-match:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    width: "110%"
    height: "min(6.3vw,10.8vh)"
  button-match-hover:
    backgroundColor: "{colors.red}"
  button-brush:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    typography: "{typography.action}"
    width: "100%"
  button-brush-hover:
    backgroundColor: "{colors.red}"
  button-outline:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    width: "100%"
  button-outline-hover:
    textColor: "{colors.red}"
  button-plain:
    textColor: "{colors.ink}"
  button-plain-hover:
    textColor: "{colors.red}"
  button-tool:
    textColor: "{colors.ink}"
    size: "44px"
  button-touch:
    textColor: "{colors.ink}"
    rounded: "{rounded.touch}"
    size: "clamp(50px,8vw,72px)"
  button-touch-held:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
  input-name:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    width: "100%"
    height: "46px"
    padding: "10px"
  select-stroke:
    backgroundColor: "{colors.pad}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    height: "40px"
    padding: "0 6px"
  stroke-tally:
    backgroundColor: "{colors.red}"
    height: "19px"
  stroke-tally-used:
    backgroundColor: "{colors.used}"
  health-bar:
    backgroundColor: "{colors.health-track}"
    height: "clamp(19px,2.7vw,40px)"
  keycap:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    typography: "{typography.key}"
    padding: "4px 7px"
    rounded: "{rounded.key}"
  dialog:
    backgroundColor: "{colors.sheet}"
    textColor: "{colors.ink}"
    width: "min(485px,91vw)"
    padding: "{spacing.dialog-inset}"
---

# Ink Duel design system

## Overview

**The sketchbook duel**

The same piece of graph paper takes a pencil line, a handwritten tip and a knockout. The grid stays light enough to draw over. The roughest marks belong to the painted title, moving fighters and edges of the controls.

A player should recognize their own lines when the fight starts. Preserve the bends in each stroke as the figure moves. A trailing headband shows which way it faces, and two small pools of ink underfoot show how high it jumps.

**Key characteristics**

- Black and vermilion fighters wear each other’s color as a headband.
- A single dry brush mark shapes buttons, underlines, stroke counts and health bars.
- Italic capitals call for action. Handwriting gives a short tip. Upright text explains the rules.

## Colors

Two dark, saturated inks stand out against warm paper and cool, faint ruling.

### Primary

- **Black ink** carries type, outlines, filled actions and the left health bar. The drawing canvas uses its own near-black for the same fighter.
- **Vermilion** marks the second team, available strokes, drawing countdown, focus and hover. The red fighter has a slightly brighter canvas ink.

Keep the fighter’s ink, health bar and round wins in the same color family when the fighters change sides.

### Secondary

- **Blue teal** picks out the selected stroke for a moment after an edit (900 ms). It then returns to the player’s ink.
- **Amber** flashes along a successful guard and in the resulting spray.

### Neutral

- **Warm paper** fills the page and dialogs. **Drawing paper** is a little lighter. White lettering reverses out of filled actions.
- **Blue-gray ruling** separates squares. A heavier dashed gray figure gives players a tracing guide.
- **Warm gray** marks spent strokes and the empty portions of the health and guard bars.

## Typography

The game title is painted artwork. For live type, the local font names Barlow and Nunito load Barlow Condensed and Nunito Sans respectively.

- **Display and headings** use uppercase italic Barlow Condensed (800, line height 1). Search and result headings tilt up slightly. The studio title has a red painted underline.
- **Controls and stats** share the same italic capitals. The filled action has a little extra tracking. Utility icons follow the surrounding text color.
- **Body and labels** use upright Nunito Sans (700). Studio tips have a compact line height (1.45). Dialog paragraphs have a little more room (1.5).
- **Notes** use Caveat (700) for the tagline, opponent status and tracing prompt.
- **Timers** use Anton (400) for the match search and round clock. The drawing countdown stays in the handwritten status line with tabular digits.

Use Caveat for short notes that could fit in the margin. Set instructions that span several lines in Nunito Sans.

## Layout

The sheet covers the dynamic viewport. Center its two sets of fine rules (1 px) over repeating grain. The squares shrink from desktop (24 px) to narrow portrait screens (18 px). Let decorative illustrations run past the edges while keeping controls inside the page gutters.

The studio pairs a four-to-three drawing pad with a control column (269–311 px). The desk fits the available width and height, up to a desktop width of 1050 px. Keep editing tools directly beneath the drawing. The studio scrolls when space runs short.

- **Narrow portrait** (up to 700 px) places the title, fighters and menu in separate vertical bands. The pad sits above the stroke count and controls. Preview and Ready share the bottom row.
- **Short landscape** (up to 570 px high) keeps both studio columns and tightens their gaps.
- **Combat** mirrors fighter information around the clock. The camera measures the scoreboard and reserves space for airborne fighters. Coarse pointers or widths up to 860 px bring up two groups of touch controls along the bottom.

## Elevation & Depth

Let most controls sit directly on the grid. Give the drawing pad and open dialog their own paper edges and soft shadows.

The pad casts a faint shadow (`0 9px 29px #22180910`). A dialog has a deeper shadow (`0 12px 54px #23160634`) and dims the sheet behind it. In combat, the grid recedes into a pale mountain wash. The ink ovals beneath each fighter narrow as the figure rises.

## Shapes

Keep the pad and dialogs square, with a dark outline (2 px). A second fine line sits slightly askew around the pad. Fields and keycaps have just enough rounding to soften their corners. Utility icons sit in irregular circles, while touch controls use regular circles. Use round caps and joins for icons and the player’s drawn lines.

## Components

### Play menu and actions

Stack three levels of emphasis. Find match has white lettering on a black brushstroke with red ink showing beneath. Practice vs CPU has a paper center cut into a dark brushstroke. How to play uses a thin brushed underline. Elsewhere, Ready and Play again use the filled brush without the extra red layer.

On hover, the filled brush tilts and turns red. Outlined and plain options turn their lettering and marks red. Keyboard focus uses a red outline (3 px) separated from the control (5 px). Disabled buttons and selectors fade to 38% opacity. The system preference for reduced motion removes CSS transitions and animations.

### Drawing and preview

Draw on a grid of 30 by 22½ squares in the pad’s own coordinate system. The dashed guide can be hidden. Each lift spends a stroke. Turn one slanted red mark gray and update the number alongside it. The opening drawing has six marks. When the score is tied at one win each, keep the original drawing and show three new marks.

Choosing **Preview moves** animates the drawing inside the same frame and pauses editing. The outlined action becomes **Back to drawing**. Keep the solid **Ready** button in place.

### Fields and dialogs

The player name field fills its row. Pair the compact stroke number selector with a wider selector for its meaning. Use dark outlines on the lighter drawing paper. Dialogs keep the close icon at the upper right and scroll within the available height (90 dvh).

### Combat indicators

Show two slanted squares per player and fill one in team color for each win. Give health the broad brushstroke, then put the numeric value, equipment name and thin guard line underneath. Pressed touch controls reverse to white on black.

The paper tips into perspective as the sketch stands up. Short trails follow quick attacks and ink splashes mark contact. Reduce camera motion skips the fold, camera sway, impact shake, impact zoom and flash. Fighter movement and contact marks remain visible.

## Do's and Don'ts

- Do pair the remaining stroke count with a mark for every available or spent stroke.
- Do leave enough clear paper above both fighters for a jump beneath the scoreboard.
- Do keep the player’s outline and equipment recognizable in the preview and the arena.
- Don’t replace the painted title with typeset capitals.
- Don’t put ink spray across a control label or a fighter’s face.
- Don’t use the faint tracing guide as the finished line weight.
