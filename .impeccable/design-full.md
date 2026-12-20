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

## Overview

**Creative North Star: "The Pixel App for a Shared Inbox"**

Wren looks like an app that ships on a Pixel phone. The window is a calm, green-tinted ground. The mail sits on one large white sheet with 28px corners, set 12px in from the right, top and bottom edges. The navigation drawer has no background of its own: it sits directly on the tinted ground, so the sheet is the only raised plane. Every colour role comes from Material 3's tonal system, generated from the logo's W stroke (seed `#0B5127`). The logo's exact colours are kept for the brand container pair.

The screens are for work, so they are dense and familiar: 40px pill navigation items, three-line message rows, Material Symbols Rounded icons that switch to their filled form when active, and the standard M3 state layer (8% hover, 10% pressed) on everything you can press. Personality comes from one shape, not from decoration. The 9-lobe scallop from the logo badge is used for the logo, the Compose button icon, empty-state badges, loading placeholders and every avatar. When a message is selected its avatar rotates 20 degrees and becomes a green scalloped check.

The theme follows the system light/dark setting, with a System / Light / Dark override in Settings that is saved per device and applied before first paint. Both themes come from the same generator, so the dark theme is the same system and not a separate design. The logo green is the only accent. Avatars, folder colours and the sign-in shapes use soft non-green tones so that green always means brand or selection.

**Key Characteristics:**
- Tinted ground plus one white 28px sheet (dark: near-black ground plus a dark green-grey sheet).
- Full Material 3 tonal roles from seed `#0B5127`, with the logo's exact mint/deep-green pair as primary container.
- Google Sans Flex on an M3 type scale; nothing larger than 24px inside the app.
- The 9-lobe scallop as the single brand shape.
- Pills for navigation, buttons, search and segmented controls; 12px corners for fields and menus; 16px for cards, rows and the Compose window.
- Shadows only on things that float: Compose FAB, menus, the Compose window, snackbars, the mobile drawer and the sign-in card.

## Colors

One green family on green-tinted neutrals, plus a small set of soft pastel tones for identity (avatars) and decoration (sign-in shapes). All roles are CSS custom properties (`--md-*`) in `src/web/theme.css`, generated by `scripts/gen-theme.mjs`. Never edit `theme.css` by hand; change the generator and re-run it.

### Primary
- **Wren Green** (`primary`; dark `primary-dark`): filled buttons (Send, Save, Sign in), checked checkboxes, the selected-avatar check, focus rings, caret colour, text and outlined button labels, the delivered tick.
- **Badge Mint and Deep W** (`primary-container` / `on-primary-container`): the logo's exact colours. Used for the logo badge, the Compose FAB, empty-state scallop badges, the admin role badge and text selection. In dark mode the pair inverts to the dark logo: deep-green badge (`primary-container-dark`) with a mint W.
- **Sage Indicator** (`secondary-container` / `on-secondary-container`): the active navigation pill, the selected message row and the selected segment in segmented buttons. It is a desaturated green from the same seed, so selection reads as part of the brand without competing with filled buttons.

### Neutral
- **Tinted Ground** (`surface-container-low`; dark `surface-dark`): the app background behind the drawer and sheet, the auth screen background, settings cards. It is also the PWA theme colour.
- **Sheet White** (`surface-container-lowest`; dark `surface-container-dark`): the main sheet, the sign-in card and the writing area inside Compose.
- **Raised Containers** (`surface-container`, `surface-container-high`, `surface-container-highest`): menus; the search bar, Compose window frame, and small "by Alex" / "Sent by" tags; the focused search bar.
- **Ink** (`on-surface`) and **Muted Ink** (`on-surface-variant`): primary text and secondary text or icons.
- **Outline** (`outline`) and **Hairline** (`outline-variant`): field and outlined-button strokes; dividers, compose row rules and the dashed empty box.
- **Inverse** (`inverse-surface` / `inverse-on-surface`): snackbars only.

### Status
- **Error** (`error`, `error-container`): failed sends, form errors, draft labels and destructive buttons.
- **Amber Warning** (`warning`, `warning-container`): non-error cautions, such as plaintext SMTP.
- **Star Amber** (`star`; dark `star-dark`): the filled star. The light value is dark enough to keep 3:1 against the sheet.

