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

    // 2. 자동 조정안 드로어 + 대화형 추가 조건 미세조정
    await page.getByRole('button', { name: '충돌 0건 자동 조정안 생성' }).click();
    await page.getByText('충돌 0건 무충돌 재배정 대안 비교').waitFor({ timeout: 5000 });
    await page.getByPlaceholder('예: 배드민턴 동아리는 목요일 말고 금요일로 옮겨줘').fill('방송반은 다목적실로 배정해줘');
    await page.getByRole('button', { name: '조건 반영' }).click();
    await page.getByText('반영된 추가 조건:').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '대안 A 바로 적용' }).click();
    await page.getByText('전체 10개 특별실 · 120건 일정 충돌 0건 달성').waitFor({ timeout: 5000 });
    console.log('PASS [2] 대화형 AI 미세조정 + 대안 A 적용 후 충돌 0건 달성 확인');

    // 3. 우천·미세먼지 실내 전환 시뮬레이터
    await page.getByRole('button', { name: '우천 전환' }).click();
    await page.getByText('우천 · 미세먼지 야외→실내 긴급 전환 시뮬레이터').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '실내 전환안 즉시 적용' }).click();
    console.log('PASS [3] 우천·미세먼지 야외→실내 긴급 전환 적용 확인');

    // 4. 가동률·병목 분석 대시보드
    await page.getByRole('button', { name: '가동률 분석' }).click();
    await page.getByText('전 공간 평균 주간 가동률').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '닫기' }).click();
    console.log('PASS [4] 특별실 가동률·병목 분석 대시보드 렌더링 확인');

    // 5. 컴시간/나이스 CSV 매핑 마법사
    await page.getByRole('button', { name: 'CSV 매핑' }).click();
    await page.getByRole('button', { name: '컴시간알리미(연강 포함) 예시 불러오기' }).click();
    await page.getByText('컴시간알리미(교시 기반) 형식 감지됨').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '변환된 3건 병합 반영' }).click();
    await page.getByText('4계층 일정 현황 (123건)').waitFor({ timeout: 5000 });
    console.log('PASS [5] 컴시간 CSV 매핑 마법사 3건 병합 확인');

    // 6. 교직원 신청·승인함 포털 (대기 건 승인)
    await page.getByRole('button', { name: /신청·승인함/ }).click();
    await page.getByText('교직원 대관 신청 · 승인함 & 실시간 협업 센터').waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '승인 및 시간표 반영' }).first().click();
    await page.getByRole('button', { name: '닫기' }).click();
    await page.getByText('4계층 일정 현황 (124건)').waitFor({ timeout: 5000 });
    console.log('PASS [6] 교직원 신청 승인함 원클릭 승인 및 시간표 반영 확인');

    // 7. 문 앞 시간표 QR 미리보기 + 전체 .hwpx ZIP & 외부개방 허가서 .hwpx 다운로드
    await page.getByRole('button', { name: '문 앞 시간표 .hwpx / .ics' }).click();
    await page.getByAltText('AI정보실 실시간 시간표 QR코드').waitFor({ timeout: 5000 });
    const [zipDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '전체 10개 .hwpx 일괄 ZIP' }).click(),
    ]);
    const [permitDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: '외부개방 허가서·대장 .hwpx 다운로드' }).click(),
    ]);
    console.log(
      `PASS [7] QR 포함 전체 .hwpx ZIP(${zipDownload.suggestedFilename()}) & 외부개방 허가서(${permitDownload.suggestedFilename()}) 다운로드 확인`,
    );

    // 8. QR 읽기 전용 모바일 조회 뷰 확인
    await page.goto(`${URL}?view=readonly&room=ai-lab`, { waitUntil: 'networkidle' });
    await page.getByText('AI정보실 실시간 시간표').waitFor({ timeout: 5000 });
    await page.getByText('QR 조회 모드').waitFor({ timeout: 5000 });
    console.log('PASS [8] QR 스캔 전용 읽기 모드(?view=readonly&room=ai-lab) 확인');

    if (consoleErrors.length > 0 || pageErrors.length > 0) {
      throw new Error(
        `Runtime errors detected! consoleErrors=${JSON.stringify(consoleErrors)}, pageErrors=${JSON.stringify(pageErrors)}`,
      );
    }
    console.log('PASS [ALL] 콘솔 에러 0건, 페이지 에러 0건, Phase A~C 전체 E2E 통과');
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
