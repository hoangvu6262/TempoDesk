# Application Layout Density Design

## Goal

Reduce excessive horizontal whitespace and large gaps between page-level
sections across authenticated pages while keeping forms, cards, and controls
comfortable to use.

This is a visual-density change only. It does not alter routes, data flow,
permissions, API behavior, typography, or the sidebar.

## Shared content container

The authenticated main container becomes the single width baseline for broad
workspace pages:

- increase desktop maximum width from `72rem` to `88rem`;
- reduce desktop padding from `var(--space-10) var(--space-8)` to
  `var(--space-8) var(--space-6)`;
- keep the container centered;
- retain safe mobile horizontal padding and reduce only its vertical padding
  from `var(--space-8)` to `var(--space-6)`.

The application header uses the same desktop horizontal padding as the main
container so their content edges remain aligned. The sidebar width and spacing
remain unchanged.

## Page widths

Wide work surfaces should use the width supplied by the shared main container.
The project detail modifier therefore no longer imposes its own `76rem`
maximum. Narrow reading and form pages keep their current limits, including
the base project page and workspace creation page.

This avoids stretching small forms while allowing task lists, member lists,
and session lists to use more of a desktop viewport.

## Vertical rhythm

Page-level gaps use `var(--space-6)` as the standard moderate spacing:

- workspace management top-level gap changes from `var(--space-8)` to
  `var(--space-6)`;
- project header bottom margin changes from `var(--space-8)` to
  `var(--space-6)`;
- project Back link bottom margin changes from `var(--space-6)` to
  `var(--space-4)`;
- task workspace top margin changes from `var(--space-10)` to
  `var(--space-6)`;
- session header gap and bottom margin change from `var(--space-8)` to
  `var(--space-6)`;
- workspace page intro bottom margin changes from `var(--space-8)` to
  `var(--space-6)`.

Smaller relationships already using `var(--space-2)` through
`var(--space-5)` remain unchanged. Input, button, invitation form, list-item,
modal, and card padding also remain unchanged so touch targets and local visual
grouping do not become cramped.

## Responsive behavior

At widths up to `720px`, the authenticated main container uses
`var(--space-6) var(--space-5)`. Existing responsive stacking for navigation,
project headers, member controls, forms, sessions, and task modals remains
unchanged.

No additional breakpoint or viewport-specific component override is added.

## Verification

The approved SCRUM-41 frontend test-infrastructure exception remains in effect.
Automated verification is:

```bash
npm --prefix client/web run format:check
npm --prefix client/web run lint
npm --prefix client/web run build
```

Manual comparison covers Project details, Members, Sessions, Projects list,
workspace creation, and the task creation modal at desktop and mobile widths.
The checks confirm aligned header/main edges, wider work surfaces, moderate
24-pixel-equivalent page-level rhythm, preserved form readability, and no
horizontal overflow.
