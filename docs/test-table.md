# KhoonKiAwaz Test Table (MERN version)

Every SRS requirement was tested end to end through the real API with fresh sample data (`npm run seed`). The automated version is `tests/api.test.js`: **45 tests, 45 passed** (run on 15 December 2026, `npm test`). The React pages were also clicked through in Chrome at 1280 px and 375 px with no console errors.

| ID | Requirement | Test steps | Expected | Actual | Status |
|---|---|---|---|---|---|
| FR-1 | Register with a university email, confirmed by link | Register with `dua@gmail.com`; with password `short`; then `dua.fatima@seecs.edu.pk`; register it again; log in before confirming; open the emailed link twice | 422, 422, 201, 409, 403, then 200 and a second use 404 | As expected | Pass |
| FR-2 | Donor, requester, admin roles; one user can be both | New donor calls `GET /api/requests/mine` | 200 | As expected | Pass |
| FR-3 | Log in, log out, reset password | Wrong password; correct password; log out and call a member endpoint; forgot → reset with `weak`, then `NewPass123` | 401; 200; 204 then 401; 422 then 200 and the new password works | As expected | Pass |
| FR-4 | Donor profile | Save phone `12345` and a 2099 date; then valid data; search B+ in H-12 | 422 with both field errors; 200; donor listed | As expected | Pass |
| FR-5 | Availability switch | Set available false, search, set true | Hidden, then shown | As expected | Pass |
| FR-6 | Hidden until eligible | Search O−; donor records a donation today | Omar (1 month ago) hidden, Ayesha shown; new donor hidden | As expected | Pass |
| FR-7 | 90-day reminder, inactive after 14 days | Call `/api/cron/reminders` without and with the secret | 401; then `{ remindersSent: 1, markedUnavailable: 1 }` and Bilal hidden | As expected | Pass |
| FR-8 | Anyone can search | Guest searches AB+ | 200 | As expected | Pass |
| FR-9 | Compatible groups only, no phones | Search AB+; scan the response for phone numbers; search `ZZ` | ≥5 groups, no phone pattern; 400 | 7 groups, none; 400 | Pass |
| FR-10 | Post a request in 3 steps | Submit 0 units, no hospital, past deadline, phone `123`; then valid data | 422 with 4 field errors; 201 "Pending approval" | As expected | Pass |
| FR-11 | Public only after approval | Check the feed before and after admin approval | Hidden, then shown | As expected | Pass |
| FR-12 | Expire at deadline or when fulfilled | Look for the expired seed request; mark own request fulfilled | Neither on the feed | As expected | Pass |
| FR-13 | Email matching donors on approval | Approve a B+ request for all areas | One outbox email per matching donor | 7 emails | Pass |
| FR-14 | Contact with consent | Contact Hira, contact again; check status; Hira accepts; Ayesha declines then tries to accept; Ayesha "I can donate" twice; O+ donor offers to an O− patient | 201, 409; phone hidden; phone shown only to Zara; 200 then 404; 201 then 409; 422 | As expected | Pass |
| FR-15 | Admin moderates; blood drives | Reject a pending request twice; remove a live one; post an invalid then a valid drive; attend (PUT) and cancel (DELETE) | 200 then 404; gone from feed; 422 then 201 and listed, delete 204; mine true then false | As expected | Pass |
| FR-16 | Reports and suspension | Zara reports a request twice; admin opens reports and suspends the poster; poster logs in | 201 then 409; "2 users"; 403 "suspended" | As expected | Pass |
| NFR-1 | Fast pages | Time `/home`, `/donors`, `/requests`, `/events` | Under 1 s each | 3–30 ms | Pass |
| NFR-2 | Search under 2 s | Time an AB+ search | Under 2 s | about 10 ms | Pass |
| NFR-3 | Emails within 5 minutes | Approve a request and read the outbox | Emails present at once | Saved during the approval call | Pass |
| NFR-4 | Phones from 360 px | Open pages at 375 px; check horizontal scroll | No overflow; hamburger menu | scrollWidth = 375 | Pass |
| NFR-5 | 3 steps, errors beside fields | Press Next with no units | Error under "Units needed"; cannot continue | As expected | Pass |
| NFR-6 | Passwords hashed | Read the stored hash from MongoDB | bcrypt `$2…$10$`, no plain text | As expected | Pass |
| NFR-7 | Phones never public | Scan search, feed and home responses | No phone numbers | None | Pass |
| NFR-8 | Role-based access | Member and guest call `/api/admin/stats`; member opens `/admin` page | 403; 401; "Access restricted" | As expected | Pass |
| NFR-9 | Injection, XSS, CSRF, brute force | Log in with `{"$ne": null}` objects; save `<script>` as a hospital name; POST without the CSRF header; 5 wrong passwords | 401; stored and shown as text (JSON response, React escapes it); 403; 429 | As expected | Pass |
| NFR-10 | 10 contact requests a day | Send 10, then an 11th | 10 × 201, then 429 | As expected | Pass |

## Bugs found and fixed

| # | Bug | Found by | Fix |
|---|---|---|---|
| 1 | Mongoose's global `sanitizeFilter` option would also have disabled our own `$in`, `$or` and `$lte` queries, so search would return nothing. | Code review before testing | Removed it; every input goes through `str()` / `objectId()` instead, which blocks `$` operators. |
| 2 | The model named `Request` shadowed Node's built-in `Request` class, which is confusing to read and error-prone. | Code review | Renamed to `BloodRequest`. |
| 3 | The search filter used hard-coded 3 and 4 months instead of the shared `waitMonths()` rule, so changing the rule would not change search. | Checking the README's "change the code" table | The filter now calls `waitMonths()`. |
| 4 | Contact messages showed a double full stop: "Request sent to Hamza A.. They…". | Manual test | Added `endSentence()`. |
| 5 | The 11th contact request must return 429 even when it repeats a donor (carried over from the PHP version). | NFR-10 test | Daily limit checked before the duplicate check. |