### Identity and decoration
- **Avatar tones** (`avatar-pink`, `avatar-butter`, `avatar-lavender`, `avatar-peach`, `avatar-orchid`, `avatar-periwinkle`, each with an `on-` pair): M3 tone 88 / 20 containers in light mode and tone 30 / 90 in dark mode, at hues 355, 90, 290, 40, 320 and 265. One is picked from a hash of the name. In code they are `--md-avatar-0` to `--md-avatar-5`.
- **Banner shapes** (`banner-pink`, `banner-butter`, `banner-lavender`): sampled from `public/brand/banner.png`. They are used only as the soft background shapes on the sign-in and setup screens. In dark mode they become dim tones of the same hues.
- **Folder colours**: users store any hex. `src/web/lib/folderColor.ts` keeps only the hue and redraws it at M3 tone 40 (light) or 80 (dark), with chroma capped at 48, so user colours stay in the theme's tonal family.

### Named Rules
**The One Green Rule.** The logo green is the only accent. Green means brand (logo, Compose, empty states) or selection (active nav, selected row, selected avatar, checked box, primary action). Nothing else may be green.

**The No-Green Avatar Rule.** Avatar tones skip the green hues entirely, so a person's avatar can never be confused with the selected state.

**The Generated Palette Rule.** Every colour comes from `scripts/gen-theme.mjs`. Add new roles there, never as raw hex in a component. The one exception is user folder colour, which must go through `folderTint()`.

## Typography

**Display Font:** none. The app has no display size.
**Body Font:** Google Sans Flex (variable, self-hosted through `@fontsource-variable/google-sans-flex`), falling back to Google Sans, then the system UI font.

**Character:** a single friendly geometric sans with optical sizing on, set at Material 3 sizes. Hierarchy comes from size steps and weight (400 / 500 / 600 / 700), never from a second family.

### Hierarchy
- **Headline small** (400, 24px, 32px line height): the open message subject, settings section titles, the auth card title. The largest text in the app.
- **Title large** (400, 22px, 28px): page titles such as "Settings" and empty-state headings.
- **Title** (500, 16px, 24px): mailbox name in the header, Compose window title, card titles.
- **Title small** (500, 14px, 20px): navigation items, button labels, sender names in rows, section headers. Active nav items use 600. Unread senders use 700.
- **Body large** (400, 16px, 24px): form inputs, plain-text message bodies (max 70ch), menu items, section descriptions (max 65ch).
- **Body** (400, 14px, 20px): subject and snippet lines in the list, the page default. Unread subjects use 600.
- **Body small** (400, 13px, 20px): addresses, secondary lines, inline errors.
- **Label** (500, 12px, 16px): counts, times, field labels in the notch, role badges, hints. Counts and times use tabular figures.
- **Label small** (500, 11px, 16px): the smallest annotations.
- **Wordmark** (600, 0.82 times the badge size, -0.03em): the lowercase "wren" next to the logo badge only.

### Named Rules
**The Unread Is Weight Rule.** Unread mail is shown by weight (bold sender, semibold subject, bold time), not by a dot or a colour. Read rows drop the sender to medium weight in muted ink.

**The 24px Ceiling Rule.** Nothing inside the app is larger than headline small (24px). The `headline` step (32px) exists in the scale but is unused; keep it that way on working screens.

## Layout

The shell has two columns on screens 768px and wider (`md`). The navigation drawer is 280px wide and sits on the tinted ground. The main sheet fills the rest, with 12px of ground showing on its top, right and bottom edges. Below 768px the drawer becomes a modal: it slides in from the left with 16px right corners, an `e2` shadow and a 32% scrim. The sheet then fills the screen with no corners, and Compose becomes a floating FAB in the bottom-right corner, 16px from the edges.

Inside the sheet, rows are stacked at fixed heights: a 64px mailbox header (avatar, name, address, Copy chip), a 48px pill search bar with refresh and overflow buttons, a 48px selection toolbar, then the list. Message rows have an 8px side inset, 12px padding, 16px between the avatar and the text, and 2px between rows. The list leaves 96px at the bottom so the mobile FAB never covers the last row.

Settings uses a 240px section rail inside the sheet on desktop. On mobile it becomes a horizontally scrolling row of pills. Section content is capped at 768px (`max-w-3xl`).

Compose is a 560px window docked 24px from the right and 16px from the bottom, up to 640px tall. On phones it fills the screen.

Spacing follows Tailwind's 4px grid. The steps in real use are 4, 8, 12, 16, 24 and 32px. Touch targets are 40px (icon buttons, nav items, checkboxes) or larger.

## Elevation & Depth

Depth is mostly tonal: the ground, the sheet and the containers differ by surface tone, not by shadow. The main sheet and settings cards have no shadow at all. Shadows use Material 3's two-layer elevation recipe and appear only on things that float above the sheet or the ground.

