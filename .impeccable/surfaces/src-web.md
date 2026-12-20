---

version: 1
slug: "src-web"
primary_target: "src/web"
related_targets: []
---

# Surface: Wren web app (src/web)

Scope: the whole signed-in app shell (navigation drawer, mailbox list, message view,
compose, settings) plus setup/sign-in screens. Visitor mode: Operate.

Audience and job: team members triaging personal and shared inboxes; admins and managers
configuring the team. Constraints: keep every feature, route and permission behaviour;
strict CSP (no inline scripts); light and dark themes following the system with override.

Chosen direction: Pixel-inspired Material 3, pinned by the user. Memorable moment: the
scalloped avatar that turns into a scalloped check when a message is selected.

## Direction contract

THESIS: Wren is the team inbox that feels like a Pixel app: a calm tinted shell with mail on
a rounded white sheet. It refuses the generic dark admin console with one neon accent.

OWN-WORLD: Material 3 tonal palette from the logo green (mint primary container #BEF0CA, deep
green #0C5129), green-tinted neutral surfaces, Google Sans Flex, Material Symbols Rounded
(filled when active), pill nav indicators, 16px sheets, scalloped avatars and badges.

STORY: You see which mailbox you are in, who wrote, what is unread and what you can do; you
select, read, reply as the right mailbox, and trust it is secure.

FIRST VIEWPORT: Left drawer on the tinted surface: logo lockup, Compose extended FAB with
scallop icon, My mailbox, Team mailboxes, folders with pill active indicator and counts,
Settings, account. Right: white rounded sheet with mailbox title row, pill search bar,
toolbar, three-line list rows with scalloped avatars, time and star.

FORM: Pinned Material 3 / Pixel app shell (brief-pinned, not rolled). pinned by the user (Pixel-inspired Material, logo green, scallop accents); no concept roll run

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
