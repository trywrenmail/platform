---
name: Wren
description: Self-hosted team webmail with a Pixel-inspired Material 3 look, tinted from the logo green.
colors:
  primary: "#326941"
  on-primary: "#ffffff"
  primary-container: "#BDEFC9"
  on-primary-container: "#0B5127"
  secondary-container: "#d3e8d2"
  on-secondary-container: "#394b3b"
  surface: "#f6fbf2"
  surface-container-lowest: "#ffffff"
  surface-container-low: "#f1f5ed"
  surface-container: "#ebefe7"
  surface-container-high: "#e5eae1"
  surface-container-highest: "#dfe4dc"
  on-surface: "#181d18"
  on-surface-variant: "#414941"
  outline: "#717970"
  outline-variant: "#c1c9be"
  inverse-surface: "#2d322c"
  inverse-on-surface: "#eef2ea"
  error: "#ba1a1a"
  on-error: "#ffffff"
  error-container: "#ffdad6"
  on-error-container: "#93000a"
  warning: "#825500"
  warning-container: "#ffddb2"
  on-warning-container: "#291800"
  star: "#bd7f00"
  avatar-pink: "#ffd1e0"
  on-avatar-pink: "#561938"
  avatar-butter: "#ffd976"
  on-avatar-butter: "#3e2e00"
  avatar-lavender: "#ded8ff"
  on-avatar-lavender: "#2d2767"
  avatar-peach: "#ffd3c4"
  on-avatar-peach: "#581e03"
  avatar-orchid: "#f5d1ff"
  on-avatar-orchid: "#471f58"
  avatar-periwinkle: "#cfddff"
  on-avatar-periwinkle: "#012f67"
  banner-pink: "#ffd8e4"
  banner-butter: "#ffe08a"
  banner-lavender: "#dde1ff"
  primary-dark: "#99d4a2"
  on-primary-dark: "#003918"
  primary-container-dark: "#1F6A3B"
  on-primary-container-dark: "#BDEFC9"
  secondary-container-dark: "#394b3b"
  on-secondary-container-dark: "#d3e8d2"
  surface-dark: "#101510"
  surface-container-dark: "#1c211c"
  surface-container-high-dark: "#262b26"
  on-surface-dark: "#dfe4dc"
  on-surface-variant-dark: "#c1c9be"
  outline-dark: "#8b938a"
  outline-variant-dark: "#414941"
  star-dark: "#ffb94e"
typography:
  headline-sm:
    fontFamily: "Google Sans Flex Variable, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 400
    lineHeight: "2rem"
  title-lg:
    fontFamily: "Google Sans Flex Variable, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 400
    lineHeight: "1.75rem"
  title:
    fontFamily: "Google Sans Flex Variable, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: "1.5rem"
  title-sm:
    fontFamily: "Google Sans Flex Variable, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: "1.25rem"
  body-lg:
    fontFamily: "Google Sans Flex Variable, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: "1.5rem"
  body:
    fontFamily: "Google Sans Flex Variable, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  body-sm:
    fontFamily: "Google Sans Flex Variable, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: "1.25rem"
  label:
    fontFamily: "Google Sans Flex Variable, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: "1rem"
  label-sm:
    fontFamily: "Google Sans Flex Variable, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: "1rem"
  wordmark:
    fontFamily: "Google Sans Flex Variable, Google Sans, ui-sans-serif, system-ui, sans-serif"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.03em"
rounded:
  tag: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  sheet: "28px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  2xl: "32px"
  drawer: "280px"
