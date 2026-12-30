import {
  AcademicBlockout,
  BELL_SCHEDULE_PRESETS,
  BookingItem,
  BookingRequest,
  DayOfWeek,
  NoiseLevel,
  PriorityLevel,
  RoomSpec,
  SemesterMeta,
  SharedResource,
} from '../types/roomSync';

export const DEFAULT_SEMESTER_META: SemesterMeta = {
  schoolName: '한빛중학교',
  semesterLabel: '2026-2학기',
  semesterStartDate: '2026-08-31',
  semesterEndDate: '2026-12-24',
  schoolLevel: 'high',
  timeSlots: BELL_SCHEDULE_PRESETS.high.slots,
};

export const SAMPLE_SHARED_RESOURCES: SharedResource[] = [
  {
    id: 'res-chromebook',
    name: '크롬북 충전카트 (30대입)',
    totalUnits: 2,
    managerDept: '미래정보부',
    notes: '본관 3층 교무실 옆 보관 · 사용 후 전원 플러그 연결',
  },
  {
    id: 'res-wireless-amp',
    name: '이동식 대형 앰프·무선마이크 세트',
    totalUnits: 2,
    managerDept: '교무기획부',
    notes: '방송실 대여 대장 작성 필수',
  },
  {
    id: 'res-vr-kit',
    name: 'VR/AR 체험 헤드셋 키트 (15대)',
    totalUnits: 1,
    managerDept: '미래정보부',
    notes: '렌즈 소독 티슈 동봉',
  },
  {
    id: 'res-portable-beam',
    name: '이동식 고광도 빔프로젝터',
    totalUnits: 1,
    managerDept: '교육연구부',
    notes: 'HDMI·USB-C 어댑터 포함',
  },
];

export const SAMPLE_BLOCKOUTS: AcademicBlockout[] = [
  {
    id: 'blk-midterm',
    title: '2학기 중간고사 기간',
    type: 'exam',
    startDate: '2026-10-12',
    endDate: '2026-10-15',
    roomIds: 'all',
    blockedPriorities: [3, 4],
    notes: '고사 기간 중 전 공간 방과후·동아리·외부개방 일괄 보류',
  },
  {
    id: 'blk-av-maint',
    title: '시청각실 음향 콘솔 교체 공사',
    type: 'maintenance',
    startDate: '2026-09-21',
    endDate: '2026-09-23',
    roomIds: ['av-hall'],
    blockedPriorities: [1, 2, 3, 4],
    notes: '공사 기간 중 시청각실 전체 출입 통제 · 다목적실 대체 권장',
  },
  {
    id: 'blk-holiday',
    title: '개천절 대체공휴일',
    type: 'holiday',
    startDate: '2026-10-05',
    endDate: '2026-10-05',
    roomIds: 'all',
    blockedPriorities: [1, 2, 3],
    notes: '법정 공휴일 교내 일정 휴무 (사전 허가 외부개방 제외)',
  },
];

