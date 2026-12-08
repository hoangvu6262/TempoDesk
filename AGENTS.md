# Repository Instructions

- Track and commit documentation under `/docs/` like other project files.

## Reuse existing patterns

- Before adding a component, hook, API wrapper, validation rule, or helper, check the shared exports and the closest existing feature for an equivalent. Reuse it. If a shared primitive needs a small extension, confirm its current callers keep working.
- For web UI, start with `client/web/src/ui/index.ts`, the theme tokens in `client/web/src/ui/tokens.scss`, and the nearest page or dialog. Match the existing layout, spacing, typography, states, and keyboard behavior.
- Use the shared `FormField`, `Input`, `Select`, `SearchSelect`, `Button`, and `Alert` where they fit. Use `SearchSelect` for searchable lists and follow existing Base UI dialog patterns. Keep draft values and show field errors when saving fails.
- Follow the feature's existing form and validation approach for small changes. Consider React Hook Form for complex form state and Zod for reusable validation. Check `client/web/package.json` first and keep the shared UI controls. Scope a migration to the requested feature unless the user asks for a broader rollout.
- Reuse the app's API runtime, error handling, permission helpers, and existing test fixtures. Add feature-specific logic near its callers. Promote it to shared code when multiple features have the same need and contract.
