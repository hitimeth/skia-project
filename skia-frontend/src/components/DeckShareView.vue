<template>
  <div class="menu-style-container">
    <header class="main-banner-container">   
      <div class="banner-inner">
        <div class="header-category-nav">
          <!-- 1. 카테고리 메뉴 영역 (닫으면 이 그리드만 숨겨짐) -->
          <div class="nav-grid" v-show="isHeaderNavOpen">
            <button v-for="cat in fixedCategories" :key="cat" @click="scrollToCategory(cat)" class="nav-link">
              {{ cat }}
              <span v-if="hasNewPost(cat)" class="new-badge">N</span>
            </button>
          </div>

          <!-- 2. 메뉴 우측 옆으로 이동한 토글 버튼 -->
          <button type="button" class="btn-toggle-nav" @click="isHeaderNavOpen = !isHeaderNavOpen">
            {{ isHeaderNavOpen ? '▲ 닫기' : '▼ 열기' }}
          </button>
        </div>
      </div>
      
      <div class="banner-bottom-accent"></div>
    </header>

    <div class="flex-container">
      
      <div class="grid-section">        
        <div class="deck-list-wrapper">
          <div 
            v-for="category in fixedCategories" 
            :key="category" 
            :ref="'cat-' + category"
            class="category-block"
          >
            <div class="category-title-box">
              <button class="course-badge btn-add-category" @click="prepareRegisterByCategory(category)">
                추가
              </button>
              <h4 class="category-heading">{{ category }}</h4>
            </div>

            <div class="card-scroll-container" v-if="getSortedDecksByCategory(category).length > 0">
              <div class="deck-card-list">
                <div 
                    v-for="(deck, index) in getSortedDecksByCategory(category)" 
                    :key="deck.board_id" 
                    class="deck-card-item"
                  >
                  
                  <!-- 1. 카드 상단: 1번째 줄(좌측: 연번 / 우측: 년도 · 수정 · 닫기) + 2번째 줄(본문 텍스트) -->
                  <div class="deck-card-header">
                    <div class="deck-card-top-row">
                      <span class="deck-num-badge">No. {{ getSortedDecksByCategory(category).length - index }}</span>

                      <div class="deck-action-inline">
                        <span class="deck-date-tag">{{ deck.log_date || 'N/A' }}</span>
                        <button type="button" class="btn-card-edit" @click="setEditDeck(deck)">수정</button>
                        <button type="button" class="btn-card-delete" @click="deleteDeckPost(deck.board_id)">X</button>
                      </div>
                    </div>

                    <div class="deck-card-title">{{ deck.title }}</div>
                  </div>

                  <!-- 2. 이미지 미리보기 (최대 3장) -->
                  <div v-if="deck.image_url || deck.image_url2 || deck.image_url3" class="deck-image-preview-box">
                    <img 
                      v-for="(imgUrl, i) in [deck.image_url, deck.image_url2, deck.image_url3].filter(Boolean)"
                      :key="i"
                      :src="BASE_URL + imgUrl" 
                      :alt="`등록된 덱 배치 이미지 ${i + 1}`" 
                      class="deck-list-img"
                      @click="openImage(imgUrl)"
                    />
                  </div>

                  <!-- 3. 덱 코드 리스트 (라벤더-블루 톤 박스 + 복사 버튼) -->
                  <div class="deck-code-group">
                    <template v-for="idx in [1, 2, 3]" :key="idx">
                      <div v-if="deck['deck_content' + idx]" class="deck-code-row">
                        <span class="deck-idx-label">[덱{{ idx }}]</span>
                        <button @click="copyToClipboard(deck['deck_content' + idx])" class="btn-card-copy" title="코드 복사">
                          📋 복사
                        </button>
                        <span class="deck-code-text">{{ deck['deck_content' + idx] }}</span>
                      </div>
                    </template>
                  </div>

                </div>
              </div>
            </div>
            <div v-else class="empty-sub-msg">현재 등록된 추천 공략 조합이 없습니다.</div>
          </div>
        </div>
      </div>  

      <div v-if="isFormVisible" class="form-backdrop" @click="isFormVisible = false"></div>
      
      <div class="form-section-drawer" :class="{ 'is-open': isFormVisible }">
        <div class="registration-board-container" style="position: relative;">
          <h3 class="reg-main-title">📝 {{ isEditMode ? '덱 공략 및 조합 수정하기' : '덱 공략 및 조합키 등록' }}</h3>
          <button type="button" class="btn-close-drawer" @click="isFormVisible = false">✕</button>
        </div>
        
        <form @submit.prevent="saveDeckPost" class="signature-form-layout">
          <div class="signature-form-group">
            <div class="label-badge-box">📁 카테고리</div>
            <div class="input-field-box">
              <select v-model="deckForm.category" required>
                <option v-for="cat in fixedCategories" :key="cat" :value="cat">
                  {{ cat }}
                </option>
              </select>
            </div>
          </div>
          <div class="signature-form-group">
            <div class="label-badge-box">📅 기록날짜</div>
            <div class="input-field-box">
              <input 
                type="text" 
                v-model="deckForm.log_date" 
                @blur="formatLogDate" 
                placeholder="예: 26/07/01"
              >
            </div>
          </div>
          <div class="signature-form-group align-stretch">
            <div class="label-badge-box">📝 내용</div>
            <div class="input-field-box">
              <textarea 
                v-model="deckForm.title" 
                rows="4" 
                placeholder="내용을 입력하세요 (줄바꿈 가능)" 
                required
                style="height: auto; min-height: 50px; resize: vertical;"
              ></textarea>
            </div>
          </div>
          <div class="signature-form-group align-stretch">
            <div class="label-badge-box">💻 덱 1</div>
            <div class="input-field-box"><textarea v-model="deckForm.deck_content1" rows="3" placeholder="첫 번째 덱"></textarea></div>
          </div>
          <div class="signature-form-group align-stretch">
            <div class="label-badge-box">💻 덱 2</div>
            <div class="input-field-box"><textarea v-model="deckForm.deck_content2" rows="3" placeholder="두 번째 덱"></textarea></div>
          </div>
          <div class="signature-form-group align-stretch">
            <div class="label-badge-box">💻 덱 3</div>
            <div class="input-field-box"><textarea v-model="deckForm.deck_content3" rows="3" placeholder="세 번째 덱"></textarea></div>
          </div>
          <div class="signature-form-group align-stretch">
            <div class="label-badge-box text-nowrap">🖼️ 이미지 1</div>
            <div class="input-field-box file-custom-box">
              <div v-if="isEditMode && deckForm.existing_image_url" class="existing-img-row">
                <img :src="BASE_URL + deckForm.existing_image_url" class="form-thumb-img" @click="openImage(deckForm.existing_image_url)" />
                <button type="button" class="btn-remove-existing" @click="deckForm.existing_image_url = ''">✕ 기존 삭제</button>
              </div>
              <input type="file" ref="deckFile1" accept="image/*">
            </div>
          </div>

          <div class="signature-form-group align-stretch">
            <div class="label-badge-box text-nowrap">🖼️ 이미지 2</div>
            <div class="input-field-box file-custom-box">
              <div v-if="isEditMode && deckForm.existing_image_url2" class="existing-img-row">
                <img :src="BASE_URL + deckForm.existing_image_url2" class="form-thumb-img" @click="openImage(deckForm.existing_image_url2)" />
                <button type="button" class="btn-remove-existing" @click="deckForm.existing_image_url2 = ''">✕ 기존 삭제</button>
              </div>
              <input type="file" ref="deckFile2" accept="image/*">
            </div>
          </div>

          <div class="signature-form-group align-stretch">
            <div class="label-badge-box text-nowrap">🖼️ 이미지 3</div>
            <div class="input-field-box file-custom-box">
              <div v-if="isEditMode && deckForm.existing_image_url3" class="existing-img-row">
                <img :src="BASE_URL + deckForm.existing_image_url3" class="form-thumb-img" @click="openImage(deckForm.existing_image_url3)" />
                <button type="button" class="btn-remove-existing" @click="deckForm.existing_image_url3 = ''">✕ 기존 삭제</button>
              </div>
              <input type="file" ref="deckFile3" accept="image/*">
            </div>
          </div>
          <div class="form-action-button-group">
            <button type="submit" class="btn-archive-submit btn-black-solid">🚀 {{ isEditMode ? '수정 완료하기' : '등록하기' }}</button>
            <button type="button" class="btn-cancel-floating" v-if="isEditMode" @click="resetDeckForm">❌ 수정 모드 취소</button>
          </div>
        </form>
      </div>

    </div>

    <button @click="isFormVisible = !isFormVisible" class="btn-toggle-floating" :style="{ bottom: showScrollTopBtn ? '74px' : '40px' }">
      📝 공략 등록
    </button>
    <button v-show="showScrollTopBtn" @click="scrollToTop" class="btn-scroll-top">▲</button>
  </div>