components:
  button-filled:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.full}"
    height: "40px"
    padding: "0 24px"
  button-filled-auth:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.full}"
    height: "48px"
    width: "100%"
  button-outlined:
    textColor: "{colors.primary}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.full}"
    height: "40px"
    padding: "0 20px"
  button-text:
    textColor: "{colors.primary}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.full}"
    height: "40px"
    padding: "0 12px"
  button-danger:
    backgroundColor: "{colors.error}"
    textColor: "{colors.on-error}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.full}"
    height: "40px"
    padding: "0 24px"
  fab-compose:
    backgroundColor: "{colors.primary-container}"
    textColor: "{colors.on-primary-container}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.lg}"
    height: "56px"
    padding: "0 20px 0 12px"
  icon-button:
    textColor: "{colors.on-surface-variant}"
    rounded: "{rounded.full}"
    size: "40px"
  field-outlined:
    textColor: "{colors.on-surface}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.md}"
    height: "56px"
    padding: "0 16px"
  search-bar:
    backgroundColor: "{colors.surface-container-high}"
    textColor: "{colors.on-surface-variant}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.full}"
    height: "48px"
    padding: "0 16px"
  nav-item:
    textColor: "{colors.on-surface-variant}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.full}"
    height: "40px"
    padding: "0 16px"
  nav-item-active:
    backgroundColor: "{colors.secondary-container}"
    textColor: "{colors.on-secondary-container}"
    typography: "{typography.title-sm}"
    rounded: "{rounded.full}"
    height: "40px"
    padding: "0 16px"
  list-row:
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: "12px"
  list-row-selected:
    backgroundColor: "{colors.secondary-container}"
    textColor: "{colors.on-surface}"
    rounded: "{rounded.lg}"
    padding: "12px"
  avatar-selected:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    size: "40px"
  card:
    backgroundColor: "{colors.surface-container-low}"
    rounded: "{rounded.lg}"
    padding: "20px"
  sheet:
    backgroundColor: "{colors.surface-container-lowest}"
    rounded: "{rounded.sheet}"
  compose-window:
    backgroundColor: "{colors.surface-container-high}"
    rounded: "{rounded.lg}"
    width: "560px"
  menu:
    backgroundColor: "{colors.surface-container}"
    textColor: "{colors.on-surface}"
    typography: "{typography.body-lg}"
    rounded: "{rounded.md}"
    padding: "8px 0"
  snackbar:
    backgroundColor: "{colors.inverse-surface}"
    textColor: "{colors.inverse-on-surface}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "12px 16px"
---

# Design System: Wren

<!-- impeccable:design-map -->
Name: Wren
Colors: primary: primary #326941; neutral: surface #f6fbf2; error: error #ba1a1a; warning: warning #825500; identity: avatar-pink #ffd1e0; decorative: banner-pink #ffd8e4; primary: on-primary #ffffff (+48 more in the sidecar)
Fonts: Google Sans Flex Variable (headline-sm, title-lg, title, title-sm, body-lg, body, body-sm, label, label-sm, wordmark)
Type sizes: headline-sm 1.5rem, title-lg 1.375rem, title 1rem, title-sm 0.875rem, body-lg 1rem, body 0.875rem, body-sm 0.8125rem, label 0.75rem, label-sm 0.6875rem
Spacing: xs 4px, sm 8px, md 12px, lg 16px, xl 24px, 2xl 32px, drawer 280px
Radius: tag 6px, sm 8px, md 12px, lg 16px, sheet 28px, full 9999px
North Star: "The Pixel App for a Shared Inbox"
Rules:
- The One Green Rule. The logo green is the only accent.
- The No-Green Avatar Rule. Avatar tones skip the green hues entirely, so a person's avatar can never be confused with the selected state.
- The Generated Palette Rule. Every colour comes from `scripts/gen-theme.mjs`.
- The Unread Is Weight Rule. Unread mail is shown by weight (bold sender, semibold subject, bold time), not by a dot or a colour.
- The 24px Ceiling Rule. Nothing inside the app is larger than headline small (24px).
- The Tone Before Shadow Rule. Separate planes with surface tones first.
- The Hover Lift Rule. A filled button or the FAB may rise one level on hover (none to level 1, or level 1 to level 2).
- (+1 more)
Elevation:
- Level 1: 0 1px 2px 0 rgb(0 0 0 / 0.3), 0 1px 3px 1px rgb(0 0 0 / 0.15)
- Level 2: 0 1px 2px 0 rgb(0 0 0 / 0.3), 0 2px 6px 2px rgb(0 0 0 / 0.15)
- Level 3: 0 4px 8px 3px rgb(0 0 0 / 0.15), 0 1px 3px 0 rgb(0 0 0 / 0.3)
Don't:
- Don't introduce a second accent hue, or use raw hex in components.
- Don't use green for avatars, folder tints or decoration.
- Don't show a user's folder colour raw; pass it through `folderTint()`.
- Don't add shadows to the sheet, cards, rows or fields.
- Don't use the scallop on buttons, cards or chips, and don't invent other badge shapes.
- Don't set text larger than 24px inside the app.
- Don't mark unread mail with colour or dots; use weight.
- Don't edit `src/web/theme.css` or `src/web/components/brand-geometry.ts` by hand; both are generated.
Components (17): Buttons, Compose FAB, Icon buttons, Chips and tags, Checkbox, Navigation, Empty states, Menus and snackbars, Segmented button, Sign-in and setup, Filled Button, Outlined Button, Text Button, Outlined Field, Search Bar, Navigation Drawer Items, Logo Lockup
Map: src/web/theme.css
Map: scripts/gen-theme.mjs
Map: public/brand/banner.png
Map: src/web/lib/folderColor.ts
Map: public/brand/icon.png
Map: src/web/components/brand-geometry.ts
Map: public/brand/scallop.svg
Full: .impeccable/design-full.md (read a section when you need its detail)
