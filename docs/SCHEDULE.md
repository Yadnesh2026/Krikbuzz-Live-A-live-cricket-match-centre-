# Cricket schedule

The Schedule page uses a small backend fixture service that returns clearly labeled sample data for layout and interaction testing. It does not contact a live fixtures provider or claim the sample fixtures are real.

Endpoints:

- GET /api/fixtures returns the sample schedule and updated timestamp.
- GET /api/fixtures/:id returns one sample fixture.

Fourteen fixture examples are generated relative to server time: seven men's matches and seven women's matches across international, league, and domestic categories. Fixture times display in the viewer's local timezone. The schedule page renders all sample dates together, grouped by local date and series, with category/search filters and live countdowns. The date picker has been removed so the full schedule is visible at once.

Sample fixtures are intentionally separate from the persistent Krikbuzz simulated match centre, which carries its own LIVE DEMO label.
