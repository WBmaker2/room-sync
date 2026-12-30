# 🏫 RoomSync (`room-sync`) — 특별실·강당·운동장 통합 무충돌 대관 스케줄러 구현 계획서

> [!NOTE]
> **프로젝트 개요**: Google AI Studio 무료 API 키(BYOK)와 **`gemini-3.5-flash-lite`** 모델의 **`Code Execution`(4계층 우선순위 기반 다중 공간 무충돌 재배정 Python 알고리즘) + `Structured Outputs`**를 **로컬 결정론적 충돌 감지기 및 오프라인 대체공간 솔버**와 결합하여, 정규수업·학사행사·방과후·늘봄·동아리·지역사회 외부 개방이 겹치는 특별실·강당·운동장의 이중 예약 충돌을 0건으로 해소하고 **특별실 문 앞 부착용 주간 시간표(`.hwpx` 일괄 ZIP)와 `.ics` 캘린더**를 자동 생성하는 **Vite + React + TypeScript 기반 학교 공간 관리 웹앱**입니다.
>
> * **영어 프로젝트명**: `RoomSync`
> * **권장 프로젝트 폴더명**: `room-sync`

---

## 1. 기획 목표 및 현장 업무 해결 가치

* **대상 사용자**: 교무기획부·행정실 시설 대관 담당자, 과학·정보·음악·체육 특별실 관리 교사, 방과후·늘봄 담당자
* **해결하는 현장 Pain Point**:
  1. **다부서 공용 공간 이중 예약 충돌**: AI정보실·과학실·시청각실·강당·운동장에 정규수업, 방과후학교, 늘봄교실, 동아리, 학부모 행사, 외부 생활체육 개방 일정이 겹치며 매 학기 초·행사 주간마다 충돌 사고 발생.
  2. **시설 조건(수용인원·장비) 고려 대체 공간 탐색 번거로움**: 시청각실이 겹쳤을 때 "빔프로젝터 + 60명 이상 수용 가능한 빈 공간"이나 "30분 뒤로 이동 가능한 시간대"를 여러 부서 시간표를 펴고 수작업으로 찾느라 시간 소모.
  3. **특별실 문 앞 시간표 갱신 노가다**: 대관 일정이 바뀔 때마다 10~15개 특별실 문 앞에 붙일 A4 주간 시간표 한글 파일을 매번 손으로 수정·인쇄해야 하는 번거로움.

---

## 2. 시스템 아키텍처 및 기술 스택 (Vite + React + TypeScript)

```mermaid
flowchart TD
    subgraph Client["🖥️ room-sync (Vite + React + TypeScript BYOK SPA)"]
        Rooms["🏢 특별실·공용공간 마스터 설정<br/>공간명 · 최대 수용인원 · 보유 장비(빔/PC/피아노/실험대/음향)"]
        Import["📥 4계층 일정 CSV / 직접 입력<br/>P1: 정규수업(고정) · P2: 학사행사 · P3: 방과후/늘봄/동아리 · P4: 외부개방"]
        Detector["🚨 로컬 결정론적 충돌 감지기 (roomConflictDetector.ts)<br/>시간 겹침 · 수용인원 초과 · 필수 장비 미충족 0.01초 전수 탐지"]
        LocalSolver["⚙️ 오프라인 대체공간 폴백 솔버 (localRoomSolver.ts)<br/>API 없이도 기본 충돌 해결안 자동 탐색"]
        Board["📅 특별실 통합 주간 타임테이블 & 드래그 보드<br/>충돌 셀 빨간 경고 · 드래그 이동 시 실시간 재검증 · 대안 A/B 적용"]
        Export["📦 출력 엔진<br/>특별실 문 앞 부착용 시간표 .hwpx(전체 일괄 ZIP) · 공간별 .ics · CSV"]
        DB[("💾 IndexedDB & localStorage<br/>API 키 · 학기별 정규수업 고정표 · 공간 마스터")]
    end

    subgraph Gemini["⚡ Gemini 3.5 Flash-Lite 2단계 충돌 해결 & 대관 조정 파이프라인"]
        S1["Stage 1: 자연어 대관 신청 일괄 파싱 (선택)<br/>메신저/공지 텍스트 → 구조화 예약 요청 JSON (thinking: minimal)"]
        S2["Stage 2: 4계층 우선순위 무충돌 재배정 최적화<br/>tools: code_execution · thinking: medium · JSON Schema<br/>대안 A(대체 특별실 우선 배정) · 대안 B(시간 슬롯 최소 이동) + 부서 안내 문구"]
    end

    Rooms --> Detector
    Import --> Detector
    Detector -->|"충돌 목록 + 가용 공간/빈 슬롯"| S2
    S2 -->|"충돌 0건 대안 A/B JSON"| Detector --> Board
    Detector -.->|"오프라인 모드"| LocalSolver --> Board
    Board --> Export
    Board <--> DB
```

