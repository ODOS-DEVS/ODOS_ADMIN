# Figma reference — ODOS Admin redesign

Source: Figma file `219Xrdm4CqdLuYNqle6646`, page **"ODOS Admin · Redesign"**
(`124:2677`), 26 screens, Dec 2026.

## Why these files exist

The Figma MCP server is rate-limited on this workspace's Starter plan, so
`get_design_context` / `get_screenshot` are not available per-frame. The whole
page's node metadata was captured in one call before the cap, and these files
are extracted from it.

Figma text layers are named with their own content, and every node carries
`x/y/width/height`, so each file is a faithful reconstruction of its frame:
nesting, label text, and measured geometry. What the dump does **not** carry is
colour, font and radius — those were sampled from a rendered PNG of the
Dashboard frame and are recorded in `tailwind.config.js`.

Regenerate with `scripts/extract-figma-reference.py` if a fresh dump is taken.

## Reading a line

    [frame: Waiting on you]  ·712x344 @0,0
    "Products to review"     ·112x17 @0,0

`·WxH` is the node's size, `@x,y` its offset inside its parent. Quoted lines are
text nodes; square brackets are frames, instances or components.

## Measured constants

| | |
|---|---|
| Sidebar | 232px, dark `#141414` |
| Main column | 1208px at a 1440px frame |
| Content inset | 28px |
| Top bar | 55px |
| Card header | 42px |
| Queue row | 60px |
| Table header row | 35px |

## Start here

`00-read-me-first.txt` carries the designer's intent, the four principles, the
list of live-data problems, and — importantly — **which numbers in the frames
are real and which are illustrative**. Read it before building any screen.

`_shell.txt` is the nav component set: 22 destinations in 7 groups.
