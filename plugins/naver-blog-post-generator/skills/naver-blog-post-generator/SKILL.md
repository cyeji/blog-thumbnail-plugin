---
name: naver-blog-post-generator
description: >
  Generate a 네이버 블로그 포스팅 글 — especially a "퀴즈 정답 공개" post (quiz-answer
  reveal: 캐시워크 돈버는퀴즈, 토스 행운퀴즈, 오늘의퀴즈 등) — from a few photos plus
  the quiz info (문제·보기·정답·출처·날짜), written in the user's OWN learned writing
  voice. It produces copy-paste-ready 평문 text (네이버 에디터는 Markdown을 못 받음)
  with 이미지 삽입 위치 markers and 해시태그, saves it as a .md, and can attempt to
  auto-publish to Naver via a persistent Playwright session (manual login once, then
  automatic). Use this skill whenever the user wants to 블로그 글 써줘 / 포스팅 글
  자동생성 / 퀴즈 정답 공개 글 / 네이버 블로그 글 만들어줘 — even if they just drop
  quiz screenshots and say "이걸로 정답 공개 글 써줘" or hand over a 문제·정답. Also use
  it to learn/update their writing tone (style-profile) or to re-publish edited text.
  The copy-paste .md is always the primary output; auto-posting is a best-effort bonus.
---

# Naver Blog Post Generator

This skill turns **a few photos + quiz info** into a ready-to-publish 네이버 블로그 포스팅 글, written in the **user's own voice**. The focus genre is the **"퀴즈 정답 공개"** post (캐시워크 돈버는퀴즈 / 토스 행운퀴즈 / 오늘의퀴즈 정답 공개), which follows a repeatable structure — so once the tone is learned, every post comes out on-brand and fast.

Two things make it consistent:
1. **Style profile** — the user's tone is learned once into `assets/style-profile.md` and reused every time.
2. **Fixed post skeleton** — `assets/quiz-post.template.md` gives every quiz post the same intro → 문제 → 스크롤유도 → 정답 → 해설 → 맺음말 shape.

**The copy-paste 평문 글 (saved as `.md`) is always the primary deliverable.** 네이버 자동 발행은 best-effort 보너스이며, 실패하면 그 .md를 직접 붙여넣으면 됩니다.

## Inputs

| Input | Used for | Example |
|---|---|---|
| **사진/이미지** | 표지·문제 캡처·정답 캡처 (본문에 삽입 위치 표시) | 퀴즈 화면 스크린샷 |
| **출처** | 어떤 퀴즈인지 | `캐시워크 돈버는퀴즈` |
| **날짜** | 제목·태그·SEO | `6월 25일` |
| **문제 + 보기** | 본문 문제 섹션 | 4지선다 |
| **정답** | 정답 공개 섹션 (핵심) | `정답: ○○` |
| **(선택) 키워드** | SEO 반복 키워드 | `OO 뜻` |

If something essential is missing (정답이 없으면 글의 핵심이 없음), ask once. For the rest, pick sensible defaults and proceed — don't interrogate.

## Workflow

### 1. Learn the tone (one-time setup)

Check whether `assets/style-profile.md` exists.

- **If not:** ask the user for 2~3 of their existing 네이버 블로그 글 (URL이면 WebFetch로 가져오고, 붙여넣기도 가능). Analyze 말투·문장 길이·이모지/말줄임표 습관·인사말/맺음말·소제목·해시태그·줄바꿈 리듬, then fill in `assets/style-profile.template.md` and **save it as `assets/style-profile.md`**. Confirm the summary with the user.
- **If it exists:** read it and apply it. Offer to update it if the user says their style changed.

### 2. Gather the quiz inputs

Confirm 출처·날짜·문제·보기·정답 and collect the photo paths. Photos can be anywhere on disk; you'll reference them by `[이미지N]` markers and pass their paths to the publisher later.

### 3. Generate the post

Fill `assets/quiz-post.template.md` using the style profile:

