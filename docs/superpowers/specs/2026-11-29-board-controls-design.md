# Compact Board controls and status forms

Keep Search board and Filter on the left of the toolbar. Place New task and
Board settings on the right on the same row. Both actions use icons with
accessible names and tooltips on hover and keyboard focus. On narrow screens
allow the toolbar to wrap and keep the action group aligned right.

Place Add status immediately after the last Board column, aligned with the
column headers and inside the horizontal scroll area. Use a compact plus icon,
an accessible name, and a tooltip.

Open Board settings in a right-side panel with a close button and independently
scrollable content. Use the supplied Jira reference for the placement of the
panel, with TempoDesk's components and visual style. Keep the existing status
management actions and permissions. The Add status button opens the status
form directly.

Use TempoDesk's shared Select for the category and color fields in Add status.
Use it for the color field in Edit status and for replacement status in the
delete form for consistency. The color picker uses `SelectOption.icon` to show
a rectangular color swatch next to the color name in each option and in the
selected value. Use the same Board palette for swatches and column markers.

Verify toolbar alignment and permissions, horizontal Board scrolling,
accessible icon names and tooltips, the right panel, and swatches in both
the open list and selected trigger. Exercise create, edit and replacement
with the shared Select in the existing Board browser flow.