export const SAMPLE_ROOMS: RoomSpec[] = [
  {
    id: 'ai-lab',
    name: 'AI정보실',
    location: '본관 3층 301호',
    category: 'special',
    maxCapacity: 36,
    equipment: ['빔프로젝터', '전자칠판', 'PC실습', '음향·마이크', '냉난방'],
    managerName: '김서준',
    managerDept: '미래정보부',
    contactExt: '내선 301',
    allowExternalOpen: false,
    turnaroundBufferMin: 5,
    noiseZone: 'main-3f',
    isQuietRoom: false,
    hourlyFeeWon: 0,
    usageRules: [
      '수업 종료 후 PC 전원 종료 및 마우스·키보드 정돈 필수',
      '음식물 및 음료 반입 절대 금지 (장비 손상 예방)',
      '퇴실 시 냉난방기·빔프로젝터 전원 차단 및 출입문 시건 확인',
    ],
  },
  {
    id: 'sci-1',
    name: '과학실1',
    location: '과학관 2층 201호',
    category: 'special',
    maxCapacity: 36,
    equipment: ['빔프로젝터', '실험대', '냉난방'],
    managerName: '이현아',
    managerDept: '자연과학부',
    contactExt: '내선 201',
    allowExternalOpen: false,
    turnaroundBufferMin: 10,
    noiseZone: 'science-2f',
    isQuietRoom: false,
    hourlyFeeWon: 0,
    usageRules: [
      '실험 전 보안경 착용 및 안전 수칙 지도 필수',
      '실험 폐수·시약은 지정 폐수통에 분리 배출',
      '가스밸브·수도꼭지 잠금 확인 후 퇴실',
    ],
  },
  {
    id: 'sci-2',
    name: '과학실2',
    location: '과학관 2층 202호',
    category: 'special',
    maxCapacity: 36,
    equipment: ['빔프로젝터', '전자칠판', '실험대', '냉난방'],
    managerName: '박도윤',
    managerDept: '자연과학부',
    contactExt: '내선 202',
    allowExternalOpen: false,
    turnaroundBufferMin: 10,
    noiseZone: 'science-2f',
    isQuietRoom: false,
    hourlyFeeWon: 0,
    usageRules: [
      '전자칠판 및 센서 실험기구 사용 후 충전 거치대 반납',
      '실험대 정리 및 환기팬 가동 후 퇴실',
      '안전사고 발생 시 즉시 과학부 및 보건실 연락',
    ],
  },
  {
    id: 'av-hall',
    name: '시청각실',
    location: '본관 4층 401호',
    category: 'hall',
    maxCapacity: 120,
    equipment: ['빔프로젝터', '음향·마이크', '무대조명', '화상회의', '냉난방'],
    managerName: '정유진',
    managerDept: '교무기획부',
    contactExt: '내선 401',
    allowExternalOpen: true,
    turnaroundBufferMin: 10,
    noiseZone: 'main-4f',
    isQuietRoom: false,
    hourlyFeeWon: 35000,
    usageRules: [
      '무선 마이크 사용 후 충전기 거치 및 음향 콘솔 메인 전원 OFF',
      '외부 강사 노트북 연결(HDMI/USB-C)은 행사 15분 전 사전 점검',
      '퇴실 시 좌석 정리 및 비상구 통로 장애물 제거 확인',
    ],
  },
  {
    id: 'music-room',
    name: '음악실',
    location: '예체능관 2층 205호',
    category: 'special',
    maxCapacity: 45,
    equipment: ['빔프로젝터', '피아노', '음향·마이크', '냉난방'],
    managerName: '최지민',
    managerDept: '예술체육부',
    contactExt: '내선 205',
    allowExternalOpen: false,
    turnaroundBufferMin: 5,
    noiseZone: 'annex-arts',
    isQuietRoom: false,
    hourlyFeeWon: 0,
    usageRules: [
      '그랜드피아노 덮개 닫기 및 악기 위 물건 적치 금지',
      '타악기·리코더·보면대는 사용 후 교구장 원위치 정돈',
      '방음문 완전 밀폐 및 냉난방 전원 차단 확인',
    ],
  },
  {
    id: 'art-room',
    name: '미술실',
    location: '예체능관 3층 305호',
    category: 'special',
    maxCapacity: 40,
    equipment: ['빔프로젝터', '미술작업대', '냉난방'],
    managerName: '한소율',
    managerDept: '예술체육부',
    contactExt: '내선 305',
    allowExternalOpen: false,
    turnaroundBufferMin: 10,
    noiseZone: 'annex-arts',
    isQuietRoom: false,
    hourlyFeeWon: 0,
    usageRules: [
      '물감·아크릴 세척 시 개수대 거름망 확인 및 주변 정리',
      '칼·조각도 등 날카로운 공구는 교사 확인 후 수량 반납',
      '건조대 작품은 학반·이름 라벨 부착 후 보관',
    ],
  },
  {
    id: 'gym',
    name: '강당(체육관)',
    location: '한빛관 1층',
    category: 'hall',
    maxCapacity: 450,
    equipment: ['빔프로젝터', '음향·마이크', '체육시설', '무대조명', '냉난방'],
    managerName: '오민석',
    managerDept: '예술체육부',
    contactExt: '내선 501',
    allowExternalOpen: true,
    turnaroundBufferMin: 15,
    noiseZone: 'gym-zone',
    isQuietRoom: false,
    hourlyFeeWon: 45000,
    usageRules: [
      '실내 전용 운동화 착용 필수 (외부 신발·구두 출입 엄금)',
      '체육 교구 및 방송 장비 사용 후 관리 교사 확인 및 원위치',
      '야간 외부 개방 시 행정실 보안 출입 대장 작성 및 소등 철저',
    ],
  },
  {
    id: 'playground',
    name: '운동장',
    location: '야외 중앙운동장',
    category: 'outdoor',
    maxCapacity: 600,
    equipment: ['체육시설', '음향·마이크'],
    managerName: '오민석',
    managerDept: '예술체육부',
    contactExt: '내선 501',
    allowExternalOpen: true,
    turnaroundBufferMin: 0,
    noiseZone: 'outdoor',
    isQuietRoom: false,
    weatherFallbackRoomIds: ['gym', 'multi-room', 'av-hall'],
    hourlyFeeWon: 25000,
    usageRules: [
      '미세먼지 나쁨·우천·폭염 특보 시 실내 대체 공간(강당) 전환',
      '골대 매달리기 금지 및 사용 후 체육 용품 창고 반납',
      '지역사회 개방 시 교내 건물 출입 금지 및 쓰레기 되가져가기',
    ],
  },
  {
    id: 'multi-room',
    name: '다목적실',
    location: '본관 2층 208호',
    category: 'multipurpose',
    maxCapacity: 90,
    equipment: ['빔프로젝터', '전자칠판', '음향·마이크', '화상회의', '냉난방'],
    managerName: '강태현',
    managerDept: '교육연구부',
    contactExt: '내선 208',
    allowExternalOpen: true,
    turnaroundBufferMin: 10,
    noiseZone: 'main-2f',
    isQuietRoom: false,
    hourlyFeeWon: 30000,
    usageRules: [
      '접이식 책상·의자 재배치 후 기본 대형(강의식) 원상 복구',
      '전자칠판·화상회의 카메라 전원 종료 확인',
      '외부 대관 시 행정실 허가증 제시 및 안전 동선 준수',
    ],
  },
  {
    id: 'lib-seminar',
    name: '도서관 세미나실',
    location: '별관 1층 글마루도서관',
    category: 'multipurpose',
    maxCapacity: 48,
    equipment: ['빔프로젝터', '전자칠판', 'PC실습', '화상회의', '냉난방'],
    managerName: '윤서연',
    managerDept: '도서정보부',
    contactExt: '내선 108',
    allowExternalOpen: true,
    turnaroundBufferMin: 5,
    noiseZone: 'annex-arts',
    isQuietRoom: true,
    hourlyFeeWon: 20000,
    usageRules: [
      '도서관 인접 구역이므로 과도한 소음 자제 및 출입문 정숙 개폐',
      '크롬북·노트북 충전함 반납 및 HDMI 케이블 정돈',
      '퇴실 시 도서관 사서 교사에게 종료 확인 서명',
    ],
  },
];

