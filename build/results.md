# Test results, 2026-12-30

First set: `truth.json`, 30 names, answers written by someone else before the search existed. `node grade.mjs` prints each one.

- Full story shown: 20 of 30
- A wrong company stated as found: 0
- Right company on screen, read by hand: 27 of 30. The three it did not show are Egghead Software 1995, Western Union Corporation 1989 (it became New Valley) and Packard Motor Car Company 1930.

Second set: `blind-cases.json`, 25 harder names by a tester who had not seen the code, run by hand on an earlier version.

- Right company found: 10. Possible with the right one listed: 7. Possible without it: 5. Not found: 2.
- Wrong company stated as found: 1 (The Western Union Telegraph Company, New York, 1950). Two more came from extra tries: Penn Central Company 1969 and Southern Pacific Company 1960.

The search was changed after that so a name only listed as another name for a company is never more than possible. Those three names are tests now. No new blind set has been run since.
