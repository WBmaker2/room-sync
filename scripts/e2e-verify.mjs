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
      const text = buf.toString();
      if (text.includes(String(PORT))) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.stderr.on('data', (buf) => {
      const text = buf.toString();
      if (text.includes(String(PORT))) {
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
    browser = await chromium.launch({
      headless: true,
    });
    const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      pageErrors.push(String(err));
    });

    await page.goto(URL, { waitUntil: 'networkidle' });

    // 1. 초기 상태: 10개 공간, 120건 일정, 총 8건 충돌 탐지 확인
    await page.getByText('실시간 결정론적 충돌 감지: 총 8건 발견').waitFor({ timeout: 5000 });
    await page.getByText('4계층 일정 현황 (120건)').waitFor({ timeout: 5000 });
    console.log('PASS [1] 초기 상태(10개 공간 · 120건 일정 · 충돌 8건) 렌더링 확인');

    // 2. 자동 조정안 생성 드로어 열기 -> 대안 A/B 모두 충돌 0건 & P1 100% 고정 검증
    await page.getByRole('button', { name: '충돌 0건 자동 조정안 생성' }).click();
    await page.getByText('충돌 0건 무충돌 재배정 대안 비교').waitFor({ timeout: 5000 });
    const zeroBadges = await page.getByText('충돌 0건').count();
    if (zeroBadges < 2) {
      throw new Error(`Expected >=2 '충돌 0건' badges in drawer, got ${zeroBadges}`);
    }
    const p1Badges = await page.getByText('P1 100% 고정').count();
    if (p1Badges < 2) {
      throw new Error(`Expected >=2 'P1 100% 고정' badges in drawer, got ${p1Badges}`);
    }
    console.log('PASS [2] 대안 A/B 충돌 0건 및 P1 100% 고정 검증 배지 확인');

    // 3. 대안 A 바로 적용 -> 메인 화면 충돌 0건 달성 배너 확인
    await page.getByRole('button', { name: '대안 A 바로 적용' }).click();
    await page.getByText('전체 10개 특별실 · 120건 일정 충돌 0건 달성').waitFor({ timeout: 5000 });
    console.log('PASS [3] 대안 A 적용 후 충돌 0건 달성 배너 확인');

    // 4. 되돌리기 버튼으로 8건 충돌 원복 확인
    await page.getByRole('button', { name: '되돌리기' }).click();
    await page.getByText('실시간 결정론적 충돌 감지: 총 8건 발견').waitFor({ timeout: 5000 });
    console.log('PASS [4] 되돌리기 기능 동작 확인');

    // 5. 전체 공간 요일 매트릭스 뷰 전환 확인
    await page.getByRole('button', { name: '전체 공간 요일 매트릭스' }).click();
    await page.getByText('수요일 전체 특별실 통합 매트릭스 (10개 공간)').waitFor({ timeout: 5000 });
    console.log('PASS [5] 전체 공간 요일 매트릭스 뷰 전환 확인');

    // 6. 자연어 대관 신청 파싱 모달 (오프라인 파서) 테스트
    await page.getByRole('button', { name: '자연어 파싱' }).click();
    await page.getByRole('button', { name: '예시 메신저 문구 채우기' }).click();
    await page.getByRole('button', { name: '일정 자동 추출' }).click();
    await page.getByText('추출 결과 (3건').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '선택한 3건 시간표에 반영' }).click();
    await page.getByText('4계층 일정 현황 (123건)').waitFor({ timeout: 5000 });
    console.log('PASS [6] Stage 1 자연어 대관 신청 파싱 및 3건 반영 확인');

    // 7. 문 앞 시간표 .hwpx / .ics 미리보기 & 일괄 ZIP 다운로드 확인
    await page.getByRole('button', { name: '문 앞 시간표 .hwpx / .ics' }).click();
    await page.getByText('■ AI정보실 사용 수칙 및 안전 안내').waitFor({ timeout: 5000 });
    const [zipDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '전체 10개 .hwpx 일괄 ZIP' }).click(),
    ]);
    console.log(`PASS [7] 전체 10개 특별실 .hwpx 일괄 ZIP 다운로드 확인 (${zipDownload.suggestedFilename()})`);

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      throw new Error(
        `Runtime errors detected! consoleErrors=${JSON.stringify(consoleErrors)}, pageErrors=${JSON.stringify(pageErrors)}`,
      );
    }
    console.log('PASS [ALL] 콘솔 에러 0건, 페이지 에러 0건, 전체 E2E 시나리오 통과');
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