</template>

<script>
export default {
  name: 'DeckShareView',
  data() {
    return {
      BASE_URL: import.meta.env.VITE_API_URL,
      decks: [],
      isEditMode: false,
      showScrollTopBtn: false,
      isHeaderNavOpen: true, // 🎯 [추가] 상단 검은색 메뉴 열림/닫힘 상태 (기본값: true)
      isFormVisible: false, // 🎯 [추가] 기본적으로 열려있게 시작 (원하시면 false로 변경 가능)      
      deckForm: { 
        board_id: '', category: '깊은밤의악몽', log_date: '', title: '', 
        char_buff_summary: '', content: '', 
        existing_image_url: '', existing_image_url2: '', existing_image_url3: '',
        deck_content1: '', deck_content2: '', deck_content3: '' 
      },
      fixedCategories: [
        "딜량", "참고", "깊은밤의악몽", "천상결투장","신기루탑", "스테이지", "악몽조각", "악몽스테이지",
        "일반결투장", "상급결투장", "보스전", "일일던전", "운명의굴레",
        "승천의탑", "심연탐사", "혼돈", "하드보스", "강림의날","쿠폰"
      ]
    }
  },
  mounted() { 
    this.fetchDeckPosts();  
    window.addEventListener('scroll', this.handleScroll);

    // 💡 [화면 유지를 위한 자동 강제 복원 로직]
    const lastMenu = localStorage.getItem('last_active_menu');
    const savedForm = localStorage.getItem('temp_deck_form');

    if (lastMenu === 'deck_share' && savedForm) {
      try {
        const parsedForm = JSON.parse(savedForm);
        this.deckForm = parsedForm;

        // 만약 수정 모드였다면 수정 모드 유지, 아니면 등록 모드 유지
        this.isEditMode = !!parsedForm.board_id;

        // ⏱️ 모바일 기기가 리로드되자마자 즉시 사용자가 보던 등록 폼 위치로 강제 스크롤 고정
        /*this.$nextTick(() => {
          setTimeout(() => {
            const targetCategory = this.$refs['cat-' + parsedForm.category];
            const targetForm = this.$refs.formSection;
            
            // 모바일 레이아웃(세로 배치) 특성에 맞춰 폼이나 선택했던 카테고리로 즉시 화면 이동
            if (targetForm) {
              targetForm.scrollIntoView({ behavior: 'auto', block: 'start' });
            } else if (targetCategory && targetCategory[0]) {
              targetCategory[0].scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          }, 150); // 모바일 브라우저가 화면을 다 그리는 찰나의 대기 시간 부여
        });*/
      } catch (e) {
        console.error("복원 실패:", e);
      }
    }
  },
  watch: {
    deckForm: {
      deep: true,
      handler(newForm) {
        // 작성 중인 내용 저장
        localStorage.setItem('temp_deck_form', JSON.stringify(newForm));
        // 💡 [추가] 튕겼을 때 이 메뉴로 바로 돌아오도록 '덱공유' 상태임을 기록
        localStorage.setItem('last_active_menu', 'deck_share');
      }
    }
  },
  beforeUnmount() {
    window.removeEventListener('scroll', this.handleScroll);
  },
  methods: {
    async fetchDeckPosts() {
      try {
        const res = await fetch(`${this.BASE_URL}/api/decks`);
        this.decks = await res.json();
      } catch (err) {
        console.error("데이터 로드 실패:", err);
      }
    },
// 🎯 [정렬 수정] 화면 렌더링 시 날짜와 ID를 기준으로 내림차순 정렬
    getSortedDecksByCategory(category) {
      return this.decks
        .filter(deck => deck.category === category)
        .sort((a, b) => {
          // 1. 기준날짜(log_date) 문자열 내림차순 정렬 (예: '06/25'가 '06/12'보다 위로)
          // 값이 없을 경우(N/A) 빈 문자열 처리하여 아래로 내립니다.
          const dateA = a.log_date || '';
          const dateB = b.log_date || '';
          
          if (dateA !== dateB) {
            return dateB.localeCompare(dateA); 
          }
          
          // 2. 날짜가 완벽히 같다면 board_id 기준 내림차순 정렬
          return b.board_id - a.board_id;
        });
    },
    scrollToCategory(category) {
      const targetArray = this.$refs['cat-' + category];
      if (targetArray && targetArray.length > 0) {
        const element = targetArray[0];
        
        // 1. 고정되어 있는 상단 배너 요소 가져오기
        const header = document.querySelector('.main-banner-container');
        // 배너 높이에 상단 공통 헤더 높이(예: 60px)를 고려한 전체 오프셋 계산
        const headerOffset = header ? header.offsetHeight + 60 : 200; 

        // 2. 이동할 요소의 절대 Y 위치 계산
        const elementPosition = element.getBoundingClientRect().top + window.scrollY;
        const offsetPosition = elementPosition - headerOffset;

        // 3. 보정된 위치로 부드럽게 스크롤 이동
        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth'
        });
      }
    },

    // 2) methods 안의 관련 메서드들
    clearFileInputs() {
      if (this.$refs.deckFile1) this.$refs.deckFile1.value = '';
      if (this.$refs.deckFile2) this.$refs.deckFile2.value = '';
      if (this.$refs.deckFile3) this.$refs.deckFile3.value = '';
    },

    prepareRegisterByCategory(category) {
      this.deckForm = { 
        board_id: '', category: category, log_date: '', title: '', 
        char_buff_summary: '', content: '', 
        existing_image_url: '', existing_image_url2: '', existing_image_url3: '',
        deck_content1: '', deck_content2: '', deck_content3: '' 
      };
      this.clearFileInputs();
      this.isEditMode = false;
      this.isFormVisible = true;
    },
    
    copyToClipboard(text) {
      if (!text) { 
        alert('복사할 내용이 없습니다.'); 
        return; 
      }
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(() => {
          //alert('복사되었습니다! 📋');
        }).catch(() => {
          this.fallbackCopyText(text);
        });
      } else {
        this.fallbackCopyText(text);
      }
    },
    fallbackCopyText(text) {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.top = "0";
      textArea.style.left = "-9999px";
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      try {
        if (document.execCommand('copy')) {
          //alert('복사되었습니다! 📋');
        } else {
          alert('복사에 실패했습니다.');
        }
      } catch (err) {
        alert('복사 중 오류가 발생했습니다.');
      }
      document.body.removeChild(textArea);
    },

    triggerImageOnlyUpload() {
      this.deckForm.category = "덱이미지";
      if(!this.deckForm.title) this.deckForm.title = "추천 배치도 파일";
      alert("분류가 [덱이미지] 모드로 전환되었습니다.");
    },

    formatLogDate() {
      if (!this.deckForm.log_date) return;

      // 1. 문자열 변환 후 숫자와 슬래시(/)만 남기기
      let val = String(this.deckForm.log_date).replace(/[^\d/]/g, '').trim();
      let year = '';
      let month = '';
      let day = '';

      if (val.includes('/')) {
        const parts = val.split('/');
        // 연, 월, 일이 모두 입력된 경우만 처리 (예: 2026/7/5 또는 26/07/05)
        if (parts.length >= 3 && parts[0] && parts[1] && parts[2]) {
          year = parts[0].length === 2 ? `20${parts[0]}` : parts[0].slice(0, 4);
          month = parts[1].slice(0, 2).padStart(2, '0');
          day = parts[2].slice(0, 2).padStart(2, '0');
        } else {
          return; // 미완성 입력('2026/10/' 등)은 변환 보류
        }
      } else {
        // 슬래시 없이 숫자만 입력한 경우
        if (val.length === 8) {
          // '20261025' -> 2026/10/25
          year = val.substring(0, 4);
          month = val.substring(4, 6);
          day = val.substring(6, 8);
        } else if (val.length === 6) {
          // '261025' -> 2026/10/25 (2자리 연도 편의성 지원)
          year = `20${val.substring(0, 2)}`;
          month = val.substring(2, 4);
          day = val.substring(4, 6);
        } else {
          return;
        }
      }

      // 2. 연/월/일 유효성 및 실제 달력 날짜 검증 (윤년 포함)
      const y = parseInt(year, 10);
      const m = parseInt(month, 10);
      const d = parseInt(day, 10);

      if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
        this.deckForm.log_date = '';
        return;
      }

      // 입력된 연도(y) 기준으로 해당 월의 마지막 날짜 계산 (예: 2026년 2월은 28일까지)
      const maxDaysInMonth = new Date(y, m, 0).getDate();
      if (d > maxDaysInMonth) {
        this.deckForm.log_date = '';
        return;
      }

      this.deckForm.log_date = `${year}/${month}/${day}`;
    },

    async saveDeckPost() {
      this.formatLogDate();
      const formData = new FormData();
      formData.append('title', this.deckForm.title);
      formData.append('category', this.deckForm.category);
      formData.append('char_buff_summary', '');
      formData.append('deck_content1', this.deckForm.deck_content1 || '');
      formData.append('deck_content2', this.deckForm.deck_content2 || '');
      formData.append('deck_content3', this.deckForm.deck_content3 || '');
      formData.append('log_date', this.deckForm.log_date);
      
      // 등록/수정 모두 새로 선택한 파일이 있으면 전송
      const file1 = this.$refs.deckFile1?.files?.[0];
      const file2 = this.$refs.deckFile2?.files?.[0];
      const file3 = this.$refs.deckFile3?.files?.[0];

      if (file1) formData.append('deckImage1', file1);
      if (file2) formData.append('deckImage2', file2);
      if (file3) formData.append('deckImage3', file3);

      let url = `${this.BASE_URL}/api/decks`;
      let method = 'POST';

      if (this.isEditMode) {
        url = `${this.BASE_URL}/api/decks/${this.deckForm.board_id}`;
        method = 'PUT';
        formData.append('existing_image_url', this.deckForm.existing_image_url || '');
        formData.append('existing_image_url2', this.deckForm.existing_image_url2 || '');
        formData.append('existing_image_url3', this.deckForm.existing_image_url3 || '');
      }

      try {
        const res = await fetch(url, { method: method, body: formData });
        const result = await res.json();
        if (result.success || result) {
          alert('성공적으로 저장되었습니다.');
          const currentCategory = this.deckForm.category; 
          this.resetDeckForm();
          this.deckForm.category = currentCategory; 
          this.fetchDeckPosts();
        }
      } catch (err) {
        console.error("저장 실패:", err);
        alert("처리에 실패했습니다.");
      }
    },

  // 🎯 [수정] 수정 버튼 누르면 서랍 오픈
    setEditDeck(deck) {
      this.deckForm = { 
        board_id: deck.board_id, category: deck.category, log_date: deck.log_date || '', 
        title: deck.title, deck_content1: deck.deck_content1 || '', 
        deck_content2: deck.deck_content2 || '', deck_content3: deck.deck_content3 || '', 
        existing_image_url: deck.image_url || '',
        existing_image_url2: deck.image_url2 || '',
        existing_image_url3: deck.image_url3 || ''
      };
      this.clearFileInputs();
      this.isEditMode = true;
      this.isFormVisible = true;
    },

    async deleteDeckPost(boardId) {
      if(!confirm('정말 삭제하시겠습니까?')) return;
      try {
        await fetch(`${this.BASE_URL}/api/decks/${boardId}`, { method: 'DELETE' });
        this.fetchDeckPosts();
      } catch (err) {
        console.error("삭제 실패:", err);
      }
    },
    
    resetDeckForm() {
      this.isEditMode = false;
      this.isFormVisible = false;
      this.deckForm = { 
        board_id: '', category: '스테이지', log_date: '', title: '', 
        char_buff_summary: '', content: '', 
        existing_image_url: '', existing_image_url2: '', existing_image_url3: '',
        deck_content1: '', deck_content2: '', deck_content3: '' 
      };
      this.clearFileInputs();
      localStorage.removeItem('temp_deck_form');
      localStorage.removeItem('last_active_menu');
    },
    handleScroll() {
      this.showScrollTopBtn = window.scrollY > 100;
    },
    scrollToTop() {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },        
    openImage(url) { 
      window.open(this.BASE_URL + url, '_blank'); 
    },
  // 🎯 [추가] 특정 카테고리에 10일 이내에 작성된 글이 있는지 검사하는 메서드
    // 🎯 [수정] YYYY/MM/DD 및 MM/DD 형식 모두 7일 이내 작성 글인지 검사
    hasNewPost(category) {
      const categoryDecks = this.decks.filter(deck => deck.category === category);
      if (categoryDecks.length === 0) return false;

      const now = new Date();
      // 오늘 날짜의 자정(00:00:00) 기준으로 비교하여 시간 차이로 인한 누락 방지
      const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
      const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 0, 0, 0);

      return categoryDecks.some(deck => {
        if (!deck.log_date) return false;

        // '/' 또는 '-' 구분자 모두 대응
        const parts = deck.log_date.split(/[-/]/).map(num => parseInt(num, 10));
        let postDate;

        if (parts.length === 3) {
          // YYYY/MM/DD 형식 (예: 2026/11/13)
          const [year, month, day] = parts;
          if (!year || !month || !day) return false;
          postDate = new Date(year, month - 1, day);
        } else if (parts.length === 2) {
          // 기존 MM/DD 형식 호환 (예: 11/13)
          const [month, day] = parts;
          if (!month || !day) return false;
          postDate = new Date(now.getFullYear(), month - 1, day);
          if (postDate > todayEnd) {
            postDate.setFullYear(now.getFullYear() - 1);
          }
        } else {
          return false;
        }

        return postDate >= sevenDaysAgo && postDate <= todayEnd;
      });
    }
  }
}
</script>

