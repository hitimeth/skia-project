import { ref, computed, watch, nextTick, onMounted } from 'vue';
import axios from 'axios';

export function useDeckBuild({
  gridRows = 8,
  gridCols = 6,
  boardCategory = 'celestial',
  fallbackBoardCategory = 'nightmare',
  maxTeamMembers = 15,
  initialSkillClass = '액티브공격',
  prefetchCommonCodes = false,
  cardWidth = 36,
  cardHeight = 36
} = {}) {
  const isAdmin = ref(true);
  const BASE_URL = import.meta.env.VITE_API_URL;
  const isPoolCollapsed = ref(false);
  const selectedBoardDeck = ref(null);
  const boardDecks = ref([]);

  const isDeepOrCelestial =
    boardCategory === 'celestial' ||
    boardCategory === 'deep_nightmare' ||
    boardCategory === 'nightmare';

  const defaultSkillClass = isDeepOrCelestial ? '액티브공격' : (initialSkillClass || '액티브공격');

  const selectedSkillClass = ref(defaultSkillClass);
  const arenaRefs = ref({});
  const setArenaRef = (el, teamNo) => { if (el) arenaRefs.value[teamNo] = el; };
  const draggingChar = ref(null);
  const draggingFromTeam = ref(null);
  const rawHeroList = ref([]);
  const buffHeroPool = ref([]);

  // 오른쪽 영웅 보관함 필터 상태: 'ALL', 'HIGH_LOAD', 'LEGEND+', 'LEGEND' 또는 해시태그 키('CRIT_RES' 등)
  const heroPoolFilter = ref('LEGEND+');
  const effectTargetFilter = ref('TGT02'); // 'TGT02': 아군(기본), 'TGT01': 자신
  const heroSearchKeyword = ref('');

  const selectEffectTarget = (targetCode) => {
    effectTargetFilter.value = targetCode;
    // 현재 등급 탭이거나 대상 구분이 없는 디버프/타격수 탭이면 '#치확&저항'으로 자동 전환
    if (!isEffectTagMode.value || heroPoolFilter.value === 'DEBUFF' || heroPoolFilter.value === 'HIT_COUNT') {
      heroPoolFilter.value = 'CRIT_RES';
    }
  };
  const teams = ref({ 1: [], 2: [], 3: [], '1_reverse': [] });
  const commonCodes = ref([]);
  const selectedHeroName = ref(null);

  const isMounted = ref(false);
  const draggingCameraTeam = ref(null);
  const localCameraGridPositions = ref({});
  const cameraPositions = ref({});
// =========================================================================
  // 🏷️ 코드 기반 해시태그(8종) 명확한 분류 헬퍼
  // =========================================================================
  const STB_CRIT_RES_CODES = new Set(['STB07', 'STB09', 'STB10', 'STB17', 'STB13', 'STB18', 'STB19', 'STB11']);
  const STB_DAMAGE_CODES = new Set(['STB08', 'STB22', 'STB16', 'STB21', 'STB12', 'STB24', 'STB20', 'STB14']);

  const classifyEffectTag = (effectCode, shortName = '', fullName = '') => {
    const code = String(effectCode || '').trim().toUpperCase();
    const text = `${shortName} ${fullName}`.trim();

    if (code.startsWith('HIT_')) return 'HIT_COUNT'; // #타격수
    if (code.startsWith('DGB')) return 'DMG_DEALT'; // #피해량
    if (code.startsWith('CCC') || code.startsWith('SYG')) return 'CC_SYNERGY'; // #CC&시너지
    if (code.startsWith('DOT')) return 'DAMAGE'; // #피해
    if (code.startsWith('SDB')) return 'DEBUFF'; // #디버프
    if (code.startsWith('UTC')) return 'UTIL'; // #유틸

    // STB (스탯 버프): 코드 번호 기준으로 명확하게 3분할
    if (code.startsWith('STB')) {
      if (STB_CRIT_RES_CODES.has(code)) return 'CRIT_RES'; // #치확&저항
      if (STB_DAMAGE_CODES.has(code)) return 'DAMAGE';     // #피해 (STB08 치명타 피해 포함)
      return 'ETC';                                        // #이외
    }

    // 예외 코드 폴백
    if (text.includes('확') || text.includes('저')) return 'CRIT_RES';
    if (text.includes('피')) return 'DAMAGE';
    return 'ETC';
  };

  const isEffectTagMode = computed(() => {
    return ['CRIT_RES', 'DAMAGE', 'ETC', 'DMG_DEALT', 'CC_SYNERGY', 'DEBUFF', 'UTIL', 'HIT_COUNT'].includes(heroPoolFilter.value);
  });

  const onCameraDragStart = (event, teamNo) => {
    draggingCameraTeam.value = teamNo;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('type', 'camera');
    event.dataTransfer.setData('teamNo', String(teamNo));
  };

  const onCameraDragEnd = () => {
    draggingCameraTeam.value = null;
  };

  const selectHero = (char) => {
    if (selectedHeroName.value === char.name) {
      selectedHeroName.value = null;
    } else {
      selectedHeroName.value = char.name;
    }
  };

  const activeChars = (teamNo) => teams.value[teamNo]?.filter(char => char.grid != null) || [];
  const getTeamCharCount = (teamNo) => activeChars(teamNo).length;

  // 현재 보드 모드에 맞는 유효 팀 목록만 반환 (TIN 잔류 버그 방지)
  const activeTeamKeys = computed(() =>
    boardCategory === 'descent' ? [1, '1_reverse'] : [1, 2, 3]
  );

  const placedHeroIds = computed(() => {
    const ids = new Set();
    activeTeamKeys.value.forEach(teamNo => {
      (teams.value[teamNo] || []).forEach(char => {
        const id = char.id || char.char_id;
        if (char.grid && id) ids.add(String(id).toUpperCase());
      });
    });
    return ids;
  });

  const getAssignedTeam = (heroId) => {
    if (!heroId) return null;
    const teamKeys = [1, 2, 3];
    for (const teamNo of teamKeys) {
      const team = teams.value[teamNo];
      if (team && team.some(member => String(member.id || member.char_id).toUpperCase() === String(heroId).toUpperCase())) {
        return teamNo;
      }
    }
    return null;
  };

  const isHeroPlaced = (heroId) => {
    if (!heroId) return false;
    return placedHeroIds.value.has(String(heroId).toUpperCase());
  };

  const getCodeName = (code) => {
    if (!code) return '';
    const cleanCode = String(code).trim().toUpperCase();
    const found = Array.isArray(commonCodes.value)
      ? commonCodes.value.find(c => String(c.code_id).trim().toUpperCase() === cleanCode)
      : null;
    return found?.code_name_short || found?.code_name || code;
  };

// 등급별 필터링된 영웅 보관함
  const filteredHeroPool = computed(() => {
    let list = rawHeroList.value;
    if (!isEffectTagMode.value) {
      if (heroPoolFilter.value === 'LEGEND_MAIN') {
        list = list
          .filter(h => legendMainOrder.has(String(h.id || h.char_id || '').trim().toUpperCase()))
          .sort((a, b) => {
            const idA = String(a.id || a.char_id || '').trim().toUpperCase();
            const idB = String(b.id || b.char_id || '').trim().toUpperCase();
            return legendMainOrder.get(idA) - legendMainOrder.get(idB);
          });
      } else {
        if (heroPoolFilter.value !== 'ALL') {
          list = list.filter(h => h.grade === heroPoolFilter.value);
        }
        list = [...list].sort((a, b) =>
          String(a.name || '').localeCompare(String(b.name || ''), 'ko')
        );
      }
    }
    const q = heroSearchKeyword.value.trim().toLowerCase();
    if (q) {
      list = list.filter(h => (h.name || '').toLowerCase().includes(q));
    }
    return list;
  });

  const formatBuffEffectValue = (hero) => {
    const text = String(hero.effectValue || '').trim();
    if (!text) return '';
    if (/^\[[ACN]\]/.test(text)) return text;

    const symMap = {
      SKI03: 'A',
      SKI02: 'C',
      SKI01: 'N'
    };
    const sym = symMap[hero.skill_code] || '';
    return sym ? `[${sym}] ${text}` : text;
  };


// 해시태그별 그룹화된 영웅 보관함 (오른쪽 패널용 - 영웅이 0명인 효과도 숨기지 않고 항상 표시)
  const groupedTagHeroes = computed(() => {
    if (!isEffectTagMode.value) return [];
    const query = heroSearchKeyword.value.trim().toLowerCase();

    const formatEffectVal = (rawVal, rawUnit) => {
      if (rawVal === null || rawVal === undefined || rawVal === '') return '';
      const str = String(rawVal).trim();
      const num = Number(str);
      if (isNaN(num)) return str;
      if (num <= 0) return '';
      const unit = rawUnit && String(rawUnit).trim() !== '' ? String(rawUnit).trim() : '%';
      return `${num}${unit}`;
    };

    // 1. 마스터 코드 목록을 기준으로 모든 효과 그룹의 뼈대(빈 배열 포함)를 먼저 생성
    const map = new Map();
    MASTER_ALL_EFFECT_CODES.forEach(code => {
      const upperCode = String(code).trim().toUpperCase();
      const shortName = getCodeName(upperCode);
      map.set(upperCode, {
        effectCode: upperCode,
        effectName: shortName,
        effectNameShort: shortName,
        effectType: '',
        heroes: []
      });
    });

    // 2. 서버에서 불러온 buffHeroPool 데이터를 각 코드 그룹에 채워 넣기
    const pool = buffHeroPool.value || [];
    if (pool.length > 0 && !Array.isArray(pool[0].heroes)) {
      pool.forEach(row => {
        const code = String(row.effect_code || row.effectCode || row.code_id || row.code || '').trim().toUpperCase();
        if (!code) return;
        const name = row.effect_name || row.effectName || row.code_name || row.name || getCodeName(code);
        const shortName = row.effect_name_short || row.effectNameShort || row.code_name_short || name;

        if (!map.has(code)) {
          map.set(code, { effectCode: code, effectName: name, effectNameShort: shortName, effectType: row.effect_type || '', heroes: [] });
        }
        const g = map.get(code);
        if (name) g.effectName = name;
        if (shortName) g.effectNameShort = shortName;

        const heroId = row.char_id || row.charId || row.id;
        const heroName = row.char_name || row.charName || row.name || '';
        if (heroId) {
          g.heroes.push({
            id: String(heroId),
            name: heroName,
            target_code: row.target_code || row.targetCode || '',
            skill_code: row.skill_code || row.skillCode || '',
            color: row.color || undefined,
            effectValue: formatEffectVal(row.effect_value ?? row.effectValue, row.value_unit ?? row.valueUnit)
          });
        }
      });
    } else {
      pool.forEach(group => {
        const code = String(group.effectCode || group.effect_code || group.code_id || group.code || group.id || '').trim().toUpperCase();
        if (!code) return;
        if (!map.has(code)) {
          map.set(code, {
            effectCode: code,
            effectName: group.effectName || getCodeName(code),
            effectNameShort: group.effectNameShort || getCodeName(code),
            heroes: []
          });
        }
        const g = map.get(code);
        g.heroes = [...(group.heroes || [])];
      });
    }

    // 3. 현재 선택된 해시태그만 추려내고, 영웅이 0명이어도 제거하지 않고 유지
    return Array.from(map.values())
      .map(group => {
        const code = group.effectCode;
        const effectName = group.effectName || getCodeName(code) || code;
        const effectNameShort = group.effectNameShort || getCodeName(code) || effectName;
        const tagKey = classifyEffectTag(code, effectNameShort, effectName);

        if (tagKey !== heroPoolFilter.value) return null;

        const applyTargetFilter = tagKey !== 'DEBUFF' && tagKey !== 'HIT_COUNT';

        const normalizedHeroes = (group.heroes || [])
          .filter(h => {
            if (!applyTargetFilter) return true;
            const tCode = String(h.target_code || h.targetCode || '').trim().toUpperCase();
            if (!tCode) return true;
            return effectTargetFilter.value === 'TGT02' ? tCode === 'TGT02' : tCode !== 'TGT02';
          })
          .map(h => {
            const baseVal = h.effectValue || formatEffectVal(h.effect_value ?? h.effectValue, h.value_unit ?? h.valueUnit);
            const skillCode = h.skill_code || h.skillCode || '';
            return {
              ...h,
              id: String(h.id || h.char_id || h.charId),
              name: h.name || h.char_name || h.charName || '',
              skill_code: skillCode,
              effectValue: formatBuffEffectValue({ effectValue: baseVal, skill_code: skillCode })
            };
          });

        // 검색어가 있을 때만 검색 조건 적용 (검색어 없으면 빈 그룹도 전부 표시)
        if (query) {
          const isEffectMatched = effectName.toLowerCase().includes(query) || effectNameShort.toLowerCase().includes(query);
          const matchedHeroes = normalizedHeroes.filter(h => h.name.toLowerCase().includes(query));
          if (!isEffectMatched && matchedHeroes.length === 0) return null;
          return { ...group, effectName, effectNameShort, tagKey, heroes: isEffectMatched ? normalizedHeroes : matchedHeroes };
        }

        return {
          ...group,
          effectName,
          effectNameShort,
          tagKey,
          heroes: normalizedHeroes
        };
      })
      .filter(Boolean); // ✅ heroes.length > 0 조건 제거: 빈 그룹도 숨기지 않음
  });

  const fetchCommonCodes = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/common/codes`);
      commonCodes.value = response.data || [];
    } catch (e) {
      console.error('공통코드 조회 실패:', e);
    }
  };

  const fetchBoardDecks = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/decks/category/${boardCategory}`);
      boardDecks.value = response.data;
    } catch (error) {
      if (fallbackBoardCategory) {
        try {
          const response = await axios.get(`${BASE_URL}/api/decks/category/${fallbackBoardCategory}`);
          boardDecks.value = response.data;
        } catch (fallbackError) {
          console.error('덱 목록 조회 실패:', fallbackError);
        }
      } else {
        console.error('덱 목록 조회 실패:', error);
      }
    }
  };

  const fetchAllHeroPool = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/chars/all-pool`);
      if (response.data && response.data.length > 0) rawHeroList.value = response.data;
    } catch (error) {
      console.error('전체 영웅 목록 조회 실패:', error);
    }
  };

  const fetchBuffPool = async () => {
    try {
      const response = await axios.get(`${BASE_URL}/api/chars/buff-pool`);
      if (response.data && response.data.length > 0) buffHeroPool.value = response.data;
    } catch (error) {
      console.error('버프 풀 조회 실패:', error);
    }
  };

  const isSyncingEffects = ref(false);

  const syncCharEffects = async () => {
    if (isSyncingEffects.value) return;
    if (!confirm('skia_char_buff 기준으로 영웅 보관함 효과 데이터를 일괄 동기화하시겠습니까?\n(자동 동기화 항목은 최신 수치로 덮어씌워집니다.)')) {
      return;
    }

    try {
      isSyncingEffects.value = true;
      const response = await axios.post(`${BASE_URL}/api/admin/sync-char-effects`);
      if (response.data?.success) {
        alert(response.data.message || '동기화가 완료되었습니다.');
        await fetchBuffPool();
      } else {
        alert(response.data?.message || '동기화에 실패했습니다.');
      }
    } catch (error) {
      console.error('효과 데이터 동기화 오류:', error);
      alert('서버 통신 중 오류가 발생했습니다.');
    } finally {
      isSyncingEffects.value = false;
    }
  };

  const parseMeterValue = (detailText, keyword) => {
    if (!detailText) return 0;
    const cleanText = detailText.replace(/\s/g, '');
    if (keyword) {
      const regex = new RegExp(`${keyword}([0-9.]+)m`);
      const match = cleanText.match(regex);
      if (match && match[1]) return parseFloat(match[1]);
    }
    const generalMatch = cleanText.match(/([0-9.]+)\s*m/);
    if (generalMatch && generalMatch[1]) return parseFloat(generalMatch[1]);
    return 0;
  };

  const getGridFromIndex = (i) => {
    const colIndexFromRight = Math.floor(i / gridRows);
    const col = (gridCols - 1) - colIndexFromRight;
    const row = i % gridRows;
    return { row, col };
  };

  const getIndexFromGrid = (row, col) => {
    const colIndexFromRight = (gridCols - 1) - col;
    return colIndexFromRight * gridRows + row;
  };

  // =========================================================================
  // 📷 카메라 위치 계산 및 픽셀 매핑
  // =========================================================================
  // [수정] 덱 코드에 #이 있거나 사용자가 직접 📷를 드래그해 놓은 경우에만 카메라 좌표 반환 (없으면 숨김)
  const teamCameraGridPositions = computed(() => {
    const result = {};
    const deckData = selectedBoardDeck.value;
    const maxCells = gridRows * gridCols;

    [1, 2, 3].forEach(teamNo => {
      // 1순위: 사용자가 직접 드래그해서 놓은 카메라 위치
      let rawPos = localCameraGridPositions.value[teamNo] || '';

      // 2순위: 불러온 덱 데이터에 # 또는 cameraPosition 값이 있는 경우만 추출
      if (!rawPos && deckData) {
        rawPos = deckData[`cameraPosition${teamNo}`] || deckData[`camera_pos${teamNo}`] || '';
        if (!rawPos) {
          const contentStr = deckData[`deck_content${teamNo}`] || '';
          const match = String(contentStr).match(/#([A-Z])/i);
          if (match && match[1]) rawPos = match[1];
        }
        if (!rawPos && teamNo === 1) {
          rawPos = deckData.cameraPosition || deckData.camera_pos || '';
        }
      }

      // 카메라 위치 지정이 전혀 없으면 이 팀은 카메라를 표시하지 않음
      if (!rawPos) return;

      const pos = String(rawPos).replace('#', '').trim().toUpperCase();
      const letterIndex = pos.charCodeAt(0) - 65;

      if (letterIndex >= 0 && letterIndex < maxCells) {
        const colFromRight = Math.floor(letterIndex / gridRows);
        const row = letterIndex % gridRows;
        const col = (gridCols - 1) - colFromRight;
        const domIndex = row * gridCols + col;

        result[teamNo] = { row, col, index: domIndex };
      }
    });

    return result;
  });

  const updateCameraPixelPosition = () => {
    const gridPositions = teamCameraGridPositions.value;
    const newPositions = {};

    [1, 2, 3].forEach(teamNo => {
      const gridPos = gridPositions[teamNo];
      if (!gridPos) return;

      const arenaEl = arenaRefs.value ? arenaRefs.value[teamNo] : null;
      if (!arenaEl) return;

      const cells = arenaEl.querySelectorAll('.grid-cell, .board-cell, .cell');
      const targetCell = cells[gridPos.index] || (arenaEl.children ? arenaEl.children[gridPos.index] : null);
      if (!targetCell) return;

      const arenaRect = arenaEl.getBoundingClientRect();
      const cellRect = targetCell.getBoundingClientRect();

      newPositions[teamNo] = {
        left: cellRect.left - arenaRect.left,
        top: cellRect.top - arenaRect.top
      };
    });

    cameraPositions.value = newPositions;
  };

  // =========================================================================
  // 🧩 덱 코드 파싱 & 불러오기
  // =========================================================================
  const handleDeckCodeParse = async (code, teamNo) => {
    if (!code) return [];
    const cleanCode = String(code).trim().replace(/\s/g, '');
    const slots = [];
    const queryIds = new Set();
    let cursor = 0;
    const maxSlotCount = gridRows * gridCols;

    while (cursor < cleanCode.length && slots.length < maxSlotCount) {
      const char = cleanCode[cursor];
      if (char === '#') break; // 카메라 코드 시작 시 영웅 슬롯 파싱 종료
      if (char === '.') {
        slots.push(null);
        cursor += 1;
      } else {
        const charId = cleanCode.substring(cursor, cursor + 2).toUpperCase();
        slots.push(charId);
        if (charId && charId !== '..') queryIds.add(charId);
        cursor += 2;
      }
    }
    while (slots.length < maxSlotCount) slots.push(null);
    if (queryIds.size === 0) return [];

    try {
      const response = await axios.post(`${BASE_URL}/api/chars/batch`, { charIds: Array.from(queryIds) });
      const dbCharsMap = new Map((response.data || []).map(c => [String(c.id || c.char_id).toUpperCase(), c]));

      const refContainer = arenaRefs.value[teamNo] || arenaRefs.value['1_r'] || arenaRefs.value['1_reverse'];
      const fallbackWidth = typeof cardWidth === 'number' ? cardWidth : 36;
      const fallbackHeight = typeof cardHeight === 'number' ? cardHeight : 36;

      const cellHeight = (refContainer && refContainer.getBoundingClientRect().height > 0)
        ? refContainer.getBoundingClientRect().height / gridRows
        : fallbackHeight;
      const cellWidth = (refContainer && refContainer.getBoundingClientRect().width > 0)
        ? refContainer.getBoundingClientRect().width / gridCols
        : fallbackWidth;

      const parsedList = [];
      const isReverse = String(teamNo).includes('reverse') || String(teamNo).includes('_r');

      for (let i = 0; i < maxSlotCount; i++) {
        const charId = slots[i];
        if (!charId) continue;
        const baseCharData = dbCharsMap.get(charId) || { id: charId, name: '미등록', color: '#94a3b8', skills: {}, buffs: {} };

        const gridPos = getGridFromIndex(i);
        const row = gridPos.row;
        const col = isReverse ? (gridCols - 1 - gridPos.col) : gridPos.col;

        parsedList.push({
          ...JSON.parse(JSON.stringify(baseCharData)),
          instanceId: `${charId}_team${teamNo}_slot_${i}_${Date.now()}`,
          id: charId,
          grid: { row, col },
          position: {
            left: col * cellWidth + (cellWidth - cardWidth) / 2,
            top: row * cellHeight + (cellHeight - cardHeight) / 2
          }
        });
      }
      return parsedList;
    } catch (err) {
      console.error('덱 코드 파싱 실패:', err);
      return [];
    }
  };

  const loadSelectedBoardDeck = async () => {
    localCameraGridPositions.value = {};
    if (!selectedBoardDeck.value) return;
    selectedHeroName.value = null;
    const { deck_content1, deck_content2, deck_content3 } = selectedBoardDeck.value;

    teams.value[1] = await handleDeckCodeParse(deck_content1, 1);
    teams.value[2] = await handleDeckCodeParse(deck_content2, 2);
    teams.value[3] = await handleDeckCodeParse(deck_content3, 3);
    teams.value['1_reverse'] = boardCategory === 'descent'
      ? await handleDeckCodeParse(deck_content1, '1_reverse')
      : [];

    await nextTick();
    calculateAllRanges();
    updateCameraPixelPosition();
  };

  // =========================================================================
  // 🖱️ 드래그 & 드롭 처리
  // =========================================================================
  const onDragStart = (event, char, teamNo) => {
    draggingChar.value = char;
    draggingFromTeam.value = teamNo;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(char.instanceId));
  };

  const onDragStartFromPool = (event, hero) => {
    if (isHeroPlaced(hero.id || hero.char_id)) {
      event.preventDefault();
      return;
    }
    draggingChar.value = hero;
    draggingFromTeam.value = 'pool';
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData('application/json', JSON.stringify(hero));
  };

  const onDragging = () => { calculateAllRanges(); };

  const onDrop = async (event, teamNo) => {
    activeStatusTab.value = teamNo;

    const refContainer = arenaRefs.value[teamNo];
    if (!refContainer) return;

    const containerRect = refContainer.getBoundingClientRect();
    const cellHeight = containerRect.height > 0 ? containerRect.height / gridRows : (cardHeight || 36);
    const cellWidth = containerRect.width > 0 ? containerRect.width / gridCols : (cardWidth || 36);

    const row = Math.max(0, Math.min(gridRows - 1, Math.floor((event.clientY - containerRect.top) / cellHeight)));
    const col = Math.max(0, Math.min(gridCols - 1, Math.floor((event.clientX - containerRect.left) / cellWidth)));

    const dragType = event.dataTransfer.getData('type');
    const sourceTeamNo = Number(event.dataTransfer.getData('teamNo'));

    if (dragType === 'camera' || draggingCameraTeam.value) {
      const currentTeam = sourceTeamNo || draggingCameraTeam.value;
      if (currentTeam !== teamNo) {
        draggingCameraTeam.value = null;
        return;
      }

      const colFromRight = (gridCols - 1) - col;
      const letterIndex = colFromRight * gridRows + row;
      const cameraChar = `#${String.fromCharCode(65 + letterIndex)}`;
      localCameraGridPositions.value[teamNo] = cameraChar;

      await nextTick();
      updateCameraPixelPosition();

      draggingCameraTeam.value = null;
      return;
    }

    if ((teams.value[teamNo] || []).some(c => c.grid?.row === row && c.grid?.col === col)) return;

    const isHeroAlreadyInAnyTeam = (charId) => {
      const targetId = String(charId).toUpperCase();
      return activeTeamKeys.value.some(tNo =>
        (teams.value[tNo] || []).some(c => String(c.id || c.char_id).toUpperCase() === targetId)
      );
    };

    if (draggingFromTeam.value === 'pool') {
      if (getTeamCharCount(teamNo) >= maxTeamMembers) {
        alert(`팀당 최대 ${maxTeamMembers}명까지만 배치할 수 있습니다.`);
        return;
      }
      try {
        const heroData = JSON.parse(event.dataTransfer.getData('application/json'));
        const targetCharId = heroData.id || heroData.char_id;
        if (!targetCharId) return;

        if (isHeroAlreadyInAnyTeam(targetCharId)) {
          alert('이미 전장에 배치된 영웅입니다.');
          draggingChar.value = null;
          draggingFromTeam.value = null;
          return;
        }

        const response = await axios.post(`${BASE_URL}/api/chars/batch`, { charIds: [String(targetCharId).toUpperCase()] });
        let masterCharData = response.data && response.data.length > 0 ? response.data[0] : null;
        if (!masterCharData) {
          masterCharData = rawHeroList.value.find(c => String(c.id).toUpperCase() === String(targetCharId).toUpperCase());
        }
        if (!masterCharData) return;

        const newChar = {
          ...JSON.parse(JSON.stringify(masterCharData)),
          id: masterCharData.id || targetCharId,
          instanceId: `${targetCharId}_team${teamNo}_slot_${row}_${col}_${Date.now()}`,
          grid: { row, col },
          position: {
            left: col * cellWidth + (cellWidth - cardWidth) / 2,
            top: row * cellHeight + (cellHeight - cardHeight) / 2
          }
        };

        teams.value[teamNo] = [...(teams.value[teamNo] || []), newChar];
        await nextTick();
        calculateAllRanges();
      } catch (e) {
        console.error('보관함 Drop 처리 실패:', e);
      }
    } else if (draggingFromTeam.value) {
      const targetInstanceId = event.dataTransfer.getData('text/plain') || (draggingChar.value ? draggingChar.value.instanceId : null);
      if (!targetInstanceId) return;

      const sourceTeamList = teams.value[draggingFromTeam.value];
      if (!sourceTeamList) return;

      const targetCharIndex = sourceTeamList.findIndex(c => String(c.instanceId) === String(targetInstanceId));
      if (targetCharIndex === -1) return;

      const targetChar = { ...sourceTeamList[targetCharIndex] };
      const isCrossTeamMove = String(draggingFromTeam.value) !== String(teamNo);

      if (isCrossTeamMove) {
        const targetTeamHasHero = (teams.value[teamNo] || []).some(c => String(c.id || c.char_id).toUpperCase() === String(targetChar.id || targetChar.char_id).toUpperCase());
        if (targetTeamHasHero) {
          alert('해당 팀에 이미 같은 영웅이 존재합니다.');
          draggingChar.value = null;
          draggingFromTeam.value = null;
          return;
        }
      }

      targetChar.grid = { row, col };
      targetChar.position = {
        left: col * cellWidth + (cellWidth - cardWidth) / 2,
        top: row * cellHeight + (cellHeight - cardHeight) / 2
      };

      if (isCrossTeamMove) {
        if (getTeamCharCount(teamNo) >= maxTeamMembers) return;
        teams.value[draggingFromTeam.value] = sourceTeamList.filter((_, idx) => idx !== targetCharIndex);
        teams.value[teamNo] = [...(teams.value[teamNo] || []), targetChar];
      } else {
        const updatedList = [...teams.value[teamNo]];
        updatedList[targetCharIndex] = targetChar;
        teams.value[teamNo] = updatedList;
      }
    }

    draggingChar.value = null;
    draggingFromTeam.value = null;
    nextTick(() => calculateAllRanges());
  };

  const removeHero = (char, teamNo) => {
    if (selectedHeroName.value === char.name) selectedHeroName.value = null;
    teams.value[teamNo] = (teams.value[teamNo] || []).filter(c => c.instanceId !== char.instanceId);
    calculateAllRanges();
  };

  const clearTeam = (teamNo) => {
    if (!confirm(`팀 ${teamNo}의 배치를 초기화하시겠습니까?`)) return;
    teams.value[teamNo] = [];
    if (teamNo === 1 && boardCategory !== 'descent') {
      teams.value['1_reverse'] = [];
    }
    selectedHeroName.value = null;
    calculateAllRanges();
  };

  // 하단 현황판 포커스 팀 & 해시태그 탭 상태
  const activeStatusTab = ref(1);
  const activeBoardType = ref('CRIT_RES');

  const selectStatusTeam = (teamNo) => {
    activeStatusTab.value = teamNo;
  };

  const getStatusTabLabel = computed(() => {
    if (activeStatusTab.value === '1_reverse') return '팀 1 (리버스)';
    return `팀 ${activeStatusTab.value}`;
  });

  const getHeroImage = (id) => id ? `${BASE_URL}/uploads/chars/${String(id).toUpperCase()}.jpg` : 'https://placehold.co/36?text=No+Img';
  const handleImageError = (e) => { e.target.src = 'https://placehold.co/36?text=No+Img'; };

  // =========================================================================
  // 📋 덱 코드 생성 / 복사 / 게시판 저장
  // =========================================================================
  const buildTeamDeckCode = (teamNo) => {
    const targetTeam = teams.value ? (teams.value[teamNo] || []) : [];
    if (targetTeam.length === 0) return '';

    const gridCodeArray = Array(gridRows * gridCols).fill('.');
    targetTeam.forEach(char => {
      if (char && char.grid && char.id) {
        const idx = getIndexFromGrid(char.grid.row, char.grid.col);
        if (idx >= 0 && idx < gridRows * gridCols) {
          gridCodeArray[idx] = String(char.id).toUpperCase();
        }
      }
    });

    let deckCode = gridCodeArray.join('');
    let rawPos = localCameraGridPositions.value[teamNo] || '';
    const deckData = selectedBoardDeck.value;

    if (!rawPos && deckData) {
      rawPos = deckData[`cameraPosition${teamNo}`] ||
               deckData[`camera_pos${teamNo}`] ||
               deckData[`cameraPosition`] ||
               deckData[`camera_pos`] || '';

      if (!rawPos) {
        const contentStr = deckData[`deck_content${teamNo}`] || deckData.deck_content1 || '';
        const match = String(contentStr).match(/#([A-Z])/i);
        if (match && match[1]) rawPos = match[1];
      }
    }

    if (rawPos) {
      const cameraLetter = String(rawPos).replace('#', '').trim().toUpperCase();
      if (cameraLetter) deckCode += `#${cameraLetter}`;
    }

    return deckCode;
  };

  const copyTeamDeckCode = async (teamNo) => {
    const deckCode = buildTeamDeckCode(teamNo) || Array(gridRows * gridCols).fill('.').join('');

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(deckCode);
        alert(`덱 코드가 복사되었습니다! (${deckCode})`);
      } else {
        copyToClipboardFallback(deckCode);
      }
    } catch (err) {
      copyToClipboardFallback(deckCode);
    }
  };

  const copyToClipboardFallback = (text) => {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.top = '-9999px';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      if (document.execCommand('copy')) alert('덱 코드가 복사되었습니다!');
    } finally {
      document.body.removeChild(textArea);
    }
  };

  const copyToReverseTeam = async (sourceTeamNo = 1) => {
    const sourceTeam = teams.value[sourceTeamNo];
    if (!sourceTeam || sourceTeam.length === 0) {
      alert('복사할 원본 덱 데이터가 없습니다.');
      return;
    }

    const totalCells = gridRows * gridCols;
    const gridCodeArray = Array(totalCells).fill('.');

    const reverseTeamData = sourceTeam.map(hero => {
      const newHero = JSON.parse(JSON.stringify(hero));
      if (newHero.grid) {
        const reverseCol = (gridCols - 1) - newHero.grid.col;
        const reverseRow = newHero.grid.row;
        newHero.grid = { col: reverseCol, row: reverseRow };
        const idx = getIndexFromGrid(reverseRow, reverseCol);
        if (idx >= 0 && idx < totalCells && newHero.id) {
          gridCodeArray[idx] = String(newHero.id).toUpperCase();
        }
      }
      return newHero;
    });

    teams.value['1_reverse'] = reverseTeamData;
    let deckCode = gridCodeArray.join('');

    const deckData = selectedBoardDeck.value;
    let rawPos = localCameraGridPositions.value[sourceTeamNo] || '';
    if (!rawPos && deckData) {
      rawPos = deckData[`cameraPosition${sourceTeamNo}`] ||
               deckData[`camera_pos${sourceTeamNo}`] ||
               deckData.cameraPosition ||
               deckData.camera_pos || '';
      if (!rawPos) {
        const contentStr = deckData[`deck_content${sourceTeamNo}`] || deckData.deck_content1 || '';
        const match = String(contentStr).match(/#([A-Z])/i);
        if (match && match[1]) rawPos = match[1];
      }
    }

    if (rawPos) {
      const cameraLetter = String(rawPos).replace('#', '').trim().toUpperCase();
      if (cameraLetter) deckCode += `#${cameraLetter}`;
    }

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(deckCode);
      } else {
        copyToClipboardFallback(deckCode);
      }
      calculateAllRanges();
      alert(`팀 ${sourceTeamNo} 덱 복사! (${deckCode})`);
    } catch (err) {
      console.error('클립보드 복사 실패:', err);
    }
  };

  const isSavingDeck = ref(false);

