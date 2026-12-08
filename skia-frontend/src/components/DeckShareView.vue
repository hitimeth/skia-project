<template>
  <div class="menu-style-container">
    <header class="main-banner-container">
      <div class="banner-inner">
        <div class="header-category-nav">
          <div class="nav-grid" v-show="isHeaderNavOpen">
            <button v-for="cat in fixedCategories" :key="cat" @click="scrollToCategory(cat)" class="nav-link">
              {{ cat }}
              <span v-if="hasNewPost(cat)" class="new-badge">N</span>
            </button>
          </div>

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
                  <!-- 1. 카드 상단 -->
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

                  <!-- 3. 덱 코드 리스트 -->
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

                  <!-- 4. 댓글 목록(상시 노출) & 입력 폼(토글) -->
                  <div class="deck-comment-section">
                    <div class="comment-summary-bar">
                      <span class="comment-count-label">
                        💬 댓글 {{ getCommentCount(deck) }}
                      </span>
                      <button
                        type="button"
                        class="btn-toggle-comments"
                        @click="toggleCommentForm(deck.board_id)"
                      >
                        {{ openCommentForms[deck.board_id] ? '닫기 ▲' : '댓글 쓰기' }}
                      </button>
                    </div>

                    <div
                      v-if="(commentsByBoard[deck.board_id] || []).length > 0"
                      class="comment-list"
                    >
                    <div
                        v-for="comment in commentsByBoard[deck.board_id]"
                        :key="comment.comment_id"
                        class="comment-item"
                        :class="{ 'is-reply': comment.parent_id !== null }"
                      >
                        <div class="comment-author-row">
                          <span v-if="comment.parent_id !== null" class="reply-arrow">↳</span>
                          <span class="comment-nickname">{{ comment.nickname }}</span>
                        </div>

                        <p class="comment-content">{{ comment.content }}</p>

                        <div class="comment-meta-right">
                          <span class="comment-time">{{ comment.created_at }}</span>
                          <button
                            type="button"
                            class="btn-reply-trigger"
                            @click="startReply(deck.board_id, comment)"
                          >
                            ↩ 답글
                          </button>
                          <button
                            type="button"
                            class="btn-card-delete"
                            @click="deleteComment(deck.board_id, comment.comment_id)"
                          >
                            X
                          </button>
                        </div>
                      </div>     
                    </div>

                    <!-- 댓글 입력창 (토글) -->
                    <div v-if="openCommentForms[deck.board_id]" class="comment-panel">
                      <div v-if="replyTargetByBoard[deck.board_id]" class="reply-target-bar">
                        <span>
                          <strong>{{ replyTargetByBoard[deck.board_id].nickname }}</strong>님에게 답글 작성 중
                        </span>
                        <button
                          type="button"
                          class="btn-cancel-reply"
                          @click="cancelReply(deck.board_id)"
                        >
                          취소
                        </button>
                      </div>

                      <form
                        class="comment-form"
                        @submit.prevent="submitComment(deck.board_id)"
                      >
                        <div class="comment-nick-row">
                          <label class="comment-nick-label">닉네임 (선택)</label>
                          <input
                            type="text"
                            v-model="commentNickname"
                            maxlength="30"
                            placeholder="닉네임 (미입력 시 익명)"
                            class="comment-nick-input"
                          />
                        </div>

                        <div class="comment-input-row">
                          <textarea
                            :ref="'commentInput-' + deck.board_id"
                            v-model="commentDrafts[deck.board_id]"
                            rows="2"
                            maxlength="500"
                            placeholder="댓글을 입력하세요..."
                            class="comment-textarea"
                          ></textarea>
                          <button
                            type="submit"
                            class="btn-comment-submit"
                            :disabled="submittingComments[deck.board_id]"
                          >
                            등록
                          </button>
                        </div>
                        <div class="comment-helper-text">
                          ※ 닉네임 미입력 시 '익명'으로 등록됩니다.
                        </div>
                      </form>
                    </div>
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
      isHeaderNavOpen: true,
      isFormVisible: false,
      commentNickname: localStorage.getItem('deck_comment_nickname') || '',
      openCommentForms: {},
      submittingComments: {},
      commentsByBoard: {},
      commentDrafts: {},
      replyTargetByBoard: {},
      deckForm: {
        board_id: '', category: '깊은밤의악몽', log_date: '', title: '',
        char_buff_summary: '', content: '',
        existing_image_url: '', existing_image_url2: '', existing_image_url3: '',
        deck_content1: '', deck_content2: '', deck_content3: ''
      },
      fixedCategories: [
        "딜량", "참고", "깊은밤의악몽", "천상결투장", "신기루탑", "스테이지", "악몽조각", "악몽스테이지",
        "일반결투장", "상급결투장", "보스전", "일일던전", "운명의굴레",
        "승천의탑", "심연탐사", "혼돈", "하드보스", "강림의날", "쿠폰"
      ]
    };
  },
  mounted() {
    this.fetchDeckPosts();
    window.addEventListener('scroll', this.handleScroll);

    const lastMenu = localStorage.getItem('last_active_menu');
    const savedForm = localStorage.getItem('temp_deck_form');

    if (lastMenu === 'deck_share' && savedForm) {
      try {
        const parsedForm = JSON.parse(savedForm);
        this.deckForm = parsedForm;
        this.isEditMode = !!parsedForm.board_id;
      } catch (e) {
        console.error("복원 실패:", e);
      }
    }
  },
  watch: {
    commentNickname(val) {
      localStorage.setItem('deck_comment_nickname', val || '');
    },
    deckForm: {
      deep: true,
      handler(newForm) {
        localStorage.setItem('temp_deck_form', JSON.stringify(newForm));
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
        const rows = await res.json();
        this.decks = rows;

        const nextComments = {};
        rows.forEach(deck => {
          nextComments[deck.board_id] = Array.isArray(deck.comments) ? deck.comments : [];
        });
        this.commentsByBoard = nextComments;
      } catch (err) {
        console.error("데이터 로드 실패:", err);
      }
    },

    getCommentCount(deck) {
      const loaded = this.commentsByBoard[deck.board_id];
      if (loaded) return loaded.length;
      return deck.comment_count ?? 0;
    },

    toggleCommentForm(boardId) {
      const nextOpen = !this.openCommentForms[boardId];
      this.openCommentForms[boardId] = nextOpen;

      if (!nextOpen) {
        delete this.replyTargetByBoard[boardId];
        return;
      }

      this.$nextTick(() => {
        const refEl = this.$refs['commentInput-' + boardId];
        const input = Array.isArray(refEl) ? refEl[0] : refEl;
        if (input) input.focus();
      });
    },

    async fetchComments(boardId) {
      try {
        const res = await fetch(`${this.BASE_URL}/api/decks/${boardId}/comments`);
        if (!res.ok) throw new Error('조회 실패');
        this.commentsByBoard[boardId] = await res.json();
      } catch (err) {
        console.error('댓글 로드 실패:', err);
        alert('댓글을 불러오지 못했습니다.');
      }
    },

    startReply(boardId, comment) {
      this.openCommentForms[boardId] = true;
      this.replyTargetByBoard[boardId] = {
        comment_id: comment.comment_id,
        nickname: comment.nickname
      };

      this.$nextTick(() => {
        const refEl = this.$refs['commentInput-' + boardId];
        const input = Array.isArray(refEl) ? refEl[0] : refEl;
        if (input) input.focus();
      });
    },

    cancelReply(boardId) {
      delete this.replyTargetByBoard[boardId];
    },

    async submitComment(boardId) {
      const content = (this.commentDrafts[boardId] || '').trim();
      if (!content) {
        alert('댓글 내용을 입력해 주세요.');
        return;
      }
      if (this.submittingComments[boardId]) return;

      this.submittingComments[boardId] = true;
      const replyTarget = this.replyTargetByBoard[boardId];

      try {
        const res = await fetch(`${this.BASE_URL}/api/decks/${boardId}/comments`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nickname: this.commentNickname,
            content,
            parent_id: replyTarget ? replyTarget.comment_id : null
          })
        });

        const data = await res.json();
        if (!res.ok) {
          alert(data.error || '댓글 등록에 실패했습니다.');
          return;
        }

        this.commentDrafts[boardId] = '';
        delete this.replyTargetByBoard[boardId];
        this.openCommentForms[boardId] = false;
        await this.fetchComments(boardId);

        const targetDeck = this.decks.find(d => d.board_id === boardId);
        if (targetDeck) {
          targetDeck.comment_count = this.commentsByBoard[boardId].length;
        }
      } catch (err) {
        console.error('댓글 등록 실패:', err);
        alert('댓글 등록 중 오류가 발생했습니다.');
      } finally {
        this.submittingComments[boardId] = false;
      }
    },

    async deleteComment(boardId, commentId) {
      if (!confirm('삭제하시겠습니까?')) return;

      try {
        const res = await fetch(
          `${this.BASE_URL}/api/decks/${boardId}/comments/${commentId}`,
          { method: 'DELETE' }
        );
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || '댓글 삭제에 실패했습니다.');
          return;
        }

        if (this.replyTargetByBoard[boardId]?.comment_id === commentId) {
          delete this.replyTargetByBoard[boardId];
        }

        await this.fetchComments(boardId);
        const targetDeck = this.decks.find(d => d.board_id === boardId);
        if (targetDeck) {
          targetDeck.comment_count = this.commentsByBoard[boardId].length;
        }
      } catch (err) {
        console.error('댓글 삭제 실패:', err);
        alert('댓글 삭제 중 오류가 발생했습니다.');
      }
    },

    getSortedDecksByCategory(category) {
      return this.decks
        .filter(deck => deck.category === category)
        .sort((a, b) => {
          const dateA = a.log_date || '';
          const dateB = b.log_date || '';

          if (dateA !== dateB) {
            return dateB.localeCompare(dateA);
          }

          return b.board_id - a.board_id;
        });
    },

    scrollToCategory(category) {
      const targetArray = this.$refs['cat-' + category];
      if (targetArray && targetArray.length > 0) {
        const element = targetArray[0];
        const header = document.querySelector('.main-banner-container');
        const headerOffset = header ? header.offsetHeight + 60 : 200;
        const elementPosition = element.getBoundingClientRect().top + window.scrollY;
        const offsetPosition = elementPosition - headerOffset;

        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth'
        });
      }
    },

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
        navigator.clipboard.writeText(text).catch(() => {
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
        if (!document.execCommand('copy')) {
          alert('복사에 실패했습니다.');
        }
      } catch (err) {
        alert('복사 중 오류가 발생했습니다.');
      }
      document.body.removeChild(textArea);
    },

    triggerImageOnlyUpload() {
      this.deckForm.category = "덱이미지";
      if (!this.deckForm.title) this.deckForm.title = "추천 배치도 파일";
      alert("분류가 [덱이미지] 모드로 전환되었습니다.");
    },

    formatLogDate() {
      if (!this.deckForm.log_date) return;

      let val = String(this.deckForm.log_date).replace(/[^\d/]/g, '').trim();
      let year = '';
      let month = '';
      let day = '';

      if (val.includes('/')) {
        const parts = val.split('/');
        if (parts.length >= 3 && parts[0] && parts[1] && parts[2]) {
          year = parts[0].length === 2 ? `20${parts[0]}` : parts[0].slice(0, 4);
          month = parts[1].slice(0, 2).padStart(2, '0');
          day = parts[2].slice(0, 2).padStart(2, '0');
        } else {
          return;
        }
      } else {
        if (val.length === 8) {
          year = val.substring(0, 4);
          month = val.substring(4, 6);
          day = val.substring(6, 8);
        } else if (val.length === 6) {
          year = `20${val.substring(0, 2)}`;
          month = val.substring(2, 4);
          day = val.substring(4, 6);
        } else {
          return;
        }
      }

      const y = parseInt(year, 10);
      const m = parseInt(month, 10);
      const d = parseInt(day, 10);

      if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
        this.deckForm.log_date = '';
        return;
      }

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
      if (!confirm('정말 삭제하시겠습니까?')) return;
      try {
        const res = await fetch(`${this.BASE_URL}/api/decks/${boardId}`, { method: 'DELETE' });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          alert(data.error || `삭제에 실패했어요. (${res.status})`);
          return;
        }
        await this.fetchDeckPosts();
      } catch (err) {
        console.error("삭제 실패:", err);
        alert('삭제 중 오류가 발생했어요.');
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

    hasNewPost(category) {
      const categoryDecks = this.decks.filter(deck => deck.category === category);
      if (categoryDecks.length === 0) return false;

      const now = new Date();
      const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);
      const sevenDaysAgo = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7, 0, 0, 0);

      return categoryDecks.some(deck => {
        if (!deck.log_date) return false;

        const parts = deck.log_date.split(/[-/]/).map(num => parseInt(num, 10));
        let postDate;

        if (parts.length === 3) {
          const [year, month, day] = parts;
          if (!year || !month || !day) return false;
          postDate = new Date(year, month - 1, day);
        } else if (parts.length === 2) {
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
};
</script>

<style scoped>
.flex-container {
  display: flex;
  position: relative;
  width: 100%;
  min-height: calc(100vh - 150px);
  overflow: hidden;
}

.main-banner-container {
  position: sticky;
  top: 70px;
  z-index: 90;
  background-color: #1a1a1a;
}

.grid-section {
  flex: 1;
  width: 100%;
}

.form-section-drawer {
  position: fixed;
  top: 135px;
  right: -450px;
  width: 400px;
  background: #ffffff;
  box-shadow: -5px 0 20px rgba(0, 0, 0, 0.08);
  z-index: 990;
  padding: 24px 20px;
  box-sizing: border-box;
  max-height: calc(100vh - 160px);
  overflow-y: auto;
  transition: right 0.3s ease-in-out;
}

.form-section-drawer.is-open {
  right: 0;
}

.form-backdrop {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.3);
  z-index: 99;
}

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

.btn-toggle-floating {
  position: fixed;
  right: 24px;
  z-index: 998;
  padding: 12px 20px;
  background-color: #e67e22;
  color: white;
  border: none;
  border-radius: 24px;
  font-size: 13px;
  font-weight: bold;
  cursor: pointer;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  transition: all 0.2s ease;
}
.btn-toggle-floating:hover {
  background-color: #d35400;
}

.deck-list-wrapper { display: flex; flex-direction: column; gap: 25px; }
.category-block { background: white; border-radius: 12px; padding: 20px; border: 1px solid #eaeae8; }
.category-title-box { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; border-bottom: 2px solid #1a1a1a; padding-bottom: 8px; }

.btn-toggle-nav {
  order: -1;
  align-self: flex-end;
  background: #222222;
  border: 1px solid #444;
  color: #ccc;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  padding: 2px 8px;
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

.btn-add-category {
  background: #1a1a1a;
  color: white;
  font-size: 10px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 3px;
  border: none;
  cursor: pointer;
  transition: background-color 0.1s ease;
  line-height: 1.2;
}
.btn-add-category:hover {
  background: #e67e22;
}

.category-heading { margin: 0; font-size: 14px; font-weight: 700; color: #1a1a1a; }
.empty-sub-msg { color: #aaa; font-size: 13px; padding: 20px 0; font-style: italic; text-align: center; }

.registration-board-container {
  margin-bottom: 12px;
  border-bottom: 1px solid #edf2f7;
  padding-bottom: 8px;
  text-align: center;
}
.reg-main-title { margin: 0; font-size: 15px; font-weight: 800; color: #1a1a1a; }
.signature-form-layout {
  display: flex;
  flex-direction: column;
  gap: 6px;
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
  padding: 8px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 11px;
  color: #334155;
  background-color: #ffffff;
  box-sizing: border-box;
  outline: none;
}
.input-field-box textarea {
  resize: none;
  min-height: 28px;
  height: 28px;
}

.form-action-button-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}
.btn-black-solid {
  width: 100%;
  padding: 10px;
  font-size: 13px;
  font-weight: 700;
  border-radius: 6px;
  cursor: pointer;
  border: none;
  background-color: #1a1a1a;
  color: #ffffff;
}
.btn-cancel-floating {
  width: 100%;
  padding: 10px;
  background-color: #ffffff;
  color: #dc2626;
  border: 1px solid #fca5a5;
  border-radius: 6px;
  font-weight: 700;
  font-size: 12px;
  cursor: pointer;
}

.header-category-nav {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  width: 100%;
}
.nav-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 6px;
}
.nav-link {
  position: relative;
  background: #2a2a2a;
  border: none;
  color: #fff;
  font-size: 11px;
  padding: 6px 4px;
  border-radius: 4px;
  text-align: center;
  cursor: pointer;
}
.nav-link:hover { background: #e67e22; }

.new-badge {
  position: absolute;
  top: -5px;
  right: -3px;
  background-color: #2a2a2a;
  color: #e67e22;
  font-size: 9px;
  font-weight: 900;
  font-family: 'Arial', sans-serif;
  line-height: 1;
  padding: 2px 4px;
  border-radius: 4px;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.4);
  animation: pulse-glow 2s infinite;
}

.btn-scroll-top {
  position: fixed;
  bottom: 24px;
  right: 24px;
  z-index: 999;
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
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
}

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

.deck-card-item {
  background-color: #f8f7ff;
  border: 1px solid #d4d2f2;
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

.deck-card-header {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
}

.deck-card-top-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
}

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

.deck-action-inline {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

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

.deck-comment-section {
  margin-top: 12px;
  padding-top: 10px;
  border-top: 1px solid #e2e8f0;
}

.comment-summary-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.comment-count-label {
  font-size: 12px;
  font-weight: 700;
  color: #475569;
}

.btn-toggle-comments {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  padding: 3px 8px;
  font-size: 11px;
  font-weight: 700;
  color: #334155;
  cursor: pointer;
  transition: all 0.15s;
}
.btn-toggle-comments:hover {
  background: #f1f5f9;
  border-color: #94a3b8;
}

.comment-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.comment-item {
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: left;
  background: #f8fafc;
  border: 1px solid #edf2f7;
  border-radius: 6px;
  padding: 6px 10px;
}

.comment-item.is-reply {
  margin-left: 18px;
  background: #f1f5f9;
  border-left: 3px solid #94a3b8;
}

.reply-arrow {
  color: #64748b;
  font-weight: bold;
  font-size: 13px;
  flex-shrink: 0;
}

.comment-nickname {
  font-size: 12px;
  font-weight: 800;
  color: #1e293b;
  white-space: nowrap;
  flex-shrink: 0;
}

.comment-content {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.4;
  color: #334155;
  white-space: pre-wrap;
  word-break: break-word;
  flex: 1;
}

.comment-meta-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
  margin-left: auto;
}

.comment-time {
  font-size: 11px;
  color: #94a3b8;
  white-space: nowrap;
}

.btn-reply-trigger {
  background: none;
  border: none;
  padding: 2px 4px;
  font-size: 11px;
  font-weight: 700;
  color: #3b82f6;
  cursor: pointer;
  white-space: nowrap;
}
.btn-reply-trigger:hover {
  text-decoration: underline;
}

.comment-panel {
  margin-top: 8px;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 10px;
}

.reply-target-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #eef2ff;
  border: 1px solid #c7d2fe;
  border-radius: 4px;
  padding: 4px 8px;
  font-size: 11px;
  color: #3730a3;
  margin-bottom: 6px;
}

.btn-cancel-reply {
  background: none;
  border: none;
  color: #dc2626;
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
}

.comment-form {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.comment-nick-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.comment-nick-label {
  font-size: 11px;
  font-weight: 700;
  color: #475569;
  white-space: nowrap;
}

.comment-nick-input {
  max-width: 160px;
  padding: 4px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  font-size: 11px;
}

.comment-input-row {
  display: flex;
  gap: 6px;
}

.comment-textarea {
  flex: 1;
  padding: 6px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  font-size: 11.5px;
  resize: none;
}

.btn-comment-submit {
  padding: 0 12px;
  border: none;
  border-radius: 4px;
  background: #2563eb;
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
}
.btn-comment-submit:hover {
  background: #1d4ed8;
}

.comment-helper-text {
  font-size: 10px;
  color: #94a3b8;
}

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
  .grid-section { order: 2; width: 100%; }
  .category-block { border-radius: 0; border-left: none; border-right: none; padding: 12px; }
}

@media (max-width: 767px) {
  .comment-item {
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 6px;
    padding: 6px 8px;
  }

  .comment-author-row {
    order: 1;
  }

  .comment-nickname {
    font-size: 11.5px;
  }

  .comment-meta-right {
    order: 2;
    margin-left: auto;
    gap: 5px;
  }

  .comment-time {
    font-size: 10.5px;
  }

  .comment-content {
    order: 3;
    flex: 1 0 100%;
    font-size: 12px;
  }
}

@media (max-width: 600px) {
  .form-section-drawer {
    width: 100%;
    right: -100%;
  }
}
</style>
