---
name: Couple Task Manager
description: A warm, focused shared workspace for two people.
colors:
  canvas: "#f5f0e8"
  surface: "#fffdfa"
  ink: "#302c29"
  primary: "#315b47"
  primary-hover: "#234535"
  filter-surface: "#f1e8db"
  chip-border: "#968578"
  chip-hover: "#d9e6da"
  chip-hover-ink: "#203b2d"
  summary: "#f5d9bd"
  initials-ink: "#40312a"
  muted: "#62554c"
  border: "#9e8a7b"
  focus: "#985b28"
  status-default: "#f2e9de"
  status-progress: "#e5ede5"
  status-blocked: "#f7e5d9"
  status-completed: "#e8e8df"
  white: "#fff"
  accent: "#735044"
  active: "#39241e"
  secondary-ink: "#593b30"
  secondary-hover: "#eee2d6"
  selection: "#e5cbb5"
  divider-strong: "#d7c8ba"
  divider: "#e0d5ca"
  row-divider: "#e8ded5"
  sync-text: "#554b43"
  filter-text: "#4f4139"
  metadata: "#65574d"
  status-text: "#49392f"
  status-border: "#c9b8a9"
  backdrop: "#30251fc0"
typography:
  heading:
    fontFamily: "Georgia, serif"
    fontSize: "1.65rem"
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  page-title:
    fontFamily: "Georgia, serif"
    fontSize: "clamp(2rem, 5vw, 3.25rem)"
  metadata:
    fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif'
    fontSize: "0.9rem"
  label:
    fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif'
    fontSize: "0.875rem"
  body:
    fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif'
    fontSize: "1rem"
    lineHeight: 1.5
rounded:
  control: ".5rem"
  button: ".65rem"
  list: ".85rem"
  dialog: "1rem"
  chip: "2rem"
  kanban-card: ".75rem"
spacing:
  small: ".5rem"
  medium: "1rem"
  large: "1.5rem"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
    padding: ".55rem 1rem"
    height: "44px"
  field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: ".5rem"
    height: "44px"
  task-list:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.list}"
  filter-chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.chip}"
    padding: ".55rem 1rem"
    height: "44px"
  filter-chip-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.white}"
    rounded: "{rounded.chip}"
---

# Design System: Couple Task Manager

<!-- impeccable:design-map -->
Name: Couple Task Manager
Colors: primary: primary #315b47; neutral: canvas #f5f0e8; primary: primary-hover #234535; neutral: surface #fffdfa; neutral: ink #302c29; neutral: filter-surface #f1e8db; neutral: chip-border #968578 (+26 more in the sidecar)
Fonts: Georgia (heading, page-title); Trebuchet MS (metadata, label, body)
Spacing: small .5rem, medium 1rem, large 1.5rem
Radius: control .5rem, button .65rem, list .85rem, dialog 1rem, chip 2rem, kanban-card .75rem
North Star: "Warm Daily Journal"
Don't:
- Don't rely on color alone to convey status or errors.
- Don't introduce decorative paper textures that compete with the task list.
Do:
- Do keep actions familiar, labeled, and usable with keyboard and touch.
- Do show authoritative save and synchronization feedback in Spanish.
- Do allow long task titles and deadlines to wrap.
Full: .impeccable/design-full.md (read a section when you need its detail)