### 핵심 기술 스택

| 영역 | 기술 / 라이브러리 | 선정 이유 |
| :--- | :--- | :--- |
| **프레임워크 / 빌드** | **Vite 6 + React 19 + TypeScript** | 다중 특별실 주간 그리드 드래그 앤 드롭, GitHub Pages 정적 배포 |
| **스타일링** | **Tailwind CSS v4** + `lucide-react` | 우선순위별(P1~P4) 컬러 코딩, 충돌 셀 펄스 강조, 문 앞 부착용 A4 가로 인쇄 |
| **Gemini API 연동** | **`@google/genai` (최신 Interactions API)** | `gemini-3.5-flash-lite` `code_execution` 제약충족 재배정 + `response_format` JSON |
| **파싱 / 저장 / 스키마** | **`papaparse`** + **Zod** + **`idb` (IndexedDB)** | 컴시간/나이스 특별실 시간표 CSV 파싱, 학기 단위 공간 마스터 저장 |
| **`.hwpx` / `.ics` 출력** | **`jszip`** (특별실별 `.hwpx` & 일괄 ZIP) + **RFC 5545 `.ics`** | 10~15개 특별실 문 앞 부착용 주간 시간표 일괄 생성 및 구글 캘린더 공유 |
| **테스트** | **Vitest** + **Playwright** | 시간 겹침 경계(예: 14:00 종료/14:00 시작 비충돌), P1 불변성, 수용인원/장비 조건, HWPX 검증 |

---

## 3. 4계층 우선순위 모델 & `gemini-3.5-flash-lite` 충돌 해결 파이프라인

* **우선순위 규칙 (이동 불가 보호)**:
  * **P1 — 정규수업 (절대 고정, `locked: true`)**: 재배정 알고리즘이 절대 이동 불가.
  * **P2 — 학사행사·공식 시험**: P1과 겹칠 수 없으며, P3·P4보다 우선권.
  * **P3 — 방과후·늘봄·창체 동아리**: 동일 장비·수용인원 조건을 충족하는 대체 공간 우선 탐색.
  * **P4 — 외부 기관·지역사회 개방**: 교내 모든 일정 비는 시간대 및 안전 동선 확보 공간에만 배정.

```mermaid
sequenceDiagram
    autonumber
    actor Admin as 공간·시설 담당자
    participant App as room-sync 앱
    participant Det as 로컬 충돌 감지기
    participant S2 as Stage 2: 무충돌 재배정<br/>(code_execution + medium)

    Admin->>App: 특별실 마스터 + 정규수업(P1) + 방과후/행사/개방(P2~P4) 일정 업로드
    App->>Det: 전체 슬롯 시간 겹침 · 수용인원 · 필수 장비 충족 100% 검사
    Det-->>Admin: 충돌 5건 빨간 하이라이트 (예: 수 6교시 시청각실 P2 vs P3 충돌)
    Admin->>App: [⚡ 충돌 0건 자동 조정안 생성] 클릭
    App->>S2: 공간 마스터 + 전체 예약 + 충돌 목록 + P1 고정 규칙 + code_execution
    S2-->>App: 대안 A(대체 공간 우선) · 대안 B(시간 이동 우선) + 관련 부서 변경 안내 문구 JSON
    App->>Det: 대안 A/B 충돌 0건 & P1 불변성 100% 재검증
    App-->>Admin: 대안 비교·적용 → [📦 전체 특별실 문 앞 시간표 .hwpx ZIP] & .ics 다운로드
```

```typescript
// Stage 2: Python Code Execution 4계층 우선순위 무충돌 재배정 대안 2종 산출
const stage2Response = await ai.interactions.create({
  model: "gemini-3.5-flash-lite",
  input: `반드시 Python code_execution으로 학교 공용공간 대관 충돌 해결 알고리즘을 실행해줘.
절대 규칙:
1. priority == 1 (정규수업) 예약은 절대 시간·공간 변경 불가 (assert locked unchanged)
2. 모든 예약은 해당 공간의 maxCapacity >= attendees 및 requiredEquipment 부분집합 충족 필수
3. 동일 공간의 시간 구간 [startMin, endMin) 겹침 0건 (assert conflicts == 0)

다음 2가지 대안을 산출해 JSON으로 반환해줘:
- optionRoomFirst: 원래 시간대를 최대한 유지하고 조건에 맞는 빈 대체 특별실로 이동
- optionTimeFirst: 원래 요청 공간을 유지하고 전후 빈 시간대(또는 대체 요일)로 최소 이동
각 변경 건에 대해 담당 부서 메신저 전달용 정중한 변경 협의 문구(noticeText)도 함께 작성해줘.

입력 데이터:
${JSON.stringify({ rooms, bookings, detectedConflicts })}`,
  tools: [{ type: "code_execution" }],
  response_format: {
    type: "text",
    mime_type: "application/json",
    schema: roomResolutionOptionsJsonSchema,
  },
  generation_config: { thinking_level: "medium" },
});
```

