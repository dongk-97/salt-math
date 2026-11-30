# SALT Math · SALT Vision Table

Website for **SALT Math**, a free math study group for high school students, and **SALT Vision Table**, a monthly career dinner where students meet mentors from different fields. Both are run by Salt Church (Korea Baptist Convention) in Bundang, Seongnam.

Live site: https://dongk-97.github.io/salt-math/

## Files

- `index.html`: SALT Math page (home)
- `table.html`: SALT Vision Table page
- `images/profile.webp`: coach photo
- `images/favicon.svg`: browser tab icon (SALT symbol)
- `images/og.png`, `images/og-table.png`: link preview images for KakaoTalk, Instagram and other apps
- `apps-script/Code.gs`: Google Apps Script behind sign-up, attendance, off days, stories and email alerts

## Editing

The site is plain HTML with no build step. Open a file on GitHub, click the pencil icon, edit, and commit. GitHub Pages republishes the site within a few minutes.

## Publishing

Settings → Pages → Source: **Deploy from a branch** → Branch: **main** / **(root)** → Save.

## Sign-up, attendance and the management sheet

Everything is managed from the Google Sheet "SALT Math 신청·참석 관리" in the owner's Google account. The site talks to it through a Google Apps Script web app (`apps-script/Code.gs`). The endpoint URL and first study date are set at the bottom of `index.html` (`ENDPOINT`, `FIRST_STUDY`).

| Sheet tab | What it does |
| --- | --- |
| Form responses | One-time sign-up from the "참여 신청하기" Google Form |
| 참석 | One row per student per Sunday, from "이번 주 참석 알리기" on the site |
| 날짜별 인원 | Headcount per date, calculated automatically |
| 쉬는 날 | Sundays with no study. Add a date and a reason; the site drops that date from the attendance picker and shows a notice at the top in that week |
| 후기·사진 | Reviews and photos. Only rows with **공개** checked appear on the site; the section stays hidden while nothing is checked. Photos are Google Drive links shared as "anyone with the link" |
| 기록 | Log of every attendance and cancellation request |

- **Attendance:** students enter their name and the last four digits of their phone number, so two students with the same name stay separate. Sending the same date twice is counted once, and "못 가게 됐어요" cancels a date.
- **Email alerts:** every Saturday around 9 pm (Korea time) the address in the script property `NOTIFY_EMAIL` (Project Settings → Script Properties; separate several with commas) gets the next day's attendance list, starting with the first study. A new form sign-up also sends an email with the answers.
- **Updating the script:** paste `apps-script/Code.gs` into the Apps Script project, run `upgrade` once if new tabs or triggers were added, then Deploy → Manage deployments → edit → New version, so the URL stays the same.

## Still to fill in

Placeholders are shown in square brackets and highlighted in yellow on the site.

- `index.html`: first study date `[날짜]`, KakaoTalk channel name `[채널 이름]`
- `table.html`: day and time `[요일·시간]`, first table date `[날짜]`, KakaoTalk channel name `[채널 이름]`
- Both pages: the KakaoTalk contact buttons still point to `#apply`. Replace them with the channel link, then remove the note asking for it. SALT Vision Table sign-up also still points to `#apply`.