### Shadow Vocabulary
- **Level 1** (`box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.3), 0 1px 3px 1px rgb(0 0 0 / 0.15)`): the Compose FAB at rest, the sign-in card, and filled buttons on hover.
- **Level 2** (`box-shadow: 0 1px 2px 0 rgb(0 0 0 / 0.3), 0 2px 6px 2px rgb(0 0 0 / 0.15)`): menus, the mobile drawer, and the Compose FAB on hover.
- **Level 3** (`box-shadow: 0 4px 8px 3px rgb(0 0 0 / 0.15), 0 1px 3px 0 rgb(0 0 0 / 0.3)`): the Compose window and snackbars.

### Named Rules
**The Tone Before Shadow Rule.** Separate planes with surface tones first. A shadow means the element floats and can be dismissed or moved, so the sheet, cards, rows and fields never get one.

**The Hover Lift Rule.** A filled button or the FAB may rise one level on hover (none to level 1, or level 1 to level 2). Nothing rises more than one level.

## Shapes

There are two shape families. Rectangles use a fixed radius scale: 6px for small tags, 8px for role badges, the Copy chip and snackbars, 12px for outlined fields and menus, 16px for cards, message rows, the Compose window, the FAB and error panels, and 28px for the main sheet and the auth card. Pills (full radius) are used for navigation items, all buttons, the search bar, segmented buttons and skeleton bars. Checkboxes keep M3's 3px corner.

The second family is the scallop: a 9-lobe cookie shape measured from the logo badge (`public/brand/icon.png`) and stored as a path in `src/web/components/brand-geometry.ts` and as `public/brand/scallop.svg`. The `.scallop` class applies it as a CSS mask. It is used for:
- the logo badge (scallop plus a round-capped W stroke, stroke width 7.44 in a 100 box);
- the Compose FAB icon (the scallop turns 40 degrees on hover over 500ms);
- empty-state badges (104px, primary container, 44px icon);
- every avatar, including shared mailboxes (which show a filled group icon), and the loading placeholders.

### Named Rules
**The One Shape Rule.** The scallop is the only brand shape. Use it for the logo, Compose, empty states and avatars, and nowhere else. Do not invent other badge shapes or apply the scallop to buttons, cards or chips.

## Components

### Buttons
Quiet, rounded and standard Material 3.
- **Shape:** full pill, 40px tall (48px full-width on the auth screens).
- **Filled:** primary background, white label, 24px side padding (16px leading and 24px trailing when there is an icon, as on Send). The one main action in a form.
- **Outlined:** 1px outline stroke, primary label, 20px padding. Message actions (Reply, Reply all, Forward) use the same pill with a leading icon and a muted label.
- **Text:** primary label, no container, 12px padding, for low-emphasis actions such as "Try again".
- **Danger:** error background with an on-error label, used only for destructive confirmations.
- **Hover / Pressed:** the state layer adds 8% (hover) or 10% (pressed) of the label colour over the button, with a 150ms linear fade. Filled buttons also rise to level 1 on hover.
- **Disabled:** 12% on-surface container with 38% on-surface label, and no shadow.

### Compose FAB
The extended FAB is the signature control. It is 56px tall with 16px corners, a primary-container background and a level 1 shadow (level 2 on hover). Its 32px icon is a filled pencil on a deep-green scallop that rotates 40 degrees on hover with the emphasized easing. It sits under the logo in the drawer, and floats bottom-right on phones.

### Icon buttons
40px circles with a muted icon (22 to 24px) and a circular state layer. When selected, the icon turns primary. Disabled is 38% opacity.

### Chips and tags
- **Copy chip:** 32px tall, 8px corners, hairline stroke, muted label; the icon turns into a primary check for 1.5 seconds after copying.
- **Sender tags** ("by Alex", "Sent by"): 6px corners, surface-container-high background, label size.
- **Role badges:** 24px tall, 8px corners. Admin uses the primary container pair, user uses surface-container-high.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** the card colour (`surface-container-low` in light mode, `surface-container-high` in dark mode), always one tone off the sheet.
- **Shadow Strategy:** none (see Elevation).
- **Border:** none. Empty placeholders use a dashed hairline box instead.
- **Internal Padding:** 20px.

### Inputs / Fields
- **Style:** Material 3 outlined field: 56px tall, 12px corners, 1px outline stroke, transparent fill, 16px side padding, body-large text. The label sits in a notch cut into the top-left of the stroke. The notch is filled with `--field-ground`, which each surface (sheet, card, high container) sets to its own colour, so the label never shows a box.
- **Hover:** the stroke darkens to on-surface.
- **Focus:** the stroke becomes 2px primary (padding drops by 1px so text does not move), and the label turns primary.
- **Disabled:** 38% opacity. Errors appear below in error colour with a filled error icon, or in an error-container panel on the auth screens.
- **Search:** a different pattern: a 48px filled pill on surface-container-high that steps to surface-container-highest when focused, with a leading search icon and no stroke.
- **Compose rows:** borderless inputs separated by hairline rules. The rule under the focused row turns primary.

