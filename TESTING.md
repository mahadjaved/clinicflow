# Testing

Run in headless Chromium with a fixed clock and the seeded data. The test scripts are not part of the project.

## Acceptance tests: 87 checks, all passing

| Tests | Covered |
| --- | --- |
| 1-2 | Landing to signup and login, Back button, splash plays once, demo mode |
| 3-4 | Patient in search, table and dashboard; duplicate patient refused; doctor with custom hours and break |
| 5-8 | Booking wizard; doctor and patient double-booking refused in the wizard and the service; booking shown in table, calendar, patient and doctor profiles |
| 9-13 | Charge on completion, partial and full payment, overpayment refused, net income after an expense |
| 14-16 | Lead notes, staff, follow-up and conversion; duplicate conversion refused; inbox reply and unread badge |
| 17-21 | Appointment settings change booking; reload; logout; reset and restore; onboarding draft and resume |
| 22 | 34 addresses at 320, 375, 390, 430, 768, 1024, 1280, 1440 and 1920px: no page errors, no sideways overflow |
| 23-24 | `npm run build` passes; portal absent from the production bundle; portal addresses go to login |

Also checked: blocked storage, damaged storage, CSV export, Escape and focus return, mobile inbox navigation.

## Visual comparison

- **Against the running reference:** 306 full-page pairs (34 addresses, 9 widths), taken before the 320px header change. 269 were identical. The other 37 are the landing page footer, doctor cards and payment filters changed on purpose, plus slight rendering noise on the landing page and one login preview.
- **Against the 12 reference screenshots:** with the clock set to 1 December 2026, the portal shows the same figures and layout. Small differences: the date format follows the browser's language, and short calendar entries use one line, as the reference source does.

- **Photographs:** the three real Unsplash photos were loaded and match the hero, signup and login screenshots in crop and position. The pixel comparison above used a stand-in image.

## Not verified

- Only Chromium was tested. Safari and Firefox were not.
