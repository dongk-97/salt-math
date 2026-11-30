# SALT Math · SALT Vision Table

Website for **SALT Math**, a free math study group for high school students, and **SALT Vision Table**, a monthly career dinner where students meet mentors from different fields. Both are run by Salt Church (Korea Baptist Convention) in Bundang, Seongnam.

Live site: https://dongk-97.github.io/salt-math/

## Files

- `index.html`: SALT Math page (home)
- `table.html`: SALT Vision Table page
- `images/profile.webp`: coach photo
- `images/favicon.svg`: browser tab icon (SALT symbol)

## Editing

The site is plain HTML with no build step. Open a file on GitHub, click the pencil icon, edit, and commit. GitHub Pages republishes the site within a few minutes.

## Publishing

Settings → Pages → Source: **Deploy from a branch** → Branch: **main** / **(root)** → Save.

## Sign-up and attendance

- **Sign-up (once):** the "참여 신청하기" buttons open a Google Form. Responses go to the Google Sheet "SALT Math 신청·참석 관리" in the owner's Google account.
- **Weekly attendance:** the "이번 주 참석 알리기" section on `index.html` shows the next four Sundays (starting from the first study, 2027-01-03) and sends the student's name and chosen dates to a Google Apps Script web app. Each date is added as a row in the sheet's "참석" tab, and the "날짜별 인원" tab counts people per date. The endpoint URL and first study date are set at the bottom of `index.html` (`ENDPOINT`, `FIRST_STUDY`).

## Still to fill in

Placeholders are shown in square brackets and highlighted in yellow on the site.

- `index.html`: first study date `[날짜]`, KakaoTalk channel name `[채널 이름]`
- `table.html`: day and time `[요일·시간]`, first table date `[날짜]`, KakaoTalk channel name `[채널 이름]`
- Both pages: the KakaoTalk contact buttons still point to `#apply`. Replace them with the channel link, then remove the note asking for it. SALT Vision Table sign-up also still points to `#apply`.
