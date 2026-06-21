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

## 라이선스

개인용.