---

## 4. 출력 엔진 설계 & 프로젝트 디렉토리 구조 (`room-sync/`)

* **특별실 문 앞 부착용 주간 시간표 `.hwpx` (`roomSignHwpxBuilder.ts`)**: `JSZip` + `mimetype` 무압축(`STORE`), A4 가로 큰 글꼴 레이아웃(멀리서도 보이는 12~14pt), 상단 `[ AI정보실 주간 통합 사용 시간표 (2026-2학기) ]` 배너 + 월~금 × 1교시~방과후/야간 시간표 `<hp:tbl>` + 하단 사용 수칙 및 관리 담당자 안내. 전체 10~15개 특별실 문 앞 시간표를 **1클릭 일괄 `.zip`**으로 내려받기 지원.

```text
room-sync/
├── index.html
├── package.json                        # react, vite, tailwindcss, @google/genai, zod, papaparse, jszip, idb, lucide-react, vitest
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── main.tsx
    ├── App.tsx
    ├── types/
    │   └── roomSync.ts                 # RoomSpec, BookingItem, RoomConflict, ResolutionOption
    ├── schemas/
    │   └── roomSchemas.ts              # Stage 1·2 JSON Schema & Zod 검증기
    ├── services/
    │   ├── scheduler/
    │   │   ├── roomConflictDetector.ts # 시간 겹침·정원 초과·장비 부족 100% 결정론적 탐지기
    │   │   └── localRoomSolver.ts      # 오프라인 대체공간·시간이동 폴백 솔버
    │   ├── gemini/
    │   │   ├── geminiClient.ts
    │   │   └── roomSyncPipeline.ts     # Stage 1 자연어 신청 파싱 → Stage 2 code_execution 대안 A/B
    │   ├── export/
    │   │   ├── roomSignHwpxBuilder.ts  # 특별실 문 앞 부착용 A4 가로 시간표 .hwpx & 일괄 ZIP (mimetype STORE)
    │   │   ├── roomIcsExporter.ts      # 특별실별 .ics 캘린더
    │   │   └── templates/              # containerXml.ts, contentHpf.ts, headerXml.ts, signSectionXml.ts
    │   └── storage/
    │       └── roomDb.ts               # IndexedDB 공간 마스터 & 학기 고정 시간표
    ├── hooks/
    │   └── useRoomSchedule.ts
    ├── components/
    │   ├── RoomMasterModal.tsx         # 공간별 수용인원·보유장비 편집
    │   ├── ConflictResolutionDrawer.tsx # 대안 A/B 비교 + 부서 협의 문구 복사
    │   └── WeeklyRoomGridBoard.tsx     # 특별실별 주간 드래그 보드 + 실시간 충돌 경고
    └── __tests__/
        ├── roomConflictDetector.test.ts # 반열린구간 [14:00,15:00)/[15:00,16:00) 경계, 장비·정원 위반 테스트
        ├── localRoomSolver.test.ts     # P1 불변성 및 충돌 0건 해 생성 테스트
        └── roomSignHwpxBuilder.test.ts # .hwpx ZIP 구조(mimetype STORE) 및 XML 유효성 테스트
```

---

## 5. 단계별 개발 로드맵 및 검증 체크리스트

```mermaid
flowchart LR
    P1["Phase 1<br/>공간 마스터 · 4계층 CSV &<br/>결정론적 충돌 감지기"] --> P2["Phase 2<br/>오프라인 폴백 솔버 &<br/>Stage 1·2 Gemini 재배정"]
    P2 --> P3["Phase 3<br/>주간 드래그 보드 &<br/>부서 변경 협의 문구"]
    P3 --> P4["Phase 4<br/>문 앞 시간표 .hwpx ZIP &<br/>공간별 .ics 출력"]
    P4 --> P5["Phase 5<br/>Vitest/Playwright 검증 &<br/>배포"]
```

* **자동화 검증 (`npx vitest run` / Playwright)**:
  * `roomConflictDetector`: `13:00~14:00`과 `14:00~15:00`은 비충돌, `13:50~14:30`은 충돌로 정확히 판정하며, P1 정규수업은 대안 생성 후에도 100% 고정 유지됨을 검증.
  * `roomSignHwpxBuilder`: 8개 특별실 일괄 ZIP 내부 모든 `.hwpx`의 `mimetype` 무압축 최우선 배치 검증.
* **수동 실사용 검증**: 10개 특별실 + 120건 예약(의도적 충돌 6건 + 장비 미충족 2건 포함)으로 ① 대안 A/B 적용 후 충돌 0건 달성 여부, ② 한컴 한글에서 특별실 문 앞 부착용 A4 가로 시간표 `.hwpx`가 1장에 선명하게 출력되는지 확인.
