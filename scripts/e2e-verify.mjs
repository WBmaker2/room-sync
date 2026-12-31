import { spawn } from 'node:child_process';
import { chromium } from 'playwright-core';

const PORT = 4177;
const URL = `http://127.0.0.1:${PORT}/`;

function startPreviewServer() {
  const proc = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe'],
    env: process.env,
  });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Preview server timeout')), 15000);
    proc.stdout.on('data', (buf) => {
      if (buf.toString().includes(String(PORT))) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.stderr.on('data', (buf) => {
      if (buf.toString().includes(String(PORT))) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Preview server exited early with code ${code}`));
    });
  });
}

async function main() {
  const server = await startPreviewServer();
  let browser;
  const consoleErrors = [];
  const pageErrors = [];

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      acceptDownloads: true,
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
    });

    await page.goto(URL, { waitUntil: 'networkidle' });

    // 1. 초기 상태 확인
    await page.getByText('실시간 결정론적 충돌 감지: 총 8건 발견').waitFor({ timeout: 5000 });
    await page.getByText('4계층 일정 현황 (120건)').waitFor({ timeout: 5000 });
    console.log('PASS [1] 초기 상태(10개 공간 · 120건 일정 · 충돌 8건) 렌더링 확인');

    // 2. 학교급별 시정표(초등학교 40분) 원클릭 전환 확인
    await page.getByRole('button', { name: /고등학교/ }).click();
    await page.getByText('학교급별 시정표(종소리) 설정').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: /초등학교 \(40분 수업\)/ }).click();
    await page.getByRole('button', { name: /시정표 적용/ }).click();
    await page.getByText('09:00~09:40').first().waitFor({ timeout: 5000 });
    console.log('PASS [2] 학교급별 시정표(초등학교 40분 · 09:00~09:40) 즉시 전환 확인');

    // 3. 교사·담당자별 주간표 전환 확인
    await page.getByRole('button', { name: '교사·담당자별 주간표' }).click();
    await page.getByText('선생님 주간 특별실 사용 현황').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '특별실별 주간표' }).click();
    console.log('PASS [3] 교사·담당자별 개인 주간 시간표 뷰 전환 확인');

    // 4. 대화형 AI 미세조정 + 대안 A 적용 -> 충돌 0건 달성 + Undo/Redo 확인
    await page.getByRole('button', { name: '충돌 0건 자동 조정안 생성' }).click();
    await page.getByPlaceholder('예: 배드민턴 동아리는 목요일 말고 금요일로 옮겨줘').fill('방송반은 다목적실로 배정해줘');
    await page.getByRole('button', { name: '조건 반영' }).click();
    await page.getByText('반영된 추가 조건:').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '대안 A 바로 적용' }).click();
    await page.getByText('전체 10개 특별실 · 120건 일정 충돌 0건 달성').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '되돌리기' }).click();
    await page.getByRole('button', { name: '다시 실행' }).click();
    await page.getByText('전체 10개 특별실 · 120건 일정 충돌 0건 달성').waitFor({ timeout: 5000 });
    console.log('PASS [4] 대화형 AI 미세조정 + 대안 A 적용 + Undo/Redo 왕복 확인');

    // 5. Cmd+K 커맨드 팔레트로 학사 블랙아웃(중간고사 주차) 점프 확인
    await page.getByRole('button', { name: /빠른 실행/ }).click();
    await page.getByText('빠른 명령 팔레트 (Cmd / Ctrl + K)').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: /학사 블랙아웃/ }).click();
    await page.getByText('학사 블랙아웃(시험·공휴일) & 시설 공사 통제 관리').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '해당 주차 보기' }).first().click();
    await page.getByText('선택 주차 학사 통제 적용 중:').waitFor({ timeout: 5000 });
    // 대표 주간표로 복귀
    await page.locator('#week-navigator-select').selectOption('__all__');
    console.log('PASS [5] 커맨드 팔레트 + 학사 블랙아웃(중간고사 자동 보류 배너) 확인');

    // 6. 운영 도구 드롭다운 -> 이동식 공유 기자재 + 변경 감사 로그 확인
    await page.getByRole('button', { name: '운영 도구' }).click();
    await page.getByRole('button', { name: /이동식 공유 기자재 관리/ }).click();
    await page.locator('input[value="크롬북 충전카트 (30대입)"]').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '취소' }).click();

    await page.getByRole('button', { name: '운영 도구' }).click();
    await page.getByRole('button', { name: /변경 이력 감사 로그/ }).click();
    await page.getByText('대관 변경 이력 감사 로그 (Audit Trail)').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '닫기' }).click();
    console.log('PASS [6] 슬림 운영 도구 드롭다운 · 이동식 공유 기자재 · 감사 로그 확인');

    // 7. 입력·엑셀 드롭다운 -> 통합 Excel(.xlsx) 다운로드 + 컴시간 예시 병합
    await page.getByRole('button', { name: '입력·엑셀' }).click();
    await page.getByRole('button', { name: /Excel\(.xlsx\) · CSV 매핑/ }).click();
    const [xlsxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '통합 Excel (.xlsx) 다운로드' }).click(),
    ]);
    await page.getByRole('button', { name: '컴시간알리미(연강 포함) 예시 불러오기' }).click();
    await page.getByRole('button', { name: '변환된 3건 병합 반영' }).click();
    await page.getByText('4계층 일정 현황 (123건)').waitFor({ timeout: 5000 });
    console.log(`PASS [7] 통합 Excel(.xlsx) 다운로드(${xlsxDownload.suggestedFilename()}) 및 컴시간 병합 확인`);

    // 8. 교직원 신청·승인함 원클릭 승인 확인
    await page.getByRole('button', { name: /신청·승인함/ }).click();
    await page.getByRole('button', { name: '승인 및 시간표 반영' }).first().click();
    await page.getByRole('button', { name: '닫기' }).click();
    await page.getByText('4계층 일정 현황 (124건)').waitFor({ timeout: 5000 });
    console.log('PASS [8] 교직원 신청 승인함 원클릭 승인 확인');

    // 9. 문 앞 시간표 .hwpx (무서버 실데이터 QR 링크 확인 + ZIP & 외부개방 허가서 다운로드)
    await page.getByRole('button', { name: '문 앞 시간표 .hwpx', exact: true }).click();
    await page.getByAltText('AI정보실 실시간 시간표 QR코드').waitFor({ timeout: 5000 });
    const qrHref = await page.getByRole('link', { name: /QR 링크 열기/ }).getAttribute('href');
    if (!qrHref || !qrHref.includes('#d=')) {
      throw new Error(`Expected serverless compressed QR URL with #d=, got: ${qrHref}`);
    }
    const [zipDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '전체 10개 .hwpx 일괄 ZIP' }).click(),
    ]);
    const [permitDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '외부개방 허가서·대장 .hwpx 다운로드' }).click(),
    ]);
    console.log(
      `PASS [9] 무서버 압축 QR URL 생성 + .hwpx ZIP(${zipDownload.suggestedFilename()}) & 외부허가서(${permitDownload.suggestedFilename()}) 다운로드 확인`,
    );

    // 10. 새 시크릿 컨텍스트(빈 IndexedDB)에서 무서버 압축 QR URL(#d=...) 열기 -> 실데이터 렌더링 확인!
    const freshContext = await browser.newContext({ viewport: { width: 412, height: 915 } });
    const mobilePage = await freshContext.newPage();
    mobilePage.on('pageerror', (err) => pageErrors.push(String(err)));
    await mobilePage.goto(qrHref, { waitUntil: 'networkidle' });
    await mobilePage.getByText('무서버 QR 스냅샷').waitFor({ timeout: 5000 });
    await mobilePage.getByText('AI정보실 실시간 시간표').waitFor({ timeout: 5000 });
    await mobilePage.getByText('09:00~09:40').first().waitFor({ timeout: 5000 });
    await freshContext.close();
    console.log('PASS [10] 빈 브라우저(무서버)에서 압축 QR URL(#d=...) 초등 40분 실제 시간표 복원 렌더링 확인');

    // 11. Gemini API 키 설정 모달: 발급 링크 및 연결 테스트 버튼 검증
    await page.getByRole('button', { name: '닫기' }).click();
    await page.getByRole('button', { name: '오프라인', exact: true }).click();
    await page.getByText('Google AI Studio API 키 설정 (BYOK)').waitFor({ timeout: 5000 });
    const issueLinkHref = await page.getByRole('link', { name: /API 키 발급받기/ }).getAttribute('href');
    if (issueLinkHref !== 'https://aistudio.google.com/apikey') {
      throw new Error(`Expected Gemini API key link https://aistudio.google.com/apikey, got: ${issueLinkHref}`);
    }
    const testBtn = page.getByRole('button', { name: '연결 테스트' });
    if (!(await testBtn.isDisabled())) {
      throw new Error('Expected 연결 테스트 button to be disabled when input is empty');
    }
    await page.locator('#gemini-api-key-input').fill('AIza-short-key');
    await testBtn.click();
    await page.getByText(/형식이 너무 짧습니다/).waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '취소' }).click();
    console.log('PASS [11] Gemini API 키 설정 모달(발급 링크 · 연결 테스트 버튼 · 검증 피드백) 확인');

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      throw new Error(
        `Runtime errors detected! consoleErrors=${JSON.stringify(consoleErrors)}, pageErrors=${JSON.stringify(pageErrors)}`,
      );
    }
    console.log('PASS [ALL] 콘솔 에러 0건, 페이지 에러 0건, RoomSync v3.0 전체 11단계 E2E 통과');
  } finally {
    if (browser) {
      await browser.close();
    }
    server.kill('SIGTERM');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