<style scoped>


/* 레이아웃 기본 구조 */
.flex-container {
  display: flex;
  position: relative; /* 중요: 서랍(absolute)이 이 구역을 기준으로 위치하도록 설정 */
  width: 100%;
  min-height: calc(100vh - 150px); /* 영역 최소 높이 확보 */
  overflow: hidden; /* 중요: 오른쪽 밖(-450px)에 숨은 서랍 때문에 브라우저 가로 스크롤바가 생기는 걸 방지 */
}

.main-banner-container {
  position: sticky;
  /* 1. 최상단 공통 헤더 높이만큼 띄워줍니다 (헤더 높이에 맞춰 50px~60px 사이로 조절) */
  top: 70px; 
  
  /* 2. 공통 헤더보다는 아래, 일반 콘텐츠보다는 위에 오도록 z-index 조절 */
  z-index: 90; 
  
  background-color: #1a1a1a;
}
/* 왼쪽 리스트 구역 */
.grid-section {
  flex: 1;
  width: 100%;
}
/* 기존 .form-section 스타일 유지 및 확실하게 고정(Sticky)되도록 보완 */
.form-section { 
  flex: 1.1; 
  background: #ffffff; 
  padding: 12px 20px; /* 패딩을 줄여 상하 공간 확보 */
  border-radius: 8px; 
  border: 1px solid #e2e8f0;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.05);
  position: sticky; 
  top: 20px; 
  
  /* 💡 핵심: 브라우저 화면 높이에 맞춰 등록창 크기를 제한하고, 넘치면 내부 스크롤바 생성 */
  max-height: calc(100vh - 60px); 
  overflow-y: auto; 
}