- Write the 제목 with the 출처·날짜·"정답 공개" (네이버 검색 노출용). **제목에 실제 정답은 넣지 않는다** — 스포일러를 피하고 클릭을 유도하기 위해 정답은 본문에서만 공개한다.
- Body in **short paragraphs with frequent line breaks** (네이버 style). Put a **스크롤 유도 문단 + `.` 줄들** between 문제 and 정답 so the answer isn't spoiled at a glance.
- Mark image spots as `[이미지1: 표지]`, `[이미지2: 문제 캡처]`, `[이미지3: 정답]`.
- Naturally repeat the keyword in 제목·도입·정답 해설 for SEO; keep enough length.
- End with the 맺음말 pattern and 해시태그.

Save the result as a `.md` (e.g. `post.md`) **and** print the 평문 so the user can copy-paste straight into the 네이버 에디터.

### 4. (Optional) Auto-publish to Naver

If the user wants it posted automatically, build a `post.json` and run the publisher:

```json
{
  "blogId": "myNaverId",
  "title": "캐시워크 돈버는퀴즈 6월 25일 정답 공개 — OO 뜻",
  "body": "안녕하세요...\n\n오늘의 문제는...\n.\n.\n.\n정답: ○○",
  "tags": ["캐시워크", "돈버는퀴즈정답", "6월25일정답"],
  "images": ["/path/cover.jpg", "/path/quiz.jpg"],
  "mdPath": "./post.md"
}
```

```bash
node <skill>/scripts/post.mjs post.json --profile ./.naver-profile
```

- **First run:** a visible Chrome opens Naver login — the user logs in **by hand** (captcha·2단계인증 포함). The session is saved to `./.naver-profile/`. **No password is stored.**
- **Later runs:** the saved session is reused, login is skipped, posting is automatic.
- `--draft` fills everything but stops before the final publish click (review first).
- The script self-locates Playwright; if Chromium is missing, run `npx playwright install chromium` once.

### 5. Verify

After generating, show the user the 평문 글 and confirm 톤·정답·이미지 위치가 맞는지. After auto-publishing, **always tell the user to check the live post** — selectors can drift and the publish may need a manual confirm.

## Auto-posting: honest caveats

- 네이버는 개인 블로그용 공식 글쓰기 API를 열어주지 않으므로, 발행은 **브라우저 자동화**에 의존합니다. SmartEditor ONE은 iframe·WYSIWYG라 네이버가 DOM을 바꾸면 셀렉터가 깨질 수 있습니다 — 셀렉터는 `post.mjs` 상단 `SEL`에 모아두었으니 거기서 고치세요.
- 과도한 자동 로그인은 캡차·봇 탐지·계정 위험을 부릅니다. 그래서 이 스킬은 **수동 로그인 1회 + 세션 재사용** 방식만 씁니다.
- 어떤 단계든 실패하면 스크립트는 **에디터를 열어둔 채 멈추고** 저장된 `.md`를 안내합니다 (조용히 실패하지 않음). **복붙용 글이 항상 1차 산출물입니다.**
- **핸드폰 / 클라우드(claude.ai·Claude Code 웹)에서는 자동 발행이 불가합니다.** `post.mjs`는 그 기기에서 Node + 눈에 보이는 Chrome을 띄워 수동 로그인·세션 저장을 하기 때문입니다. 핸드폰에서는 **글 생성(텍스트)만 하고 → 복사 → 네이버 블로그 앱에 붙여넣고 → 사진은 앱에서 첨부 → 발행**하는 복붙 워크플로를 쓰세요. 자동 발행은 **PC(로컬)에서만** 동작합니다.

## Files in this skill

- `assets/style-profile.template.md` — 문체 프로파일 빈 양식. 채워서 `style-profile.md`로 저장(1회).
- `assets/quiz-post.template.md` — 퀴즈 정답 공개 글 골격. 톤을 입혀 채운다.
- `scripts/post.mjs` — Playwright 영속 세션 자동 발행기 (수동 로그인 1회 → 자동, 실패 시 복붙 fallback). 재발명하지 말고 그대로 실행.
- `evals/evals.json` — 시나리오 예시.