// 교시별 표준 시각 매핑
const P = {
  p1: [540, 590],
  p2: [600, 650],
  p3: [660, 710],
  p4: [720, 770],
  p5: [820, 870],
  p6: [880, 930],
  p7: [940, 990],
  af1: [990, 1050],
  af2: [1050, 1110],
  ev1: [1110, 1230],
} as const;

type SlotKey = keyof typeof P;

function makeBooking(
  id: string,
  roomId: string,
  day: DayOfWeek,
  slot: SlotKey,
  title: string,
  department: string,
  requester: string,
  priority: PriorityLevel,
  attendees: number,
  requiredEquipment: string[],
  notes?: string,
  noiseLevel?: NoiseLevel,
): BookingItem {
  const [startMin, endMin] = P[slot];
  return {
    id,
    roomId,
    day,
    startMin,
    endMin,
    title,
    department,
    requester,
    priority,
    locked: priority === 1,
    attendees,
    requiredEquipment,
    notes,
    recurrence: 'weekly',
    noiseLevel: noiseLevel ?? (roomId === 'music-room' ? 'loud' : 'normal'),
  };
}

/**
 * 10개 특별실 · 120건 예약 표준 샘플 데이터
 * - P1 정규수업(고정): 76건
 * - P2 학사행사: 10건
 * - P3 방과후·늘봄·동아리: 26건
 * - P4 외부개방: 8건
 * - 의도적 시간 겹침 충돌 6건 + 의도적 장비/정원 위반 2건 = 총 8건 치명 충돌 포함
 *   (모든 충돌은 P1 불변성을 유지하며 대안 A/B 모두 충돌 0건 해소 가능)
 */