/* 🎯 오른쪽에서 서랍(Drawer) 형태로 쓱 나오는 폼 스타일 */
.form-section-drawer {
  position: fixed; 
  top: 135px; 
  right: -450px; 
  width: 400px;
  background: #ffffff;
  box-shadow: -5px 0 20px rgba(0, 0, 0, 0.08);
  
  z-index: 990; /* 💡 수정: 기존 1000에서 990으로 변경하여 버튼들 뒤로 배치 */
  
  padding: 24px 20px;
  box-sizing: border-box;
  max-height: calc(100vh - 160px); 
  overflow-y: auto; 
  transition: right 0.3s ease-in-out; 
}

/* 서랍이 열렸을 때 위치 */
.form-section-drawer.is-open {
  right: 0;
}

/* 서랍 열렸을 때 배경을 어둡게 차단막 형성 */
.form-backdrop {
  position: absolute; /* fixed에서 absolute로 변경하여 헤더 아래만 어둡게 만듦 */
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.3); /* 살짝 투명한 검은 배경 */
  z-index: 99;
}

/* 🎯 [새로 추가] 우측 하단 플로팅 토글 버튼 스타일 */
.btn-toggle-form {
  position: fixed;
  right: 24px;
  z-index: 998; /* 탑 버튼(999) 바로 아래 레이어 */
  padding: 10px 16px;
  background-color: #e67e22; /* 눈에 띄는 주황색 포인트 */
  color: white;
  border: none;
  border-radius: 20px;
  font-size: 12px;
  font-weight: bold;
  cursor: pointer;
  box-shadow: 0 4px 10px rgba(0,0,0,0.15);
  transition: all 0.2s ease;
}