### Checkbox
A native checkbox styled to M3: an 18px box with 3px corners and a 2px muted stroke, filling with primary and a white check (or a dash for indeterminate) when on. It sits in a 40px circular state layer.

### Navigation
- **Drawer items:** 40px pills, title-small, muted icon and label, 2px apart. The active folder gets a secondary-container pill, semibold text and the filled icon.
- **Current mailbox:** shown with a 1px outline ring instead of a second filled pill, because choosing a mailbox is a different decision from choosing a folder. Mailbox items lead with a 28px scalloped avatar.
- **Section headers:** 40px, title-small, muted ("Team mailboxes", "Folders"). Hairline dividers inset 16px separate the groups.
- **Counts:** right-aligned label, semibold, tabular figures, capped at "999+".
- **Custom folders:** a filled label icon in the folder's tone-mapped colour.
- **Account:** a 36px avatar, name and handle at the foot of the drawer, with a sign-out icon button.
- **Settings rail:** the same pill items, grouped under muted headers ("You", "Team", "Admin").
- **Mobile:** the drawer turns into a modal that slides in over 300ms with the emphasized easing.

### Message rows and the scalloped avatar (signature)
Each row is a 16px-radius block with three lines: sender plus time, subject, then snippet plus star. The avatar is the selection control. It is a visually hidden checkbox wrapped around a 40px scalloped avatar in the sender's tone. When selected, the avatar turns primary and rotates 20 degrees, and the check icon inside counter-rotates to stay upright. This takes 300ms with the emphasized easing. The whole row then fills with secondary-container. The star sits at the end of the snippet line: outlined at 60% muted ink until the row is hovered, then filled star-amber when starred. Outgoing rows read "To: name" and show delivery state (primary double tick when delivered, error icon when failed).

### Empty states
Centered: a 104px primary-container scallop badge holding a 44px icon for the folder (or search), a title-large heading, and one body line in muted ink.

### Menus and snackbars
- **Menu:** surface-container, 12px corners, level 2 shadow, 8px vertical padding, 48px items with 22px muted icons, at least 208px wide. Closes on outside click and Escape. Danger items use error text.
- **Snackbar:** inverse surface, 8px corners, level 3 shadow, at least 288px wide, bottom-left (full-width on phones).

### Segmented button
The System / Light / Dark theme control: pill outline with 1px dividers, 40px segments, and the selected segment in secondary-container with its icon replaced by a check.

### Sign-in and setup
The tinted ground with three soft banner shapes (a pink circle at the top right, a butter rounded square turned 20 degrees on the right, a lavender circle at the bottom left), and a 440px white card with 28px corners and a level 1 shadow. The card holds the 40px lockup, a headline-small title, a body-large subtitle, outlined fields and a full-width 48px filled button.

## Do's and Don'ts

### Do:
- **Do** take every colour from the `--md-*` roles (Tailwind `bg-primary-container`, `text-on-surface-variant`, and so on), and add new roles in `scripts/gen-theme.mjs`.
- **Do** keep green for brand and selection: logo, Compose, empty-state badges, the active nav pill, the selected row and avatar, checked boxes and the one filled action per form.
- **Do** put mail and settings content on the 28px sheet over the tinted ground, and separate planes by surface tone.
- **Do** use the scallop (`.scallop`, `Logomark`, `ScallopBadge`, `Avatar`) for the logo, Compose, empty states and avatars.
- **Do** use Material Symbols Rounded, switching to the filled variant for the active or on state (current folder, starred, settings section).
- **Do** add the `state-layer` class to anything pressable so it gets the 8% / 10% hover and pressed layer.
- **Do** use the emphasized easing (`cubic-bezier(0.2, 0, 0, 1)`) for movement: 300ms for the avatar flip and drawer, 500ms for the FAB scallop turn. Use 150 to 200ms for colour and icon changes.
- **Do** check both themes. Light, dark and system must all work, and both must keep WCAG 2.2 AA contrast.
- **Do** let reduced-motion settings collapse all transitions and animations (already global in `styles.css`).

### Don't:
- **Don't** introduce a second accent hue, or use raw hex in components.
- **Don't** use green for avatars, folder tints or decoration.
- **Don't** show a user's folder colour raw; pass it through `folderTint()`.
- **Don't** add shadows to the sheet, cards, rows or fields.
- **Don't** use the scallop on buttons, cards or chips, and don't invent other badge shapes.
- **Don't** set text larger than 24px inside the app.
- **Don't** mark unread mail with colour or dots; use weight.
- **Don't** edit `src/web/theme.css` or `src/web/components/brand-geometry.ts` by hand; both are generated.
