# Claim Trends: explain and control the compared weeks

## What the page does today (confirmed in the code)

- **How Weeks 6–9 and 10–13 were picked.** The page finds the newest regular-season week in the report (Week 14), treats it as not yet closed, steps back one week (Week 13), and takes the eight weeks ending there: 6–9 against 10–13. All eight must have at least one final, nothing pending, and every final either graded or marked unavailable.
- **Why Week 14 is left out even at 15 of 15 graded.** The rule never looks at Week 14's own numbers. The newest visible week is always held back until a later week exists. I could not open the signed-in report, so the 15 of 15 figure is taken from you.
- **What moves the windows forward.** Only one of two things: a Week 15 row appears in the report (any Week 15 game, even one still pending), or a postseason row appears. The comparison then becomes Weeks 7–10 against 11–14.
- **One weakness worth knowing.** If Week 15 appears while Week 14 still has a pending game, the whole comparison disappears instead of staying on 6–9 and 10–13. The message does not say which week is blocking.

## Can the data tell us a week is closed?

Not reliably. Each week reports games, finals, pending finals, pending grading, graded and unavailable. It does not report how many games the league scheduled that week, and games not yet captured are absent. So "15 of 15" means every game the report knows about is final, not that the week's schedule is finished. A Thursday game alone would read "1 of 1".

- **Kept, as you asked:** week closure and grading readiness stay two separate checks. Closure still waits for a later week or the postseason to appear. Readiness then checks the eight contiguous weeks for no pending finals or grades, with every final graded or marked unavailable.
- **Question for the backend, not built here:** a scheduled-game count or a "week complete" marker per week would answer "is every scheduled game in this week final?" and remove the lag.
