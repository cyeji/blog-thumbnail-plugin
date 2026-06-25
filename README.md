# blog-plugins — Claude Code 플러그인 마켓플레이스

한국어 콘텐츠 제작용 Claude Code 스킬 모음입니다.

## 설치

Claude Code 안에서:

```
/plugin marketplace add blog-plugins/blog-thumbnail-plugin
/plugin install blog-thumbnail-generator@blog-plugins
```

설치 후 `/plugin list`로 확인할 수 있습니다.

## 포함된 플러그인

### blog-thumbnail-generator

사진 1장 + 짧은 한국어 텍스트(**제목 · 카테고리 · 주제/키워드**)로
1:1 정사각 블로그/SNS 썸네일을 만들어 **2000×2000 PNG**로 렌더합니다.

- 고정 하우스 디자인: 사진이 정사각을 꽉 채우고, 텍스트는 하단 그라데이션 밴드에 배치 (하늘색 + 화이트, 강조는 하늘색)
- 사진의 피사체를 텍스트로 가리지 않는 것이 핵심 규칙
- self-contained HTML/CSS + Playwright 렌더링

**사용 예시:** 썸네일용 사진을 주면서 "이걸로 블로그 썸네일 만들어줘 / 제목·카테고리·주제는 …" 라고 요청하면 스킬이 트리거됩니다.

#### 사전 요구사항

렌더링에 Playwright(Chromium)가 필요합니다. 처음 한 번만:

```bash
npx playwright install chromium
```

### naver-blog-post-generator

사진 + 퀴즈 정보(**문제·보기·정답·출처·날짜**)로 네이버 블로그 **"퀴즈 정답 공개"** 포스팅 글을
**내 문체로** 자동 생성합니다. (캐시워크 돈버는퀴즈 / 토스 행운퀴즈 / 오늘의퀴즈 등)

- 기존 글 2~3개를 1회 분석해 문체 프로파일(`style-profile.md`)로 저장 → 이후 매번 자동 적용
- 네이버 친화 평문 + 이미지 삽입 위치 + 해시태그를 만들어 **복붙용 `.md`**로 저장 (네이버는 Markdown 미지원)
- Playwright **영속 세션**으로 네이버 **자동 발행**까지 시도 (최초 1회 수동 로그인 → 이후 자동, 실패 시 복붙 fallback)

**사용 예시:** 퀴즈 화면 캡처를 주면서 "이걸로 6월 25일 정답 공개 글 써줘 / 정답은 …" 라고 하면 트리거됩니다.

> ⚠️ 네이버 자동 발행은 브라우저 자동화 기반이라 약관·봇 탐지·계정 위험이 있으며 항상 보장되지 않습니다.
> 복붙용 `.md`가 1차 산출물이고, 비밀번호는 저장하지 않습니다(수동 로그인 후 세션 재사용).

자동 발행에도 Playwright(Chromium)가 필요합니다 (`npx playwright install chromium`, 1회).

## 라이선스

개인용.
