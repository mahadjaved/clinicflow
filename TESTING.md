# Testing

## Server tests: 46, all passing

Run them with `npm test`. Each uses its own temporary database. They cover sign-up, login, blocked guessing, session expiry, login links, password changes, clinics kept apart, two people booking the same slot at once, refused changes saving nothing, invalid input, what each role sees and may change, and data surviving a restart.

## Signed-in browser checks: 94, all passing

Run in headless Chromium against the production build (`npm start`). The scripts are not part of the project.

- Sign up, onboarding with resume, add a staff member, open their login link, work as them, deactivate them and see them signed out, change password, log out.
- Each of the five roles on all 14 portal pages: pages outside the role are refused, and the menu matches.
- As an admin: register, book, take a payment, add a lead, save a reply, change settings, lose the connection and get it back.
- Login, signup, login link and four portal pages at 320px: no sideways overflow.
- The demo button (14 more checks): opens sample data without an account or a server, sends nothing but a "who is signed in" question, never mixes with a real account, and stops when you leave it.
- Backup and password reset tools, and opening a backup as the live database.

# Demo mode

The checks below use the demo with a fixed clock and seeded data.

## Acceptance tests: 86 checks, all passing

| Tests | Covered |
| --- | --- |
| 1-2 | Landing to signup and login, Back button, splash plays once, demo mode |
| 3-4 | Patient in search, table and dashboard; duplicate patient refused; doctor with custom hours and break |
| 5-8 | Booking wizard; doctor and patient double-booking refused in the wizard and the service; booking shown in table, calendar, patient and doctor profiles |
| 9-13 | Charge on completion, partial and full payment, overpayment refused, net income after an expense |
| 14-16 | Lead notes, staff, follow-up and conversion; duplicate conversion refused; inbox reply and unread badge |
| 17-21 | Appointment settings change booking; reload; logout; reset and restore; onboarding draft and resume |
| 22 | 34 addresses at 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920px: no page errors, no sideways overflow |
| 23-24 | `npm run build` passes; portal addresses go to login when signed out; the demo opens only from its button |

Also checked: blocked storage, damaged storage, CSV export, Escape and focus return, mobile inbox navigation.

## Visual comparison

- **Against the running reference:** 306 full-page pairs (34 addresses, 9 widths), taken before the 320px header change, the stronger blur and the new login screens. 269 were identical. The other 37 are the landing page footer, doctor cards and payment filters changed on purpose, plus slight rendering noise on the landing page and one login preview.
- **Against the 12 reference screenshots:** with the clock set to 1 December 2026, the portal shows the same figures and layout. Small differences: the date format follows the browser's language, and short calendar entries use one line, as the reference source does.

- **Photographs:** the three real Unsplash photos were loaded and matched the reference hero, signup and login screenshots in crop and position. The pixel comparison above used a stand-in image.

## Not verified

- Only Chromium was tested. Safari and Firefox were not.
- It has not been run on a public server, so the steps in docs/DEPLOY.md are untested. Neither is heavy use by many people at once.