.btn-toggle-form:hover {
  background-color: #d35400;
  transform: translateY(-2px);
}

/* 폼이 열려있을 때는 검은색 톤으로 다운 */
.btn-toggle-form.is-open {
  background-color: #1a1a1a;
}
.btn-toggle-form.is-open:hover {
  background-color: #333333;
}

/* 서랍 상단 X 닫기 버튼 */
.btn-close-drawer {
  position: absolute;
  right: 0;
  top: -4px;
  background: none;
  border: none;
  font-size: 20px;
  font-weight: bold;
  cursor: pointer;
  color: #666;
}
.btn-close-drawer:hover {
  color: #1a1a1a;
}

/* 🎯 화면 우측 하단 플로팅 공략 등록 토글 버튼 */
.btn-toggle-floating {
  position: fixed;
  right: 24px;
  
  z-index: 998; /* 💡 유지: 서랍장(990)보다 높으므로 가려지지 않음 */
  
  padding: 12px 20px;
  background-color: #e67e22;
  color: white;
  border: none;
  border-radius: 24px;
  font-size: 13px;
  font-weight: bold;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(0,0,0,0.2);
  transition: all 0.2s ease;
}
.btn-toggle-floating:hover {
  background-color: #d35400;
}

.deck-list-wrapper { display: flex; flex-direction: column; gap: 25px; }
.category-block { background: white; border-radius: 12px; padding: 20px; border: 1px solid #eaeae8; }
.category-title-box { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; border-bottom: 2px solid #1a1a1a; padding-bottom: 8px; }
/* 🎯 [추가] 상단 배너 토글 버튼 스타일 */
.banner-toggle-bar {
  display: flex;
  justify-content: right; /* 하단 오른쪽 정렬 */
  padding: 6px 10px;
  background-color: #111111;
  border-top: 1px solid #2a2a2a; /* 상단 구분선 */
}

.btn-toggle-nav {
  order: -1;                 /* HTML 순서상 아래에 있어도 그리드 위쪽으로 배치 */
  align-self: flex-end;      /* 우측 끝에 작게 정렬 */
  background: #222222;
  border: 1px solid #444;
  color: #ccc;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  padding: 2px 8px;          /* 상하좌우 여백을 줄여 작고 슬림하게 조정 */
  border-radius: 4px;
  line-height: 1.3;
  white-space: nowrap;
  transition: all 0.2s ease;
}

.btn-toggle-nav:hover {
  color: #ffffff;
  background: #e67e22;
  border-color: #e67e22;
}
/* 🎯 [요청사항 반영] LIST 배지를 높이가 반인 [추가] 클릭 버튼으로 변경 */
.btn-add-category {
  background: #1a1a1a; 
  color: white; 
  font-size: 10px; 
  font-weight: 700; 
  padding: 2px 8px; /* 위아래 패딩을 줄여 높이를 절반 수준으로 슬림화 */
  border-radius: 3px;
  border: none;
  cursor: pointer;
  transition: background-color 0.1s ease;
  line-height: 1.2;
}
.btn-add-category:hover {
  background: #e67e22; /* 마우스 올렸을 때 강조 효과 */
}

.category-heading { margin: 0; font-size: 14px; font-weight: 700; color: #1a1a1a; }

.table-responsive { width: 100%; overflow-x: auto; }
.grid-scroll-container { max-height: 450px; overflow-y: auto; border-bottom: 1px solid #1a1a1a; }
.deck-grid-table { width: 100%; text-align: left; font-size: 11px; min-width: 480px; border-collapse: collapse; }
.deck-grid-table th { background-color: #f1f2f6; color: #1a1a1a; font-weight: 700; padding: 8px; border: 1px solid #bcbcbc; text-align: center; position: sticky; top: 0; z-index: 10; }
.deck-grid-table td { padding: 6px 8px; border: 1px solid #dcdee2; vertical-align: middle; }

.td-center { text-align: center !important; width: 12%; }
.font-bold { font-weight: 700; color: #1a1a1a; }

.btn-grid-mini {
  border: 1px solid #cbd5e1;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  background: #ffffff;
  color: #475569;
  white-space: nowrap;
  transition: all 0.15s;
}
.btn-grid-mini:hover { background: #f1f5f9; border-color: #94a3b8; }
.btn-delete-mini { color: #dc2626; border-color: #fca5a5; background: #fff5f5; }
.btn-delete-mini:hover { background: #fee2e2; border-color: #ef4444; }

.btn-grid-copyinline {
  background: none;
  border: none;
  padding: 0 2px;
  color: #0066cc;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.btn-grid-copyinline:hover { text-decoration: underline; color: #004499; }

.empty-sub-msg { color: #aaa; font-size: 13px; padding: 20px 0; font-style: italic; text-align: center; }

/* 등록 폼 레이아웃 */
.registration-board-container { 
  margin-bottom: 12px; /* 간격 축소 */
  border-bottom: 1px solid #edf2f7; 
  padding-bottom: 8px; 
  text-align: center; 
}
.reg-main-title { margin: 0; font-size: 15px; font-weight: 800; color: #1a1a1a; }
.signature-form-layout { 
  display: flex; 
  flex-direction: column; 
  gap: 6px; /* 인풋 간의 간격을 10px -> 6px로 줄임 */
}
.signature-form-group { 
  display: flex; 
  align-items: center; 
  justify-content: space-between; 
  gap: 8px; 
  width: 100%; 
}

.signature-form-group:first-of-type select {
  border: 2px solid #2ecc71 !important;
  font-weight: 700;
}
.align-stretch { align-items: flex-start !important; }
.label-badge-box { color: #2d3748; font-weight: 700; font-size: 12px; width: 78px; text-align: left; }
.input-field-box { flex: 1; min-width: 0; }
.input-field-box input, 
.input-field-box select, 
.input-field-box textarea {
  width: 100%; 
  padding: 8px 8px; /* 안쪽 여백을 줄여 전체적인 세로 길이 축소 */
  border: 1px solid #cbd5e1; 
  border-radius: 6px; 
  font-size: 11px; 
  color: #334155; 
  background-color: #ffffff; 
  box-sizing: border-box; 
  outline: none;
}
.input-field-box textarea { 
  resize: none; /* 크기 조절 비활성화로 레이아웃 깨짐 방지 */
  min-height: 28px; 
  height: 28px; 
}

.form-action-button-group { 
  display: flex; 
  flex-direction: column; 
  gap: 6px; 
  margin-top: 8px; /* 상단 여백 축소 */
}
.btn-black-solid { 
  width: 100%; 
  padding: 10px; /* 버튼도 살짝 슬림하게 */
  font-size: 13px; 
  font-weight: 700; 
  border-radius: 6px; 
  cursor: pointer; 
  border: none; 
  background-color: #1a1a1a; 
  color: #ffffff; 
}
.btn-gray-trans { width: 100%; padding: 10px; font-size: 12px; font-weight: 700; border-radius: 6px; cursor: pointer; background-color: #f1f5f9; color: #475569; border: 1px solid #e2e8f0; }
.btn-cancel-floating { width: 100%; padding: 10px; background-color: #ffffff; color: #dc2626; border: 1px solid #fca5a5; border-radius: 6px; font-weight: 700; font-size: 12px; cursor: pointer; }

/* 배너 내부 레이아웃 */
.header-category-nav {
  display: flex;
  flex-direction: column;    /* 세로 배치로 변경하여 버튼이 상단에 오도록 설정 */
  align-items: stretch;      /* 내부 그리드가 가로 100% 꽉 차도록 설정 */
  gap: 6px;
  width: 100%;
}
.nav-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
}
.nav-link { background: #2a2a2a; border: none; color: #fff; font-size: 11px; padding: 6px 4px; border-radius: 4px; text-align: center; cursor: pointer; }
.nav-link:hover { background: #e67e22; }

.btn-scroll-top {
  position: fixed; 
  bottom: 24px; 
  right: 24px; 
  
  z-index: 999; /* 💡 최고 존엄: 가장 최상단 레이어 유지 */
  
  width: 40px; 
  height: 40px; 
  border-radius: 50%; 
  background-color: #1a1a1a; 
  color: #ffffff; 
  border: none; 
  font-size: 15px; 
  font-weight: bold; 
  cursor: pointer; 
  display: flex; 
  align-items: center; 
  justify-content: center; 
  box-shadow: 0 4px 8px rgba(0,0,0,0.2);
}

/* 🎯 [추가] 카테고리 헤더 내 N 배지 컴포넌트 스타일 */
.nav-link {
  position: relative; /* 배지의 absolute 정렬 기준점 역할 */
  background: #2a2a2a; 
  border: none; 
  color: #fff; 
  font-size: 11px; 
  padding: 6px 4px; 
  border-radius: 4px; 
  text-align: center; 
  cursor: pointer; 
}

.new-badge {
  position: absolute;
  top: -5px;        /* 버튼 살짝 위로 걸치게 조절 */
  right: -3px;      /* 버튼 우측 가장자리에 걸치게 조절 */
  background-color: #2a2a2a; /* 🍊 우리 서비스 시그니처 주황색 적용 */
  color: #e67e22;   /* 흰색 글씨 */
  font-size: 9px;
  font-weight: 900;
  font-family: 'Arial', sans-serif;
  line-height: 1;
  padding: 2px 4px;
  border-radius: 4px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4); /* 조금 더 선명하게 보이도록 그림자 강화 */
  animation: pulse-glow 2s infinite; /* 시각적으로 부드럽게 깜빡이는 효과 */
}

/* 카드 리스트 스크롤 컨테이너 */
.card-scroll-container {
  max-height: 520px;
  overflow-y: auto;
  padding: 2px 4px 4px 2px;
}

.deck-card-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

/* ④ 라벤더 & 인디고 카드 스타일 */
.deck-card-item {
  background-color: #f8f7ff; /* 은은한 라벤더 배경 */
  border: 1px solid #d4d2f2; /* 부드러운 퍼플 테두리 */
  border-radius: 10px;
  padding: 12px 14px;
  box-shadow: 0 2px 6px rgba(67, 56, 202, 0.05);
  transition: all 0.15s ease;
}

.deck-card-item:hover {
  background-color: #f3f1ff;
  border-color: #a5a1e6;
  box-shadow: 0 4px 12px rgba(67, 56, 202, 0.1);
}

/* 카드 헤더: 세로 배치 (1줄: 메타/액션바, 2줄: 본문 텍스트) */
.deck-card-header {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
}

/* 1번째 줄: 좌측 연번 / 우측 년도·수정·닫기 */
.deck-card-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}

.deck-card-title-group {
  display: flex;
  align-items: flex-start;
  justify-content: flex-start !important; /* 왼쪽부터 나란히 배치 */
  gap: 12px;
  flex: 1;
  text-align: left !important;
}

.deck-card-title {
  font-weight: 800;
  color: #111827;
  font-size: 13.5px;
  line-height: 1.55;
  white-space: pre-line;
  text-align: left !important;
  word-break: break-word;
  width: 100%;
}
/* 진한 인디고 날짜 알약 배지 */
.deck-date-pill {
  background-color: #3730a3; /* 인디고 포인트 컬러 */
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  padding: 3px 10px;
  border-radius: 999px;
  white-space: nowrap;
  flex-shrink: 0;
}

.deck-card-title {
  font-weight: 800;
  color: #1e1b4b; /* 딥 인디고 텍스트 */
  font-size: 13px;
  line-height: 1.4;
  white-space: pre-line;
}

/* 우측 상단 수정 / 삭제 버튼 */
.deck-action-inline {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.btn-card-edit {
  background: transparent;
  border: 1px solid #c7d2fe;
  color: #4338ca;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s;
}
.btn-card-edit:hover {
  background: #e0e7ff;
}

.btn-card-delete {
  background: transparent;
  border: 1px solid #fecaca;
  color: #dc2626;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.15s;
}
.btn-card-delete:hover {
  background: #fee2e2;
}

/* 이미지 미리보기 */
.deck-image-preview-box {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 8px 0;
}
.deck-list-img {
  max-width: 150px;
  max-height: 110px;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid #d4d2f2;
  cursor: pointer;
  display: block;
}

/* 수정 모드 기존 이미지 썸네일 & 삭제 버튼 */
.existing-img-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.form-thumb-img {
  width: 44px;
  height: 44px;
  object-fit: cover;
  border-radius: 4px;
  border: 1px solid #cbd5e1;
  cursor: pointer;
}
.btn-remove-existing {
  background: #fff5f5;
  border: 1px solid #fca5a5;
  color: #dc2626;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 4px;
  cursor: pointer;
}
.btn-remove-existing:hover {
  background: #fee2e2;
}

/* 덱 코드 영역 */
.deck-code-group {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding-left: 4px;
}

.deck-code-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background-color: #ffffff;
  border: 1px solid #e0e7ff;
  border-radius: 6px;
  padding: 5px 10px;
}

.deck-idx-label {
  text-align: left;
  font-size: 11px;
  font-weight: 700;
  color: #4f46e5;
  white-space: nowrap;
}

.deck-code-text {
  flex: 1;
  text-align: left;
  font-size: 11px;
  color: #1e293b;
  font-family: 'Consolas', 'Monaco', monospace;
  word-break: break-all;
}

/* 복사 버튼 */
.btn-card-copy {
  background-color: #eef2ff;
  border: 1px solid #c7d2fe;
  color: #3730a3;
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 4px;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s;
}

.btn-card-copy:hover {
  background-color: #3730a3;
  border-color: #3730a3;
  color: #ffffff;
}
/* 카드 헤더: 좌우 양끝 정렬 */
.deck-card-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

/* 좌측: 연번 배지 + 제목 */
.deck-card-title-group {
  display: flex;
  align-items: flex-start;
  justify-content: flex-start !important;
  gap: 8px;
  flex: 1;
  text-align: left !important;
}

/* 좌측 연번 배지 */
.deck-num-badge {
  display: inline-flex;
  align-items: center;
  color: #312e81;
  font-size: 12px;
  font-weight: 800;
  padding: 2px 0;
  line-height: 1.3;
  white-space: nowrap;
  flex-shrink: 0;
}

.deck-card-title {
  font-weight: 800;
  color: #111827;
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-line;
  text-align: left !important;
  word-break: break-word;
  flex: 1;
}

/* 우측: 날짜 + 수정 + 닫기 버튼 그룹 */
.deck-action-inline {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

/* 날짜 태그 (높이·곡률 통일) */
.deck-date-tag {
  display: inline-flex;
  align-items: center;
  color: #4338ca;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 4px;
  line-height: 1.3;
  white-space: nowrap;
}

/* 수정 버튼 */
.btn-card-edit {
  display: inline-flex;
  align-items: center;
  background: #ffffff;
  border: 1px solid #c7d2fe;
  color: #4338ca;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 5px;
  line-height: 1.3;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s;
}
.btn-card-edit:hover {
  background: #e0e7ff;
  border-color: #818cf8;
}

/* 닫기(삭제) 버튼 */
.btn-card-delete {
  display: inline-flex;
  align-items: center;
  background: #ffffff;
  border: 1px solid #fecaca;
  color: #dc2626;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 7px;
  border-radius: 5px;
  line-height: 1.3;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.15s;
}
.btn-card-delete:hover {
  background: #fee2e2;
  border-color: #f87171;
}

/* 2번째 줄: 본문 텍스트 (전체 너비 사용) */
.deck-card-title {
  font-weight: 800;
  color: #111827;
  font-size: 13px;
  line-height: 1.5;
  white-space: pre-line;
  text-align: left;
  word-break: break-word;
  width: 100%;
}


/* 🎯 배지가 밋밋하지 않게 펄스 효과 추가 */
@keyframes pulse-glow {
  0% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.08); opacity: 0.9; }
  100% { transform: scale(1); opacity: 1; }
}
@media (max-width: 1024px) {
  .menu-style-container { padding: 10px 0; }
  .main-banner-container { padding: 10px; border-radius: 0; }
  .nav-grid { grid-template-columns: repeat(4, 1fr); }
  .flex-container { flex-direction: column; gap: 15px; }
  .form-section { order: 1; width: 100%; position: static; padding: 15px; border-radius: 0; border-left: none; border-right: none; }
  .grid-section { order: 2; width: 100%; }
  .category-block { border-radius: 0; border-left: none; border-right: none; padding: 12px; }
}

/* 모바일 스크린 대응 (화면이 작을 때는 전체를 덮도록 처리) */
@media (max-width: 600px) {
  .form-section-drawer {
    width: 100%;
    right: -100%;
  }
}
</style>