export function createSampleBookings(): BookingItem[] {
  const items: BookingItem[] = [];
  let seq = 1;
  const push = (
    roomId: string,
    day: DayOfWeek,
    slot: SlotKey,
    title: string,
    department: string,
    requester: string,
    priority: PriorityLevel,
    attendees: number,
    requiredEquipment: string[],
    notes?: string,
    noiseLevel?: NoiseLevel,
  ) => {
    items.push(
      makeBooking(
        `bk-${String(seq++).padStart(3, '0')}`,
        roomId,
        day,
        slot,
        title,
        department,
        requester,
        priority,
        attendees,
        requiredEquipment,
        notes,
        noiseLevel,
      ),
    );
  };

  // 1. P1 정규수업 (절대 고정, 76건)
  const aiSlots: Array<[DayOfWeek, SlotKey, string]> = [
    ['mon', 'p1', '1-1 정보(파이썬 기초)'],
    ['mon', 'p2', '1-2 정보(파이썬 기초)'],
    ['mon', 'p4', '2-1 정보(데이터분석)'],
    ['tue', 'p1', '1-3 정보(알고리즘)'],
    ['tue', 'p3', '2-2 정보(AI실습)'],
    ['tue', 'p5', '3-1 정보(머신러닝)'],
    ['wed', 'p2', '1-4 정보(블록코딩)'],
    ['wed', 'p4', '2-3 정보(데이터시각화)'],
    ['thu', 'p1', '3-2 정보(웹개발)'],
    ['thu', 'p3', '1-5 정보(알고리즘)'],
    ['fri', 'p2', '2-4 정보(AI실습)'],
    ['fri', 'p5', '3-3 정보(프로젝트)'],
  ];
  for (const [d, s, t] of aiSlots) {
    push('ai-lab', d, s, t, '미래정보부', '김서준', 1, 28, ['PC실습', '빔프로젝터']);
  }

  const sci1Slots: Array<[DayOfWeek, SlotKey, string]> = [
    ['mon', 'p2', '1-1 과학실험(밀도)'],
    ['mon', 'p5', '2-1 화학실험(산염기)'],
    ['tue', 'p2', '1-2 과학실험(밀도)'],
    ['tue', 'p4', '3-1 물리실험(전기회로)'],
    ['wed', 'p1', '2-2 화학실험(앙금생성)'],
    ['wed', 'p5', '1-3 과학실험(기체부피)'],
    ['thu', 'p2', '3-2 물리실험(역학)'],
    ['thu', 'p4', '2-3 화학실험(산염기)'],
    ['fri', 'p1', '1-4 과학실험(현미경)'],
    ['fri', 'p3', '3-3 생명과학실험'],
    ['fri', 'p6', '2-4 화학실험(반응속도)'],
  ];
  for (const [d, s, t] of sci1Slots) {
    push('sci-1', d, s, t, '자연과학부', '이현아', 1, 29, ['실험대', '빔프로젝터']);
  }

  const sci2Slots: Array<[DayOfWeek, SlotKey, string]> = [
    ['mon', 'p1', '2-4 생명과학(세포관찰)'],
    ['mon', 'p3', '3-2 지구과학(천체)'],
    ['tue', 'p1', '2-5 물리(광학실험)'],
    ['tue', 'p6', '1-5 과학탐구실험'],
    ['wed', 'p2', '3-1 화학(중화적정)'],
    ['wed', 'p4', '2-1 생명과학(효소)'],
    ['thu', 'p1', '1-1 과학탐구(센서)'],
    ['thu', 'p5', '3-4 물리(전자기)'],
    ['fri', 'p2', '2-2 지구과학(기상)'],
    ['fri', 'p4', '1-2 과학탐구실험'],
  ];
  for (const [d, s, t] of sci2Slots) {
    push('sci-2', d, s, t, '자연과학부', '박도윤', 1, 28, ['실험대', '전자칠판']);
  }

  const musicSlots: Array<[DayOfWeek, SlotKey, string]> = [
    ['mon', 'p2', '1-3 음악(가창실기)'],
    ['mon', 'p4', '2-2 음악(기악합주)'],
    ['tue', 'p2', '1-4 음악(리코더)'],
    ['tue', 'p5', '3-2 음악(창작수업)'],
    ['wed', 'p1', '2-1 음악(국악장단)'],
    ['wed', 'p3', '1-1 음악(가창실기)'],
    ['thu', 'p2', '3-1 음악(뮤지컬감상)'],
    ['thu', 'p4', '2-3 음악(합창수업)'],
    ['fri', 'p3', '1-2 음악(기악합주)'],
    ['fri', 'p6', '2-4 음악(실기평가)'],
  ];
  for (const [d, s, t] of musicSlots) {
    push('music-room', d, s, t, '예술체육부', '최지민', 1, 30, ['피아노'], undefined, 'loud');
  }

  const artSlots: Array<[DayOfWeek, SlotKey, string]> = [
    ['mon', 'p1', '1-5 미술(수채화)'],
    ['mon', 'p3', '2-3 미술(조소실습)'],
    ['tue', 'p3', '1-1 미술(디자인)'],
    ['tue', 'p5', '3-3 미술(판화실습)'],
    ['wed', 'p2', '2-4 미술(한국화)'],
    ['wed', 'p5', '1-2 미술(소묘기초)'],
    ['thu', 'p1', '3-4 미술(캘리그라피)'],
    ['thu', 'p3', '2-5 미술(포스터)'],
    ['fri', 'p1', '1-3 미술(수채화)'],
    ['fri', 'p4', '3-1 미술(포트폴리오)'],
  ];
  for (const [d, s, t] of artSlots) {
    push('art-room', d, s, t, '예술체육부', '한소율', 1, 30, ['미술작업대']);
  }

  const gymSlots: Array<[DayOfWeek, SlotKey, string]> = [
    ['mon', 'p1', '2-1 체육(배드민턴)'],
    ['mon', 'p3', '1-4 체육(배구기초)'],
    ['tue', 'p2', '3-1 체육(농구실기)'],
    ['tue', 'p4', '2-2 체육(배드민턴)'],
    ['wed', 'p1', '1-2 체육(매트운동)'],
    ['wed', 'p3', '3-2 체육(농구실기)'],
    ['thu', 'p2', '2-3 체육(배구)'],
    ['thu', 'p5', '1-5 체육(피구리그)'],
    ['fri', 'p2', '3-3 체육(배드민턴)'],
    ['fri', 'p5', '2-4 체육(체력측정)'],
  ];
  for (const [d, s, t] of gymSlots) {
    push('gym', d, s, t, '예술체육부', '오민석', 1, 32, ['체육시설'], undefined, 'loud');
  }

  const fieldSlots: Array<[DayOfWeek, SlotKey, string]> = [
    ['mon', 'p2', '3-1 체육(축구전술)'],
    ['mon', 'p5', '1-1 체육(육상단거리)'],
    ['tue', 'p1', '2-4 체육(티볼)'],
    ['tue', 'p3', '3-4 체육(축구)'],
    ['wed', 'p2', '1-3 체육(계주)'],
    ['thu', 'p1', '2-5 체육(티볼)'],
    ['thu', 'p4', '3-3 체육(육상)'],
    ['fri', 'p3', '1-4 체육(축구기초)'],
  ];
  for (const [d, s, t] of fieldSlots) {
    push('playground', d, s, t, '예술체육부', '오민석', 1, 32, ['체육시설'], undefined, 'loud');
  }

  push('av-hall', 'mon', 'p3', '3학년 합동 역사특강', '사회과', '신동우', 1, 85, ['빔프로젝터', '음향·마이크']);
  push('av-hall', 'thu', 'p3', '2학년 영어연극 합동수업', '영어과', '임수빈', 1, 65, ['빔프로젝터', '음향·마이크']);
  push('lib-seminar', 'mon', 'p4', '1-2 국어 독서토론수업', '국어과', '윤서연', 1, 28, ['전자칠판'], undefined, 'quiet');
  push('lib-seminar', 'wed', 'p3', '2-1 사회 프로젝트발표', '사회과', '신동우', 1, 30, ['빔프로젝터'], undefined, 'quiet');
  push('lib-seminar', 'fri', 'p1', '3-2 국어 미디어리터러시', '국어과', '윤서연', 1, 28, ['PC실습', '전자칠판'], undefined, 'quiet');

  // 2. P2 학사행사·공식시험 (10건)
  push('av-hall', 'wed', 'p6', '3학년 고입 진로진학 특강', '진로진학부', '정유진', 2, 110, ['빔프로젝터', '음향·마이크'], '외부 입학사정관 초청');
  push('gym', 'thu', 'af1', '2학기 학부모총회 무대 리허설', '교무기획부', '정유진', 2, 140, ['음향·마이크', '무대조명'], '총회 전일 리허설');
  push('multi-room', 'mon', 'p6', '교직원 AI에듀테크 연수', '교육연구부', '강태현', 2, 65, ['빔프로젝터', '음향·마이크']);
  push('av-hall', 'fri', 'p4', '학교폭력 예방교육(1학년)', '학생생활부', '조민재', 2, 115, ['빔프로젝터', '음향·마이크']);
  push('gym', 'wed', 'p5', '전교 학생자치 대의원회', '학생자치부', '조민재', 2, 180, ['음향·마이크']);
  push('multi-room', 'thu', 'p2', '수업나눔 공개수업 협의회', '교육연구부', '강태현', 2, 42, ['빔프로젝터', '화상회의']);
  push('playground', 'fri', 'p6', '전교생 지진·화재 대피훈련', '안전생활부', '조민재', 2, 520, ['음향·마이크'], undefined, 'loud');
  push('lib-seminar', 'tue', 'p4', '영재학급 선발 구술면접', '자연과학부', '이현아', 2, 32, ['전자칠판'], undefined, 'quiet');
  push('multi-room', 'fri', 'p5', '학교운영위원회 정기회의', '행정실', '송미경', 2, 24, ['화상회의', '빔프로젝터']);
  // [의도적 위반 #7: 정원 초과]
  push('lib-seminar', 'tue', 'p6', '2학년 진로체험 사전설명회', '진로진학부', '정유진', 2, 75, ['빔프로젝터', '전자칠판'], '예상 인원 75명 증가로 공간 검토 필요');

  // 3. P3 방과후·늘봄·창체 동아리 (25건)
  push('ai-lab', 'mon', 'af1', '방과후 파이썬 코딩반', '방과후교육부', '김서준', 3, 24, ['PC실습', '빔프로젝터']);
  push('ai-lab', 'wed', 'af1', '늘봄 AI창의융합 교실', '늘봄지원실', '김서준', 3, 22, ['PC실습']);
  push('ai-lab', 'thu', 'af1', '방과후 정보올림피아드반', '방과후교육부', '김서준', 3, 20, ['PC실습']);
  push('ai-lab', 'fri', 'af1', '코딩 자율동아리(알고리즘)', '창체동아리부', '김서준', 3, 24, ['PC실습']);
  push('sci-1', 'mon', 'af1', '방과후 생명과학 탐구반', '방과후교육부', '이현아', 3, 20, ['실험대']);
  push('sci-1', 'wed', 'af1', '과학발명 동아리', '창체동아리부', '이현아', 3, 18, ['실험대']);
  push('sci-2', 'tue', 'af1', '방과후 물리실험 심화반', '방과후교육부', '박도윤', 3, 18, ['실험대']);
  push('sci-2', 'thu', 'af1', '환경생태 탐구 동아리', '창체동아리부', '박도윤', 3, 22, ['실험대', '빔프로젝터']);
  push('music-room', 'mon', 'af1', '방과후 오케스트라 현악반', '방과후교육부', '최지민', 3, 26, ['피아노'], undefined, 'loud');
  push('music-room', 'wed', 'af1', '밴드·보컬 동아리', '창체동아리부', '최지민', 3, 18, ['음향·마이크', '피아노'], undefined, 'loud');
  push('art-room', 'tue', 'af1', '방과후 웹툰·일러스트반', '방과후교육부', '한소율', 3, 24, ['미술작업대', '빔프로젝터']);
  push('art-room', 'fri', 'af1', '도예·공예 창체동아리', '창체동아리부', '한소율', 3, 22, ['미술작업대']);
  push('gym', 'mon', 'af1', '학교스포츠클럽 농구부', '예술체육부', '오민석', 3, 30, ['체육시설'], undefined, 'loud');
  push('gym', 'tue', 'af1', '학교스포츠클럽 배구부', '예술체육부', '오민석', 3, 28, ['체육시설'], undefined, 'loud');
  push('playground', 'tue', 'af1', '방과후 유소년 축구반', '방과후교육부', '오민석', 3, 34, ['체육시설'], undefined, 'loud');
  push('playground', 'thu', 'af1', '육상부 방과후 훈련', '예술체육부', '오민석', 3, 24, ['체육시설'], undefined, 'loud');
  push('multi-room', 'tue', 'af2', '늘봄 보드게임·토론교실', '늘봄지원실', '강태현', 3, 28, ['빔프로젝터']);
  push('multi-room', 'wed', 'af2', '영어토론(디베이트) 동아리', '창체동아리부', '임수빈', 3, 26, ['빔프로젝터', '음향·마이크']);
  push('lib-seminar', 'thu', 'af2', '독서인문 동아리(책마루)', '도서정보부', '윤서연', 3, 24, ['빔프로젝터'], undefined, 'quiet');

  // [의도적 충돌 #1~#5 + 장비 위반 #8]
  push('av-hall', 'wed', 'p6', '방송반(HBS) 영상편집·음향 워크숍', '창체동아리부', '장하늘', 3, 32, ['빔프로젝터', '음향·마이크'], '정규 동아리 시간 시청각실 중복 신청');
  push('ai-lab', 'tue', 'p5', 'AI로봇 자율탐구 동아리', '창체동아리부', '김서준', 3, 20, ['PC실습', '빔프로젝터'], '정규수업과 시간 겹침 발생');
  push('gym', 'thu', 'af1', '방과후 배드민턴 동아리', '방과후교육부', '오민석', 3, 26, ['체육시설'], '학부모총회 리허설과 중복', 'loud');
  push('music-room', 'fri', 'p6', '교내 합창동아리 정기연습', '창체동아리부', '최지민', 3, 28, ['피아노'], '2-4 실기평가와 중복', 'loud');
  push('multi-room', 'mon', 'af2', '늘봄 창의미디어 교실', '늘봄지원실', '강태현', 3, 30, ['빔프로젝터', '음향·마이크']);
  push('art-room', 'thu', 'p6', '디지털 일러스트·PC드로잉 동아리', '창체동아리부', '한소율', 3, 24, ['PC실습', '빔프로젝터'], '미술실에 PC실습 장비 없음');

  // 4. P4 외부 기관·지역사회 개방 (8건 + 수 야간 P3 1건)
  push('gym', 'mon', 'ev1', '지역생활체육 배드민턴 클럽', '행정실(외부개방)', '송미경', 4, 48, ['체육시설'], undefined, 'loud');
  push('gym', 'tue', 'ev1', '한빛동 주민 탁구동호회', '행정실(외부개방)', '송미경', 4, 36, ['체육시설']);
  push('gym', 'thu', 'ev1', '지역생활체육 농구동호회', '행정실(외부개방)', '송미경', 4, 40, ['체육시설'], undefined, 'loud');
  push('playground', 'sat', 'p1', '지역 유소년 축구교실 개방', '행정실(외부개방)', '송미경', 4, 60, ['체육시설'], undefined, 'loud');
  push('playground', 'sat', 'p3', '구청 생활체육 조기축구회', '행정실(외부개방)', '송미경', 4, 45, ['체육시설'], undefined, 'loud');
  push('av-hall', 'sat', 'p2', '지역 학부모 평생교육 특강', '행정실(외부개방)', '송미경', 4, 95, ['빔프로젝터', '음향·마이크']);
  push('multi-room', 'mon', 'af2', '지역주민 디지털 문해교실', '행정실(외부개방)', '송미경', 4, 35, ['빔프로젝터', '음향·마이크']);
  push('gym', 'wed', 'ev1', '학교스포츠클럽 대회전 야간훈련', '예술체육부', '오민석', 3, 28, ['체육시설'], '시대회 대비 특별훈련', 'loud');
  push('gym', 'wed', 'ev1', '한빛구 배드민턴 연합회 개방', '행정실(외부개방)', '송미경', 4, 42, ['체육시설'], '정기 야간 개방', 'loud');

  return items;
}

