# SCRUM-52 Work Session Management Implementation Plan

> Use Superpowers Executing Plans with the [approved spec](../specs/2026-12-08-scrum-52-work-session-management-design.md).

1. Extend `server/tests/TempoDesk.Tests/WorkItems/WorkSessionTests.cs` with multi-member filtering, stale copy/delete, audit and preservation of the task. Add a PostgreSQL upgrade test from the SCRUM-50 migration. Run the tests before implementing the new API.
2. Add the SQL migration in `database/migrations`. Map the link entity in `WorkSession.cs`, replace the singular assignee in `IWorkSessionService.cs`, and extend `WorkSessionService.cs` and `WorkSessionsController.cs`. Reuse the workspace lock, authorization service, row versions, and task activity log. The list API accepts repeated `memberIds` query values.
3. Update `client/web/src/api/work-session-api.ts`, `ProjectCalendar.tsx`, and `WorkSessionDialog.tsx`. Reuse the shared searchable choice controls and confirmation dialog. Keep the existing conflict reload path for changes to the source session. Update `project-calendar.spec.ts` and the Calendar portion of `work-item-flow.spec.ts`.
4. Verify with `dotnet test server/TempoDesk.sln --configuration Release`, frontend lint/build, and Calendar Playwright scenarios. Check `git diff --check`.