// [수정] 기존 덱을 수정하지 않고 무조건 새 덱으로 등록(POST)
  const saveCurrentDeckToBoard = async () => {
    if (isSavingDeck.value) return;

    const code1 = buildTeamDeckCode(1);
    const code2 = buildTeamDeckCode(2);
    const code3 = buildTeamDeckCode(3);

    if (!code1 && !code2 && !code3) {
      alert('저장할 영웅이 전장에 배치되어 있지 않습니다.');
      return;
    }

    const defaultCategoryMap = {
      nightmare: '깊은밤의악몽',
      celestial: '천상결투장',
      descent: '강림의날'
    };

    const existingDeck = selectedBoardDeck.value;
    // 기존 덱을 불러온 상태면 제목 뒤에 '(사본)'을 기본 제안해서 구분하기 쉽게 처리
    const defaultTitle = existingDeck ? `${existingDeck.title} (사본)` : '';
    const inputTitle = prompt('새로 저장할 덱 제목을 입력하세요:', defaultTitle);

    if (inputTitle === null) return;
    if (!inputTitle.trim()) {
      alert('덱 제목을 입력해 주세요.');
      return;
    }

    const now = new Date();
    const todayStr = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`;

    const formData = new FormData();
    formData.append('title', inputTitle.trim());
    formData.append('category', existingDeck?.category || defaultCategoryMap[boardCategory] || '깊은밤의악몽');
    formData.append('log_date', todayStr);
    formData.append('deck_content1', code1);
    formData.append('deck_content2', code2);
    formData.append('deck_content3', code3);

    try {
      isSavingDeck.value = true;
      // 기존 덱 유무와 상관없이 무조건 신규 등록(POST)
      const res = await axios.post(`${BASE_URL}/api/decks`, formData);

      if (res.data?.success) {
        alert('새 덱이 공유 게시판에 저장되었습니다! (기존 덱은 그대로 유지됩니다)');
        await fetchBoardDecks();
        if (res.data?.data?.board_id) {
          const saved = boardDecks.value.find(d => d.board_id === res.data.data.board_id);
          if (saved) selectedBoardDeck.value = saved;
        }
      }
    } catch (err) {
      console.error('덱 저장 실패:', err);
      alert('덱 저장 중 오류가 발생했습니다.');
    } finally {
      isSavingDeck.value = false;
    }
  };

  // =========================================================================
  // 📊 하단 현황판용 효과 통합 집계 (7종 해시태그 기준 필터링)
  // =========================================================================
  const MASTER_ALL_EFFECT_CODES = [
    // 치확&저항 (STB)
    'STB07','STB09', 'STB10', 'STB17', 'STB13', 'STB18', 'STB19', 'STB11',
    // 피해 (STB + DOT) -> STB07 추가 (누락된 STB 코드가 있다면 여기 추가)
    'STB08', 'STB22', 'STB12', 'STB24', 'STB16', 'STB21', 'STB14', 'STB20',
    'DOT01', 'DOT02', 'DOT03', 'DOT04', 'DOT05', 'DOT06',
    // 이외 (STB)
    'STB01', 'STB25', 'STB02', 'STB28', 'STB15', 'STB27', 'STB03', 'STB04', 'STB05', 'STB26', 'STB06', 'STB23',
    // 피해량 (DGB)
    'DGB01', 'DGB02', 'DGB03', 'DGB04', 'DGB05', 'DGB06', 'DGB07', 'DGB08', 'DGB09',
    'DGB10', 'DGB11', 'DGB12', 'DGB13', 'DGB14', 'DGB15', 'DGB16', 'DGB17', 'DGB18',
    'DGB19', 'DGB20', 'DGB21', 'DGB22', 'DGB23', 'DGB24', 'DGB25', 'DGB26', 'DGB31',
    // CC&시너지 (CCC + SYG)
    'SYG01', 'SYG02',
    'CCC01', 'CCC02', 'CCC03', 'CCC04', 'CCC05', 'CCC06', 'CCC07', 'CCC08',
    'CCC09', 'CCC10', 'CCC11', 'CCC12', 'CCC13', 'CCC14', 'CCC15',
    // 디버프 (SDB)
    'SDB08', 'SDB09', 'SDB12', 'SDB10', 'SDB24', 'SDB11', 'SDB07', 'SDB04', 'SDB13',
    'SDB19', 'SDB05', 'SDB16', 'SDB03', 'SDB06', 'SDB14', 'SDB21', 'SDB20', 'SDB17',
    'SDB02', 'SDB22', 'SDB15', 'SDB18', 'SDB23', 'SDB25', 'SDB30',
    // 유틸 (UTC)
    'UTC25', 'UTC26', 'UTC22', 'UTC28', 'UTC27', 'UTC29', 'UTC21', 'UTC24',
    'UTC01', 'UTC30', 'UTC02', 'UTC03', 'UTC23', 'UTC04', 'UTC05', 'UTC06', 'UTC07', 'UTC31',
    'UTC08', 'UTC09', 'UTC10', 'UTC11', 'UTC12', 'UTC13', 'UTC14', 'UTC15', 'UTC16', 'UTC17', 'UTC18', 'UTC19', 'UTC20'
  ];

  const allEffectGroupedList = computed(() => {
    const groups = {};

    MASTER_ALL_EFFECT_CODES.forEach(code => {
      const nameShort = getCodeName(code);
      groups[code] = {
        effectCode: code,
        effectNameShort: nameShort,
        effectName: nameShort,
        tagKey: classifyEffectTag(code, nameShort, nameShort),
        sources: []
      };
    });

    activeTeamKeys.value.forEach(teamNo => {
      if (!teams.value || !teams.value[teamNo]) return;
      teams.value[teamNo].forEach(char => {
        if (!char.grid || !char.buffs) return;
        Object.values(char.buffs).forEach(buff => {
          if (!buff) return;
          const code = String(buff.effect_code || '').trim().toUpperCase();
          if (!code) return;

          const isDebuffCode = code.startsWith('SDB') || code.startsWith('DOT') || code.startsWith('CCC') || buff.effect_type === '디버프';
          const isTeamBuff = buff.target_code === 'TGT02' || code.startsWith('STB') || code.startsWith('DGB') || code.startsWith('SYG') || code.startsWith('UTC');

          if (!isDebuffCode && !isTeamBuff) return;

          if (!groups[code]) {
            const shortName = getCodeName(code);
            groups[code] = {
              effectCode: code,
              effectNameShort: buff.effect_code_name_short || shortName || code,
              effectName: buff.effect_code_name || buff.name || shortName || code,
              tagKey: classifyEffectTag(code, buff.effect_code_name_short || shortName, buff.effect_code_name || buff.name),
              sources: []
            };
          }

          const skillLabel = buff.skill_code === 'SKI01' ? 'N' : buff.skill_code === 'SKI02' ? 'C' : 'A';
          groups[code].sources.push({
            teamNo,
            charName: char.name,
            charValue: buff.effect_value || '0',
            skillDesc: skillLabel
          });
        });
      });
    });

    const result = [];
    MASTER_ALL_EFFECT_CODES.forEach(code => {
      if (groups[code]) {
        result.push(groups[code]);
        delete groups[code];
      }
    });
    Object.values(groups).forEach(item => result.push(item));

    return result;
  });

  const parseValueStr = (valueStr) => {
    if (!valueStr) return 0;
    const numericStr = String(valueStr).replace(/[^0-9.]/g, '');
    return numericStr ? parseFloat(numericStr) : 0;
  };

  const filteredBoardEffectList = computed(() => {
    if (activeBoardType.value === 'INFO') return [];
    return allEffectGroupedList.value
      .filter(g => g.tagKey === activeBoardType.value)
      .map(g => {
        const src = g.sources.filter(s => String(s.teamNo) === String(activeStatusTab.value));
        const sortedSrc = [...src].sort((a, b) => parseValueStr(b.charValue) - parseValueStr(a.charValue));
        return { ...g, sources: sortedSrc };
      });
  });

  // =========================================================================
  // 🎯 공격 사거리 SVG 계산
  // =========================================================================
  function getArcPath(x, y, radius, startAngle, endAngle) {
    const numX = Number(x);
    const numY = Number(y);
    const numRad = Number(radius);
    const numStart = Number(startAngle);
    const numEnd = Number(endAngle);

    if (isNaN(numX) || isNaN(numY) || isNaN(numRad) || isNaN(numStart) || isNaN(numEnd) || numRad <= 0) {
      return '';
    }

    const startRad = (numStart * Math.PI) / 180;
    const endRad = (numEnd * Math.PI) / 180;

    const x1 = numX + numRad * Math.cos(startRad);
    const y1 = numY + numRad * Math.sin(startRad);
    const x2 = numX + numRad * Math.cos(endRad);
    const y2 = numY + numRad * Math.sin(endRad);

    if (isNaN(x1) || isNaN(y1) || isNaN(x2) || isNaN(y2)) return '';

    const largeArcFlag = numEnd - numStart <= 180 ? '0' : '1';
    return `M ${numX} ${numY} L ${x1} ${y1} A ${numRad} ${numRad} 0 ${largeArcFlag} 1 ${x2} ${y2} Z`;
  }

  const computedRanges = ref({ 1: [], 2: [], 3: [] });

  const calculateAllRanges = async () => {
    await nextTick();
    if (!isMounted.value) return;

    const teamKeys = ['1', '2', '3', '1_reverse'];
    const newComputedRanges = {};

    teamKeys.forEach(teamNo => {
      const refContainer = arenaRefs.value ? (arenaRefs.value[teamNo] || arenaRefs.value[Number(teamNo)]) : null;
      if (!refContainer) {
        newComputedRanges[teamNo] = [];
        return;
      }

      const containerRect = refContainer.getBoundingClientRect();
      if (!containerRect || containerRect.width === 0 || containerRect.height === 0) {
        newComputedRanges[teamNo] = [];
        return;
      }

      const cellWidth = containerRect.width / gridCols;
      const cellHeight = containerRect.height / gridRows;

      if (!cellWidth || !cellHeight || isNaN(cellWidth) || isNaN(cellHeight) || cellWidth <= 0 || cellHeight <= 0) {
        newComputedRanges[teamNo] = [];
        return;
      }

      const isReverse = String(teamNo).includes('reverse');
      const widthOffset = containerRect.width > 0 ? containerRect.width : (cellWidth * gridCols);
      const currentTeamList = teams.value[teamNo] || teams.value[Number(teamNo)] || [];

      newComputedRanges[teamNo] = currentTeamList.map(char => {
        if (!char || !char.grid || typeof char.grid.col !== 'number' || typeof char.grid.row !== 'number') {
          return null;
        }

        const startX = Number((char.grid.col * cellWidth) + (cellWidth / 2));
        const startY = Number((char.grid.row * cellHeight) + (cellHeight / 2));
        if (isNaN(startX) || isNaN(startY)) return null;

        const currentSkillKey = selectedSkillClass.value;
        const totalSkills = char.skills || {};
        const skillNode = totalSkills[currentSkillKey] || {};

        let baseRange = 8.0;
        if (typeof skillNode === 'number') {
          baseRange = skillNode;
        } else if (skillNode && skillNode.range) {
          baseRange = parseFloat(skillNode.range);
        } else if (typeof totalSkills['일반공격'] === 'number') {
          baseRange = totalSkills['일반공격'];
        } else if (totalSkills['일반공격']?.range) {
          baseRange = parseFloat(totalSkills['일반공격'].range);
        }

        if (isNaN(baseRange) || baseRange <= 0) baseRange = 8.0;

        const attackRange = baseRange * cellWidth * 0.038;
        const endX = isReverse ? startX - attackRange : startX + attackRange;
        const endY = startY;

        let shape = '원';
        let radius = 0;
        let rectWidth = 0;
        let rectHeight = 0;
        let pathD = '';
        let isForward = false;

        let centerX = endX;
        let centerY = endY;

        const skillCodeMap = {
          '일반공격': 'SKI01',
          '치명타공격': 'SKI02',
          '액티브공격': 'SKI03'
        };
        const targetSkillCode = skillCodeMap[currentSkillKey] || 'SKI03';
        const buffsList = Array.isArray(char.buffs) ? char.buffs : [];

        const matchedBuff = buffsList.find(b =>
          (b.skill_code === targetSkillCode || (b.name && b.name.includes(currentSkillKey))) &&
          (b.range_type || b.range_detail || b.range_shape || b.shape_type || b.shape)
        ) || buffsList.find(b => b.range_type || b.range_detail || b.range_shape || b.shape_type || b.shape) || {};

        const rawType =
          matchedBuff.range_type || matchedBuff.range_shape || matchedBuff.shape_type || matchedBuff.shape ||
          (typeof skillNode === 'object' ? (skillNode.range_type || skillNode.range_shape || skillNode.shape_type || skillNode.shape || skillNode.type || skillNode.attack_type) : '') ||
          char.range_type || char.range_shape || char.shape_type || char.shape || '';

        const rawDetail =
          matchedBuff.range_detail || matchedBuff.detail || matchedBuff.desc ||
          (typeof skillNode === 'object' ? (skillNode.range_detail || skillNode.detail || skillNode.desc || skillNode.skill_desc) : '') ||
          char.range_detail || char.detail || char.skill_desc || '';

        const rType = String(rawType).toLowerCase();
        const rDetail = String(rawDetail).toLowerCase();

        const extractMeter = (text) => {
          if (!text) return 0;
          const match = text.match(/범위\s*([0-9.]+)\s*m/i) || text.match(/([0-9.]+)\s*m/i);
          return match ? parseFloat(match[1]) : 0;
        };

        if (rDetail.includes('자신') || rDetail.includes('후방') || rType.includes('자신')) {
          centerX = startX;
          centerY = startY;
        }

        if (isNaN(centerX)) centerX = endX;
        if (isNaN(centerY)) centerY = endY;

        const meterToPx = cellWidth * 0.22;
        const isHalfCircle = rType.includes('반원') || rDetail.includes('반원') || rType.includes('half') || rType.includes('semicircle');
        const isSector = rType.includes('부채꼴') || rDetail.includes('부채꼴') || rType.includes('fan') || rType.includes('sector');
        const isRect = rType.includes('직선') || rType.includes('사각형') || rType.includes('line') || rType.includes('rect') || rDetail.includes('폭') || rDetail.includes('길이');

        if (isHalfCircle) {
          shape = '반원';
          const meter = extractMeter(rDetail) || 3;
          radius = meter * meterToPx;
          const startAngle = isReverse ? 90 : -90;
          const endAngle = isReverse ? 270 : 90;
          pathD = (radius > 0) ? getArcPath(centerX, centerY, radius, startAngle, endAngle) : '';
        } else if (isSector) {
          shape = '부채꼴';
          const meter = extractMeter(rDetail) || 3;
          radius = meter * meterToPx;
          const startAngle = isReverse ? 150 : -30;
          const endAngle = isReverse ? 210 : 30;
          pathD = (radius > 0) ? getArcPath(centerX, centerY, radius, startAngle, endAngle) : '';
        } else if (isRect) {
          shape = '사각형';
          const wMatch = rDetail.match(/길이\s*([0-9.]+)/i);
          const hMatch = rDetail.match(/폭\s*([0-9.]+)/i);
          const wMeter = wMatch ? parseFloat(wMatch[1]) : extractMeter(rDetail);
          const hMeter = hMatch ? parseFloat(hMatch[1]) : 2;
          rectWidth = (wMeter || 3) * meterToPx;
          rectHeight = (hMeter || 2) * cellHeight * 0.45;
          if (rDetail.includes('전방') || rDetail.includes('후방') || rDetail.includes('직선')) {
            isForward = true;
            centerX = startX;
          }
        } else {
          shape = '원';
          const meter = extractMeter(rDetail) || 2.5;
          radius = meter * meterToPx;
        }

        const finalDrawX = (isNaN(centerX) || centerX === undefined) ? endX : centerX;
        const finalDrawY = (isNaN(centerY) || centerY === undefined) ? endY : centerY;
        const safeEndX = isNaN(endX) ? startX : endX;
        const safeEndY = isNaN(endY) ? startY : endY;
        const safeWidthOffset = isNaN(widthOffset) ? 0 : widthOffset;
        const bossXOffset = isReverse ? safeWidthOffset : -safeWidthOffset;

        return {
          instanceId: char.instanceId || char.id,
          name: char.name,
          color: char.color || '#3b82f6',
          startX,
          startY,
          endX: safeEndX,
          endY: safeEndY,
          shape,
          radius: isNaN(radius) || radius <= 0 ? cellWidth * 0.38 : radius,
          width: isNaN(rectWidth) || rectWidth <= 0 ? cellWidth * 1.0 : rectWidth,
          height: isNaN(rectHeight) || rectHeight <= 0 ? cellHeight * 0.75 : rectHeight,
          pathD: pathD || '',
          isForward,
          isReverse,
          drawX: finalDrawX,
          drawY: finalDrawY,
          bossStartX: startX + bossXOffset,
          bossEndX: safeEndX + bossXOffset,
          bossDrawX: finalDrawX + bossXOffset
        };
      }).filter(Boolean);
    });

    computedRanges.value = newComputedRanges;
  };

  const checkAdminAuth = async () => {
    try {
      const userData = localStorage.getItem('user');
      if (!userData) return;
      const user = JSON.parse(userData);
      const authResponse = await axios.get(`${BASE_URL}/api/admin/check-auth`, { params: { userId: user.user_id } });
      if (authResponse.data && authResponse.data.isAdmin) isAdmin.value = true;
    } catch (error) {
      console.error('관리자 인증 확인 실패:', error);
    }
  };

  // 해시태그별 효과 그룹 내부 미니 페이지네이션 상태
  const effectGroupPages = ref({});
  const HEROES_PER_PAGE = 7;

  const getEffectGroupPage = (effectKey) => {
    return effectGroupPages.value[effectKey] || 0;
  };

  const setEffectGroupPage = (effectKey, pageIdx) => {
    effectGroupPages.value = {
      ...effectGroupPages.value,
      [effectKey]: pageIdx
    };
  };

  const getPaginatedGroupHeroes = (group) => {
    const key = group.effectCode || group.effectName;
    const list = group.heroes || [];
    const totalPages = Math.max(1, Math.ceil(list.length / HEROES_PER_PAGE));
    const currentPage = Math.min(getEffectGroupPage(key), totalPages - 1);
    const start = currentPage * HEROES_PER_PAGE;
    return list.slice(start, start + HEROES_PER_PAGE);
  };

  const getEffectGroupTotalPages = (group) => {
    const list = group.heroes || [];
    return Math.ceil(list.length / HEROES_PER_PAGE);
  };

  watch([heroPoolFilter, heroSearchKeyword], () => {
    effectGroupPages.value = {};
  });

  const LEGEND_MAIN_CODE = 'JXKWCAJVKBKOKEJHKQGYJSJQBCJYKZLAKKBUCCHKKUJFHWKMAV';
  const legendMainIds = LEGEND_MAIN_CODE.match(/.{1,2}/g) || [];
  const legendMainOrder = new Map(legendMainIds.map((id, idx) => [id, idx]));

  // 캐릭터 상세 정보
  const selectedHeroDetailRaw = ref(null);
  const isLoadingHeroDetail = ref(false);

  const selectedHeroDetail = computed(() => {
    if (!selectedHeroDetailRaw.value) return null;

    const rawBuffs = selectedHeroDetailRaw.value.buffs || [];
    const { buffs, ...heroBase } = selectedHeroDetailRaw.value;

    const findBuff = (skillCode, effectCode) => {
      return rawBuffs.find(b => {
        const matchSkill = String(b.skill_code || '').trim().toUpperCase() === skillCode.toUpperCase();
        if (!effectCode) return matchSkill;
        const matchEffect = String(b.effect_code || '').trim().toUpperCase() === effectCode.toUpperCase();
        return matchSkill && matchEffect;
      });
    };

    const normalSkill = findBuff('SKI01') || {};
    const critSkillSdc02 = findBuff('SKI02', 'SDC02');
    const critSkillBase = findBuff('SKI02') || {};
    const activeSkillSdc01 = findBuff('SKI03', 'SDC01');
    const activeSkillBase = findBuff('SKI03') || {};

    const formatArea = (skill) => {
      if (!skill) return '-';
      if (skill.range_x && skill.range_y) return `${skill.range_x}m*${skill.range_y}m`;
      if (skill.range_detail && String(skill.range_detail).trim() !== '') return skill.range_detail;
      return '-';
    };

    const critName = critSkillSdc02 ? (critSkillSdc02.effect_code_name || critSkillSdc02.buff_name || critSkillSdc02.name || '') : '';
    const critVal = critSkillSdc02 && critSkillSdc02.effect_value ? `${critSkillSdc02.effect_value}${critSkillSdc02.unit || '%'}` : '-';
    const critMaxDmg = critSkillSdc02 ? (critSkillSdc02.calculated_value || (critSkillSdc02.effect_value ? `${critSkillSdc02.effect_value}${critSkillSdc02.unit || '%'}` : '-')) : '-';
    const critRange = (critSkillBase.range !== null && critSkillBase.range !== undefined) ? `${critSkillBase.range}` : '-';

    const activeName = activeSkillSdc01 ? (activeSkillSdc01.effect_code_name || activeSkillSdc01.buff_name || activeSkillSdc01.name || '') : '-';
    const activeVal = activeSkillSdc01 && activeSkillSdc01.effect_value ? `${activeSkillSdc01.effect_value}${activeSkillSdc01.unit || '%'}` : '-';
    const activeMaxDmg = activeSkillSdc01 ? (activeSkillSdc01.calculated_value || (activeSkillSdc01.effect_value ? `${activeSkillSdc01.effect_value}${activeSkillSdc01.unit || '%'}` : '-')) : '-';

    return {
      ...heroBase,
      buffs: rawBuffs,
      normal_damage_name: normalSkill.effect_code_name || normalSkill.buff_name || '',
      normal_damage: normalSkill.calculated_value || (normalSkill.effect_value ? `${normalSkill.effect_value}${normalSkill.unit || '%'}` : '0%'),
      critSdc02_damage_name: critName,
      critSdc02_value: critVal,
      critSdc02_damage: critMaxDmg,
      critSdc02_range: critRange,
      activeSdc01_skill_name: activeName,
      activeSdc01_effect_value: activeVal,
      activeSdc01_damage: activeMaxDmg,
      activeSdc01_shape: activeSkillBase.range_type || activeSkillBase.range_shape || '-',
      activeSdc01_area: formatArea(activeSkillBase),
      activeSdc01_range: (activeSkillBase.range !== null && activeSkillBase.range !== undefined) ? `${activeSkillBase.range}` : '-',
      activeSdc01_cooldown: (activeSkillBase.cooldown !== null && activeSkillBase.cooldown !== undefined) ? `${activeSkillBase.cooldown}초` : '-'
    };
  });

  const fetchHeroDetail = async (charId) => {
    if (!charId) {
      selectedHeroDetailRaw.value = null;
      return;
    }
    try {
      isLoadingHeroDetail.value = true;
      const response = await axios.get(`${BASE_URL}/api/chars/detail/${charId}`);
      selectedHeroDetailRaw.value = response.data;
    } catch (error) {
      console.error('캐릭터 상세 정보 로드 실패:', error);
      selectedHeroDetailRaw.value = null;
    } finally {
      isLoadingHeroDetail.value = false;
    }
  };

  watch(() => selectedHeroName.value, (newHeroName) => {
    if (newHeroName) {
      const targetHero = rawHeroList.value.find(h => h.name === newHeroName || h.id === newHeroName)
                      || filteredHeroPool.value.find(h => h.name === newHeroName || h.id === newHeroName);
      if (targetHero && targetHero.id) {
        fetchHeroDetail(targetHero.id);
      }
    } else {
      selectedHeroDetailRaw.value = null;
    }
  });

  const getBuffsByCategory = (categoryType) => {
    if (!selectedHeroDetailRaw.value || !selectedHeroDetailRaw.value.buffs) return [];
    return selectedHeroDetailRaw.value.buffs.filter(b => {
      const isDebuff = b.effect_type === '디버프' ||
                       (b.effect_code && (b.effect_code.startsWith('SDB') || b.effect_code.startsWith('DOT') || b.effect_code.startsWith('CCC')));
      const target = String(b.target_type || b.target_code || '');
      const isTeam = (target.includes('아군') || target === 'TGT02') && !isDebuff;
      const isSelf = (target.includes('자신') || target === 'TGT01' || target === 'TPC02' || target === 'TGT03' || target === 'TGT04') && !isDebuff && !isTeam;

      if (categoryType === 'DEBUFF') return isDebuff;
      if (categoryType === 'SELF_BUFF') return isSelf;
      if (categoryType === 'TEAM_BUFF') return isTeam;
      return false;
    });
  };

  const handleHeroSelect = (char, teamNo = null) => {
    if (teamNo !== null) {
      activeStatusTab.value = teamNo;
    }
    selectHero(char);
  };

  onMounted(async () => {
    await fetchCommonCodes();
    await fetchBoardDecks();
    await fetchAllHeroPool();
    await fetchBuffPool();
    await checkAdminAuth();
    isMounted.value = true;
    await nextTick();
    calculateAllRanges();
    updateCameraPixelPosition();
  });

  watch(
    () => selectedBoardDeck.value?.board_id || selectedBoardDeck.value?.id || selectedBoardDeck.value,
    async (newVal) => {
      localCameraGridPositions.value = {};
      if (!isMounted.value) return;
      if (!newVal) {
        await nextTick();
        updateCameraPixelPosition();
        return;
      }
      await loadSelectedBoardDeck();
    },
    { immediate: true }
  );

  return {
    isAdmin,
    isSyncingEffects,
    syncCharEffects,
    isPoolCollapsed,
    selectedBoardDeck,
    boardDecks,
    selectedSkillClass,
    arenaRefs,
    setArenaRef,
    rawHeroList,
    buffHeroPool,
    heroPoolFilter,
    isEffectTagMode,
    heroSearchKeyword,
    teams,
    commonCodes,
    selectedHeroName,
    selectHero,
    activeChars,
    getTeamCharCount,
    getAssignedTeam,
    isHeroPlaced,
    filteredHeroPool,
    formatBuffEffectValue,
    groupedTagHeroes,
    loadSelectedBoardDeck,
    parseMeterValue,
    computedRanges,
    calculateAllRanges,
    onDragStart,
    onDragStartFromPool,
    onDragging,
    onDrop,
    onCameraDragStart,
    onCameraDragEnd,
    removeHero,
    clearTeam,
    activeStatusTab,
    selectStatusTeam,
    activeBoardType,
    getStatusTabLabel,
    getHeroImage,
    handleImageError,
    copyTeamDeckCode,
    copyToReverseTeam,
    isSavingDeck,
    saveCurrentDeckToBoard,
    filteredBoardEffectList,
    cameraPositions,
    selectedHeroDetail,
    isLoadingHeroDetail,
    handleHeroSelect,
    getBuffsByCategory,
    getEffectGroupPage,
    setEffectGroupPage,
    effectTargetFilter,
    selectEffectTarget,
    getPaginatedGroupHeroes,
    getEffectGroupTotalPages
  };
}