/**
 * Phase C: 교직원 대관 신청 승인함 초기 샘플 요청 2건
 */
export function createSampleRequests(): BookingRequest[] {
  return [
    {
      id: 'req-001',
      status: 'pending',
      submittedAt: '2026-09-02T09:15:00+09:00',
      purpose: '2학년 독서·토론 연합 프로젝트 발표회 (외부 작가 초청)',
      booking: {
        roomId: 'multi-room',
        day: 'thu',
        startMin: 880, // 6교시 14:40
        endMin: 990,   // 7교시 16:30 (2교시 연강)
        title: '2학년 작가와의 만남(연강)',
        department: '도서정보부',
        requester: '윤서연',
        priority: 2,
        attendees: 70,
        requiredEquipment: ['빔프로젝터', '음향·마이크'],
        recurrence: 'single_date',
        specificDate: '2026-09-10',
        notes: '6~7교시 2시간 연강 진행',
      },
    },
    {
      id: 'req-002',
      status: 'pending',
      submittedAt: '2026-09-02T11:40:00+09:00',
      purpose: '금요일 방과후 AI 영상편집 특강(희망 인원 26명)',
      booking: {
        roomId: 'lib-seminar',
        day: 'fri',
        startMin: 990,
        endMin: 1050,
        title: '방과후 생성형AI 영상제작반',
        department: '미래정보부',
        requester: '김서준',
        priority: 3,
        attendees: 26,
        requiredEquipment: ['PC실습', '빔프로젝터'],
        recurrence: 'weekly',
      },
    },
  ];
}
