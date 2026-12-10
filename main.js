/**
 * 文字のデジタル化と脱力文字化け探偵局 (main.js)
 * 高校「情報I」第3章 体験シミュレーター ＋ 見開き共通テスト演習 ＋ LegoSuite全マシマシ完全体
 */

// ==================== 1. 独立音声エンジン（BGM初期OFF / SE初期ON / preload="none"） ====================
class DetectiveSound {
    constructor() {
        this.ctx = null;
        this.bgmEnabled = false;
        this.seEnabled = true;
        this.currentScene = 'title';
        this.bgmTitle = this._makeAudio('./bgm_title.mp3', 0.25);
        this.bgmMain = this._makeAudio('./bgm_main.mp3', 0.22);
    }

    _makeAudio(src, vol) {
        try {
            const a = new Audio();
            a.preload = 'none';
            a.loop = true;
            a.volume = vol;
            a.src = src;
            return a;
        } catch (_) {
            return null;
        }
    }

    initCtx() {
        if (!this.ctx) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) this.ctx = new Ctx();
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
    }

    setScene(scene) {
        this.currentScene = scene;
        if (!this.bgmEnabled) return;
        const target = scene === 'main' ? this.bgmMain : this.bgmTitle;
        const other = scene === 'main' ? this.bgmTitle : this.bgmMain;
        if (other && !other.paused) other.pause();
        if (target && target.paused) target.play().catch(() => {});
    }

    toggleBgm(btn) {
        this.bgmEnabled = !this.bgmEnabled;
        if (btn) {
            btn.textContent = this.bgmEnabled ? '🎵 BGM:ON' : '🎵 BGM:OFF';
            btn.classList.toggle('is-on', this.bgmEnabled);
        }
        if (this.bgmEnabled) {
            this.initCtx();
            this.setScene(this.currentScene);
        } else {
            if (this.bgmTitle && !this.bgmTitle.paused) this.bgmTitle.pause();
            if (this.bgmMain && !this.bgmMain.paused) this.bgmMain.pause();
        }
    }

    toggleSe(btn) {
        this.seEnabled = !this.seEnabled;
        if (btn) {
            btn.textContent = this.seEnabled ? '🔊 SE:ON' : '🔇 SE:OFF';
            btn.classList.toggle('is-on', this.seEnabled);
        }
        if (this.seEnabled) this.playClick();
    }

    playTone(freq, duration = 0.12, type = 'sine', gainVal = 0.18) {
        if (!this.seEnabled) return;
        this.initCtx();
        if (!this.ctx) return;
        try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, now);
            g.gain.setValueAtTime(gainVal, now);
            g.gain.exponentialRampToValueAtTime(0.001, now + duration);
            osc.connect(g);
            g.connect(this.ctx.destination);
            osc.start(now);
            osc.stop(now + duration);
        } catch (_) {}
    }

    playClick() { this.playTone(760, 0.05, 'triangle', 0.15); }
    playGarble() {
        this.playTone(230, 0.08, 'sawtooth', 0.16);
        setTimeout(() => this.playTone(160, 0.1, 'square', 0.14), 55);
    }
    playSuccess() {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
            setTimeout(() => this.playTone(f, 0.12, 'triangle', 0.2), i * 55);
        });
    }
    playHarisen() {
        this.playTone(170, 0.09, 'sawtooth', 0.22);
        setTimeout(() => this.playTone(540, 0.11, 'square', 0.15), 45);
    }
    playFanfare() {
        const notes = [
            { f: 523.25, t: 0, d: 0.13 },
            { f: 659.25, t: 110, d: 0.13 },
            { f: 783.99, t: 220, d: 0.14 },
            { f: 1046.5, t: 350, d: 0.42 }
        ];
        notes.forEach(n => setTimeout(() => this.playTone(n.f, n.d, 'triangle', 0.24), n.t));
    }
}

const sound = new DetectiveSound();

// ==================== 2. アプリ状態管理 ====================
const state = {
    score: 0,
    combo: 0,
    maxCombo: 0,
    stage: 1,
    cleared: { 1: false, 2: false, 3: false, 4: false },
    s1: { word: 'CAT', sawCafe: false, quizMounted: false },
    s2: { txt: 'おはよう', dec: 'utf-8', sawGarble: false, restored: false, quizMounted: false },
    s3: { sample: 'en', visited: new Set(['en']), quizMounted: false },
    s4: { fixed: false, quizMounted: false }
};

let calloutTimer = null;

function triggerFlash() {
    const f = document.getElementById('det-flash');
    if (!f) return;
    f.classList.add('fire');
    requestAnimationFrame(() => setTimeout(() => f.classList.remove('fire'), 45));
}

function showCallout(main, sub, isMiss = false) {
    const el = document.getElementById('judge-callout');
    const m = document.getElementById('judge-main');
    const s = document.getElementById('judge-sub');
    if (!el || !m || !s) return;
    m.textContent = main;
    s.textContent = sub;
    el.classList.toggle('miss', isMiss);
    el.classList.add('show');
    if (calloutTimer) clearTimeout(calloutTimer);
    calloutTimer = setTimeout(() => el.classList.remove('show'), 1800);
}

function addScore(pts, title, sub) {
    state.score += pts;
    state.combo++;
    if (state.combo > state.maxCombo) state.maxCombo = state.combo;
    updateHud();
    if (title) showCallout(title, sub || `+${pts} PT`, false);
    if (window.detSuite) window.detSuite.syncVisuals();
}

function registerMiss(title, sub) {
    state.combo = 0;
    updateHud();
    if (title) showCallout(title, sub || 'もう一度確認しよう！', true);
}

function setMascotMsg(msg) {
    const el = document.getElementById('lab-mascot-msg');
    if (el) el.textContent = msg;
}

function updateHud() {
    const scEl = document.getElementById('hud-score');
    if (scEl) scEl.textContent = state.score.toLocaleString();
    const doneCnt = Object.values(state.cleared).filter(Boolean).length;
    const prEl = document.getElementById('hud-progress');
    if (prEl) prEl.textContent = `${doneCnt} / 4`;

    for (let i = 1; i <= 4; i++) {
        const tab = document.getElementById(`tab-stage-${i}`);
        const mk = document.getElementById(`mark-s${i}`);
        if (tab) {
            tab.classList.toggle('active', state.stage === i);
            tab.classList.toggle('cleared', state.cleared[i]);
        }
        if (mk) mk.textContent = state.cleared[i] ? '済' : '未';
    }
    const nxt = document.getElementById('btn-next-stage');
    if (nxt) {
        if (state.stage < 4) nxt.textContent = `事件 ${state.stage + 1} へ進む ▶`;
        else nxt.textContent = doneCnt >= 4 ? '🏆 全事件解決＆認定免許証へ！' : '🏆 解決クリア画面を見る';
    }
    const prev = document.getElementById('btn-prev-stage');
    if (prev) prev.disabled = state.stage <= 1;
}

function switchScreen(name) {
    ['title', 'lab', 'clear'].forEach(id => {
        const el = document.getElementById(`screen-${id}`);
        if (el) el.classList.toggle('active', id === name);
    });
    sound.setScene(name === 'lab' ? 'main' : 'title');
    if (name === 'lab') {
        renderCurrentStage();
    } else if (name === 'clear' && window.detSuite) {
        sound.playFanfare();
        window.detSuite.mountClearExtras({
            licenseSlotId: 'clear-license-slot',
            karteSlotId: 'clear-karte-slot',
            stampChipId: 'stamp-synced-chip',
            passcodeSlotId: 'clear-passcode-slot',
            maxCombo: state.maxCombo
        });
    }
}

// ==================== 3. 4大証拠ボード描画 ====================
function mountInlineQuiz(qElId, optsElId, qText, opts, ansIdx, onOk, onNg) {
    const qEl = document.getElementById(qElId);
    const wrap = document.getElementById(optsElId);
    if (!qEl || !wrap) return;
    qEl.textContent = qText;
    wrap.innerHTML = '';
    opts.forEach((txt, idx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chk-opt-btn';
        b.textContent = `${idx + 1}. ${txt}`;
        b.onclick = () => {
            if (idx === ansIdx) {
                b.classList.add('ok');
                wrap.querySelectorAll('button').forEach(x => { x.disabled = true; });
                onOk();
            } else {
                b.classList.add('ng');
                onNg(txt);
            }
        };
        wrap.appendChild(b);
    });
}

// STAGE 1: ASCIIエンコーダ
function renderStage1() {
    const wrap = document.getElementById('s1-ascii-cards');
    if (!wrap) return;
    const chars = state.s1.word.split('');
    wrap.innerHTML = chars.map(ch => {
        const code = ch.charCodeAt(0);
        const hex = code.toString(16).toUpperCase().padStart(2, '0');
        const bin = code.toString(2).padStart(8, '0');
        return `
            <div class="ac-card mono">
                <div class="ac-ch">${ch}</div>
                <div class="ac-hex">${hex}(16)</div>
                <div class="ac-dec">10進: ${code}</div>
                <div class="ac-bin">${bin}</div>
            </div>`;
    }).join('');
}

// STAGE 2: 本物の UTF-8 ⇄ Shift_JIS / EUC-JP 文字化け再現エンジン
function decodeBytesSafely(bytes, encoding) {
    try {
        return new TextDecoder(encoding, { fatal: false }).decode(bytes);
    } catch (_) {
        return '縺翫・繧医≧ (文字化け)';
    }
}

function renderStage2() {
    const bytes = new TextEncoder().encode(state.s2.txt);
    const hexList = Array.from(bytes).map(b => b.toString(16).toUpperCase().padStart(2, '0')).join(' ');
    const decoded = decodeBytesSafely(bytes, state.s2.dec);
    const isGarbled = state.s2.dec !== 'utf-8';

    const dumpEl = document.getElementById('s2-hex-dump');
    const outEl = document.getElementById('s2-decoded-out');
    const badge = document.getElementById('s2-match-badge');
    const foot = document.getElementById('s2-foot');

    if (dumpEl) dumpEl.textContent = `UTF-8生バイト列(${bytes.length}B)：${hexList}`;
    if (outEl) {
        outEl.textContent = decoded;
        outEl.classList.toggle('garbled', isGarbled);
    }
    if (badge) badge.textContent = isGarbled ? `⚠️ 不一致(${state.s2.dec.toUpperCase()}) ➔ 文字化け!` : '✅ 一致(UTF-8) ➔ 正常復元!';
    if (foot) {
        foot.textContent = isGarbled
            ? `💥 UTF-8(3B区切り)のバイト列を ${state.s2.dec.toUpperCase()}(2B区切り) で誤デコードしたため文字化け発生！次は「UTF-8（一致）」へ戻そう！`
            : (state.s2.sawGarble ? '✅ 送信側と受信側の文字コードを UTF-8 で一致させると元の文章が復元された！' : '🔎 まず「Shift_JIS（不一致!）」を押して本物の文字化けを発生させよう！');
    }
}

// STAGE 3: バイト数比較バー
const SAMPLE_DATA = {
    en: {
        label: 'ABCDE（半角英字 5文字）',
        rows: [
            { name: 'ASCII (7bit/1B)', bytes: 5, max: 16, col: '#34D399', note: '1B × 5文字 = 5 B' },
            { name: 'Shift_JIS', bytes: 5, max: 16, col: '#38BDF8', note: '1B × 5文字 = 5 B（ASCII互換）' },
            { name: 'UTF-8 (Unicode)', bytes: 5, max: 16, col: '#FBBF24', note: '1B × 5文字 = 5 B（英数字は軽い！）' },
            { name: 'UTF-16 (Unicode)', bytes: 10, max: 16, col: '#FB7185', note: '2B × 5文字 = 10 B' }
        ]
    },
    ja: {
        label: 'おはよう（日本語 4文字）',
        rows: [
            { name: 'ASCII (7bit)', bytes: 0, max: 16, col: '#64748B', note: '表現不可（英数字・記号128種のみ）' },
            { name: 'Shift_JIS', bytes: 8, max: 16, col: '#38BDF8', note: '2B × 4文字 = 8 B' },
            { name: 'UTF-8 (Unicode)', bytes: 12, max: 16, col: '#FBBF24', note: '3B × 4文字 = 12 B（日本語は主に3B）' },
            { name: 'UTF-16 (Unicode)', bytes: 8, max: 16, col: '#FB7185', note: '2B × 4文字 = 8 B' }
        ]
    },
    em: {
        label: '🍙🍆🔥（絵文字 3個）',
        rows: [
            { name: 'ASCII / Shift_JIS', bytes: 0, max: 16, col: '#64748B', note: '規格外で表現不可！' },
            { name: 'UTF-8 (Unicode)', bytes: 12, max: 16, col: '#FBBF24', note: '4B × 3個 = 12 B（世界中の文字＆絵文字OK!）' },
            { name: 'UTF-16 (Unicode)', bytes: 12, max: 16, col: '#FB7185', note: '4B × 3個 = 12 B' }
        ]
    }
};

function renderStage3() {
    const d = SAMPLE_DATA[state.s3.sample] || SAMPLE_DATA.en;
    const wrap = document.getElementById('s3-byte-bars');
    const lbl = document.getElementById('s3-visited-lbl');
    if (lbl) lbl.textContent = `確認済：${state.s3.visited.size} / 3`;
    if (wrap) {
        wrap.innerHTML = d.rows.map(r => {
            const pct = r.bytes === 0 ? 0 : Math.min(100, Math.round((r.bytes / r.max) * 100));
            return `
                <div class="bb-row">
                    <div class="bb-top"><span>${r.name}</span><span class="mono" style="color:${r.col};">${r.note}</span></div>
                    <div class="bb-track"><div class="bb-fill" style="width:${pct}%; background:${r.col};"></div></div>
                </div>`;
        }).join('');
    }
    if (state.s3.visited.size < 3) {
        const q = document.getElementById('s3-quiz-q');
        if (q) q.textContent = `🔒 まず左の3ボタン（英字・日本語・絵文字）をすべて押してバイト数を比べよう！（${state.s3.visited.size}/3）`;
    } else if (!state.s3.quizMounted) {
        state.s3.quizMounted = true;
        setMascotMsg('3パターン全部比較できたニギ！教科書p.9のテキスト容量計算にチャレンジするニギ！');
        mountInlineQuiz(
            's3-quiz-q', 's3-quiz-opts',
            '🎯 捜査クイズ（教科書p.9例題型）：日本語1文字を2バイトで保存するとき、40字×40行（1ページ）のデータ量は？',
            ['1.6 kB', '3.2 kB', '6.4 kB', '12.8 kB'],
            1,
            () => {
                state.cleared[3] = true;
                sound.playSuccess();
                triggerFlash();
                addScore(400, '事件 3 解決!!', '40×40×2B = 3,200B = 3.2 kB 完全計算 +400');
                setMascotMsg('バッチリニギ！40×40=1,600文字 × 2バイト = 3,200バイト = 3.2 kB だニギ！');
            },
            () => {
                sound.playHarisen();
                registerMiss('掛け算をもう1回ニギ！', '40字 × 40行 ＝ 1,600文字。これに 2バイト を掛けよう！');
            }
        );
    }
}

// STAGE 4: HTML文字化け現場検証
function renderStage4() {
    const st = document.getElementById('s4-html-status');
    const hl = document.getElementById('s4-meta-line');
    const cs = document.getElementById('s4-charset-val');
    const pr = document.getElementById('s4-preview-text');
    if (state.s4.fixed) {
        if (st) st.textContent = '✅ 正常表示に復旧!';
        if (hl) hl.classList.add('fixed');
        if (cs) cs.textContent = 'UTF-8';
        if (pr) { pr.textContent = '🎉 極秘ニュース：明日は休校ではなく情報Iの楽しい授業です！'; pr.classList.remove('garbled'); }
    } else {
        if (st) st.textContent = '⚠️ 文字化け発生中';
        if (hl) hl.classList.remove('fixed');
        if (cs) cs.textContent = 'Shift_JIS';
        if (pr) { pr.textContent = '讌ｵ遘倥ル繝･繝ｼ繧ｹ・壽・譌･縺ｯ莨代∩縺ｧ縺吶・'; pr.classList.add('garbled'); }
    }
}

function renderCurrentStage() {
    for (let i = 1; i <= 4; i++) {
        const p = document.getElementById(`panel-stage-${i}`);
        const b = document.getElementById(`board-s${i}`);
        if (p) p.classList.toggle('active', state.stage === i);
        if (b) b.classList.toggle('hidden', state.stage !== i);
    }
    if (state.stage === 1) renderStage1();
    else if (state.stage === 2) renderStage2();
    else if (state.stage === 3) renderStage3();
    else if (state.stage === 4) renderStage4();
    updateHud();
}

// ==================== 4. 各事件インタラクション ====================
document.querySelectorAll('#board-s1 .mini-chip').forEach(btn => {
    btn.addEventListener('click', () => {
        sound.playClick();
        state.s1.word = btn.dataset.word;
        document.querySelectorAll('#board-s1 .mini-chip').forEach(b => b.classList.toggle('active', b === btn));
        renderStage1();
        if (state.s1.word === 'CAFE' && !state.s1.quizMounted) {
            state.s1.sawCafe = true;
            state.s1.quizMounted = true;
            setMascotMsg('おおっ！C=43, A=41, F=46, E=45 だニギ！この連番ルールでクイズを解読するニギ！');
            mountInlineQuiz(
                's1-quiz-q', 's1-quiz-opts',
                '🔎 暗号解読クイズ：ASCIIで A=41(16) のとき、16進コード「44 4F 47」が表す英単語は？',
                ['CAT（ネコ）', 'DOG（イヌ）', 'BAG（カバン）', 'BED（ベッド）'],
                1,
                () => {
                    state.cleared[1] = true;
                    sound.playSuccess();
                    triggerFlash();
                    addScore(350, '事件 1 解決!!', '44=D, 4F=O, 47=G ➔ DOG 完全解読 +350');
                    setMascotMsg('見事な推理ニギ！A=41から数えて D=44, G=47 だから DOG だニギ！');
                },
                () => {
                    sound.playHarisen();
                    registerMiss('アルファベットを数え直そう！', 'A=41, B=42, C=43, D=44！最初の文字は D だニギ！');
                }
            );
        }
    });
});

document.querySelectorAll('#s2-word-btns .mini-chip').forEach(btn => {
    btn.addEventListener('click', () => {
        sound.playClick();
        state.s2.txt = btn.dataset.txt;
        document.querySelectorAll('#s2-word-btns .mini-chip').forEach(b => b.classList.toggle('active', b === btn));
        renderStage2();
    });
});

document.querySelectorAll('#s2-dec-btns .mini-chip').forEach(btn => {
    btn.addEventListener('click', () => {
        state.s2.dec = btn.dataset.dec;
        document.querySelectorAll('#s2-dec-btns .mini-chip').forEach(b => b.classList.toggle('active', b === btn));
        if (state.s2.dec !== 'utf-8') {
            sound.playGarble();
            state.s2.sawGarble = true;
            setMascotMsg('うわっ！本当に「縺翫・繧医≧」みたいに文字化けしたニギ！次は「UTF-8（一致）」で復元するニギ！');
        } else {
            sound.playClick();
            if (state.s2.sawGarble && !state.s2.quizMounted) {
                state.s2.restored = true;
                state.s2.quizMounted = true;
                sound.playSuccess();
                setMascotMsg('綺麗に復元できたニギ！文字化けの正体をクイズでビシッと回答するニギ！');
                mountInlineQuiz(
                    's2-quiz-q', 's2-quiz-opts',
                    '🔎 捜査クイズ：文字化けが発生する根本的な原因として最も適当なものはどれ？',
                    [
                        'エンコードとデコードの文字コード規格が異なる',
                        '半角英数字と半角数字が1文に混ざっているため',
                        'ネットワーク回線の速度が極端に遅くなったため',
                        'ディスプレイの解像度がフルHD未満であるため'
                    ],
                    0,
                    () => {
                        state.cleared[2] = true;
                        sound.playSuccess();
                        triggerFlash();
                        addScore(350, '事件 2 解決!!', 'エンコード≠デコード＝文字化け 完全証明 +350');
                        setMascotMsg('名推理ニギ！符号化(エンコード)と復号(デコード)の文字コードが食い違うと文字化けするニギ！');
                    },
                    () => {
                        sound.playHarisen();
                        registerMiss('犯人が違うニギ！', 'UTF-8で作ったバイト列をShift_JISで読んだから化けたニギ！');
                    }
                );
            }
        }
        renderStage2();
    });
});

document.querySelectorAll('#s3-sample-btns .mini-chip').forEach(btn => {
    btn.addEventListener('click', () => {
        sound.playClick();
        state.s3.sample = btn.dataset.sm;
        state.s3.visited.add(btn.dataset.sm);
        document.querySelectorAll('#s3-sample-btns .mini-chip').forEach(b => b.classList.toggle('active', b === btn));
        renderStage3();
    });
});

const fixBtn = document.getElementById('btn-s4-fix-utf8');
const brkBtn = document.getElementById('btn-s4-break');
if (fixBtn) {
    fixBtn.addEventListener('click', () => {
        state.s4.fixed = true;
        sound.playSuccess();
        triggerFlash();
        renderStage4();
        setMascotMsg('うおお！charset="UTF-8" に直した瞬間、文字化けが一瞬で直ったニギ！最終クイズに答えるニギ！');
        if (!state.s4.quizMounted) {
            state.s4.quizMounted = true;
            mountInlineQuiz(
                's4-quiz-q', 's4-quiz-opts',
                '🔎 最終クイズ：世界中の言語や絵文字を統一的に扱え、Web標準(meta charset)で使われる文字コードは？',
                ['ASCII（7ビット）', 'Shift_JIS（2バイト）', 'UTF-8（Unicode）', 'EUC-JP（UNIX用）'],
                2,
                () => {
                    state.cleared[4] = true;
                    sound.playFanfare();
                    triggerFlash();
                    addScore(500, 'ALL 4 CASES CLOSED!!', '文字コード＆文字化け完全解決 +500');
                    setMascotMsg('全4事件コンプリートだニギ！！右下のボタンから名探偵認定免許証を受け取るニギ！');
                },
                () => {
                    sound.playHarisen();
                    registerMiss('HTMLの先頭タグを見よう！', '世界中の文字と絵文字に対応し、Web標準で使われるUnicode符号化方式は？');
                }
            );
        }
    });
}
if (brkBtn) {
    brkBtn.addEventListener('click', () => {
        sound.playGarble();
        state.s4.fixed = false;
        renderStage4();
    });
}

// ステージ切替
document.querySelectorAll('.stage-tab').forEach(t => {
    t.addEventListener('click', () => {
        sound.playClick();
        state.stage = Number(t.dataset.stage);
        renderCurrentStage();
    });
});
const prevStageBtn = document.getElementById('btn-prev-stage');
if (prevStageBtn) {
    prevStageBtn.addEventListener('click', () => {
        if (state.stage > 1) { sound.playClick(); state.stage--; renderCurrentStage(); }
    });
}
const nextStageBtn = document.getElementById('btn-next-stage');
if (nextStageBtn) {
    nextStageBtn.addEventListener('click', () => {
        sound.playClick();
        if (state.stage < 4) { state.stage++; renderCurrentStage(); }
        else switchScreen('clear');
    });
}

// ==================== 5. 虎の巻モーダル ====================
function openGuideModal() {
    sound.playClick();
    let bd = document.getElementById('det-guide-modal');
    if (!bd) {
        bd = document.createElement('div');
        bd.id = 'det-guide-modal';
        bd.className = 'lego-modal-backdrop';
        bd.innerHTML = `
            <div class="lego-modal-window lego-modal-wide" role="dialog" aria-modal="true">
                <div class="lego-modal-header">
                    <h3>📖 文字のデジタル化・文字コード＆文字化け 必勝虎の巻</h3>
                    <button type="button" class="lego-modal-close" data-close="1">✖</button>
                </div>
                <div class="lego-modal-body" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:12px;">
                    <div class="ls-rescue-card">
                        <strong>① ASCIIコード（7ビット＝128文字）</strong>
                        ・英数字・記号・<b>制御コード</b>(00〜1F, 7F：改行LF=0A・復帰CR=0D等)を規定。<br>
                        ・<code>'0'=30(16)</code>、<code>'A'=41(16)</code>、<code>'a'=61(16)</code> から1ずつ連番！
                    </div>
                    <div class="ls-rescue-card">
                        <strong>② 日本語コード vs Unicode（UTF-8）</strong>
                        ・<b>Shift_JIS</b>：ASCII(1B)＋日本語(2B)を混在できる日本向け規格。<br>
                        ・<b>Unicode (UTF-8)</b>：世界中の文字・絵文字を統一表現！可変長（英数1B・日本語主に3B・絵文字4B）。
                    </div>
                    <div class="ls-rescue-card">
                        <strong>③ 文字化けの正体（エンコード≠デコード）</strong>
                        ・<b>エンコード</b>＝文字→ビット列 ／ <b>デコード</b>＝ビット列→文字。<br>
                        ・UTF-8のデータをShift_JIS等で誤デコードすると文字化け！HTMLは <code>&lt;meta charset="UTF-8"&gt;</code> で指定！
                    </div>
                    <div class="ls-rescue-card">
                        <strong>④ テキストデータ量の計算公式</strong>
                        ・データ量(B) ＝ 1文字のバイト数 × 文字数。<br>
                        ・例：2B × 40字 × 40行 ＝ 3,200 B ＝ <b>3.2 kB</b>（1 kB = 1,000 B）。
                    </div>
                </div>
                <div class="lego-modal-footer">
                    <button type="button" class="lego-tab-btn" data-close="1">閉じる</button>
                </div>
            </div>`;
        document.body.appendChild(bd);
        bd.addEventListener('click', (e) => {
            if (e.target === bd || e.target.dataset.close === '1') {
                sound.playClick();
                bd.classList.remove('active');
            }
        });
    }
    bd.classList.add('active');
}

// ==================== 6. LegoSuite 全マシマシ完全体統合 ====================
const detSuite = LegoSuite.create({
    appId: 'ch3-mojibake',
    appTitle: '文字のデジタル化と脱力文字化け探偵局',
    unitTitle: '文字のデジタル化・文字コード＆文字化け',
    shortUnit: '文字コード',
    chapter: 3,
    charName: '虚無おにぎり探偵＆ナス助手',
    mascotSrc: './mojibake_avatar.jpg',
    mascotQuote: 'ASCIIは7bit(128種)、文字化けはエンコード≠デコード、Web標準はUTF-8！これで事件解決ニギ！',
    passcode: '文字化けの犯人はエンコードとデコードの不一致だニギ',
    sound,
    showBitHelper: true,
    getScore: () => state.score,
    addScore,
    onMiss: registerMiss,
    jobLadder: [
        { minScore: 0, title: '時給1,100円 捜査見習い' },
        { minScore: 900, title: 'ASCII解読主任' },
        { minScore: 2200, title: 'Unicode特捜部長' },
        { minScore: 4000, title: '名誉コタツ名探偵長' }
    ],
    epithets: [
        '文字化けを0.5秒で復号する虚無名探偵',
        'ASCIIの41(16)を暗記する暗号の鬼',
        'UTF-8とShift_JISを見抜く捜査の天才',
        '制御コード0A・0Dまで見通す千里眼おにぎり'
    ],
    onSyncVisuals: (accEmoji, jobTitle) => {
        document.querySelectorAll('.js-char-acc').forEach(el => { el.textContent = accEmoji; });
        document.querySelectorAll('.js-char-job').forEach(el => { el.textContent = jobTitle; });
        const hj = document.getElementById('hud-job');
        if (hj) hj.textContent = jobTitle;
    },
    cramFormulas: [
        { head: '① ASCIIコード（7bit＝128文字）', body: '英数字・記号・制御コード(改行0A/復帰0D等)を規定！ 0=30(16), A=41(16), a=61(16) から連番！' },
        { head: '② 日本語コード vs Unicode (UTF-8)', body: 'Shift_JIS＝ASCII(1B)+日本語(2B) ／ UTF-8＝世界中の文字＆絵文字対応(英数1B・日本語3B・絵文字4B)！' },
        { head: '③ 文字化けの原因＆Web防止策', body: 'エンコード(符号化)とデコード(復号)の規格不一致で発生！HTMLは <meta charset="UTF-8"> で一致！' },
        { head: '④ テキストデータ量計算（教科書p.9）', body: '容量(B)＝1文字のバイト数×文字数（例：日本語2B×40字×40行＝3,200B＝3.2kB）！' }
    ],

    // 誤答パターン別『つまずき病名カルテ』
    diagnoseMistake: (q) => {
        if (q.diagId === 'ascii') {
            return { id: 'ascii_bit', name: 'ASCIIビット数＆連番ズレ病', tip: 'ASCIIは7bit(=128種)！A=41(16)からB=42, C=43…と1ずつ増え、小文字a=61(16)は+20(16)！' };
        }
        if (q.diagId === 'enc_dec') {
            return { id: 'enc_dec_flip', name: 'エンコード・デコード逆転病', tip: 'エンコード＝文字→0と1(符号化)、デコード＝0と1→文字(復号)！両者が違うと文字化け！' };
        }
        if (q.diagId === 'unicode') {
            return { id: 'utf_sjis_mix', name: 'Shift_JIS・UTF-8混同病', tip: '日本向け2B拡張がShift_JIS、世界中の文字・絵文字対応のWeb標準がUnicode(UTF-8)！' };
        }
        if (q.diagId === 'byte_calc') {
            return { id: 'txt_byte', name: 'テキスト容量掛け算ミス病', tip: '文字数 × 1文字バイト数（英数1B、Shift_JIS日本語2B、UTF-8日本語3B）を指差し計算！' };
        }
        return { id: 'char_core', name: '文字コードうっかり病', tip: '制御コード(改行0A/復帰0D)とmeta charset="UTF-8"を虎の巻で確認しよう！' };
    },

    // 厳選2類題（見開き2カラム共通テスト実戦演習）
    problemSets: [
        {
            shortName: '類題1（基本）：ASCII・制御コード＆Unicode編',
            badge: '7空欄 · 教科書3章p.8-9完全対応',
            rescueSteps: [
                { head: 'STEP 1：ASCIIの基本', body: '<b>7ビット（128文字）</b>。<code>A=41(16)</code> から1ずつ連番（B=42, C=43, D=44, E=45）。' },
                { head: 'STEP 2：制御コード＆日本語', body: '改行(0A)や復帰(0D)など画面に出ない命令＝<b>制御コード</b>。ASCII＋日本語＝<b>Shift_JIS</b>。' },
                { head: 'STEP 3：UnicodeとWeb標準', body: '世界中の文字を統一＝<b>Unicode</b>。可変長でWeb標準の符号化方式が<b>UTF-8</b>！' }
            ],
            passageHtml: `
                <p>文字や記号を2進数と対応づける規則を文字コードという（<strong>図1・表1</strong>）。英数字や記号などを7ビット（最大 <span class="ls-blank-chip" id="ls-chip-0">ア</span> 文字）で表す代表的なコード体系を <span class="ls-blank-chip" id="ls-chip-1">イ</span> という。この体系では <code>00(16)〜1F(16)</code> や <code>7F(16)</code> に、改行（<code>0A</code>）や復帰（<code>0D</code>）など表示を伴わない命令を表す <span class="ls-blank-chip" id="ls-chip-2">ウ</span> が割り当てられている。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">🔎 図1：文字コード捜査ファイル ＆ 表1：ASCII 16進コード抜粋表（教科書3章p.8）</div>
                    <div class="ls-img-figure">
                        <img src="./mojibake_hero.jpg" alt="文字化け探偵局の捜査ボード" class="ls-img-thumb">
                        <table class="ls-table">
                            <thead><tr><th>16進コード</th><th>0A / 0D</th><th>30</th><th>41</th><th>42</th><th>43</th><th>44</th><th>［エ］</th><th>61</th></tr></thead>
                            <tbody>
                                <tr><td><b>文字・機能</b></td><td class="hl-blank">［ウ］</td><td>'0'</td><td>'A'</td><td>'B'</td><td>'C'</td><td>'D'</td><td class="hl-blank">'E'</td><td>'a'</td></tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                <p><strong>表1</strong>より、<span class="ls-blank-ref" data-ref="1">イ</span> では <code>'A'</code> が <code>41(16)</code> から1ずつ増えるため、<code>'E'</code> は <span class="ls-blank-chip" id="ls-chip-3">エ</span> である。日本語のように文字数が多い言語では1バイトでは足りないため、<strong>表2</strong>のとおり日本では <span class="ls-blank-ref" data-ref="1">イ</span> と2バイト日本語を混在させた <span class="ls-blank-chip" id="ls-chip-4">オ</span> などが使われてきた。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">🌍 表2：主要文字コード規格と1文字バイト数の比較表</div>
                    <table class="ls-table">
                        <thead><tr><th>規格名</th><th>対象文字</th><th>英数字</th><th>日本語</th><th>絵文字</th></tr></thead>
                        <tbody>
                            <tr><td class="hl-blank">［イ］ (7bit)</td><td>英数字・記号・制御（最大［ア］種）</td><td>1 B</td><td>不可</td><td>不可</td></tr>
                            <tr><td class="hl-blank">［オ］</td><td>ASCII ＋ 日本語（2B拡張）</td><td>1 B</td><td>2 B</td><td>一部のみ</td></tr>
                            <tr><td class="hl-blank">［カ］ (［キ］)</td><td>世界中の言語・絵文字を統一</td><td>1 B</td><td>主に 3 B</td><td>4 B</td></tr>
                        </tbody>
                    </table>
                </div>

                <p>現在では世界中の文字や絵文字を統一的に扱う <span class="ls-blank-chip" id="ls-chip-5">カ</span> が普及しており、中でも英数字1バイト・日本語主に3バイトの可変長でWeb標準となっている符号化方式が <span class="ls-blank-chip" id="ls-chip-6">キ</span> である。</p>`,
            blanks: [
                {
                    label: 'ア', title: '7ビットのASCIIコードで表せる最大の文字数', diagId: 'ascii',
                    opts: ['64', '128', '256', '512'], ans: 1,
                    hint: '7ビットなので 2 の 7 乗を計算しよう！（2^8=256 と混同注意！）',
                    exp: '2<sup>7</sup> = <strong>128文字</strong>です！'
                },
                {
                    label: 'イ', title: '英数字や記号を7ビットで表す代表的な文字コード', diagId: 'ascii',
                    opts: ['ASCII', 'Shift_JIS', 'EUC-JP', 'UTF-16'], ans: 0,
                    hint: 'アメリカ規格協会が定めた7ビット基本文字コード！',
                    exp: '英数字・記号・制御コードを7ビットで表す基本規格を <strong>ASCII（アスキー）</strong> といいます。'
                },
                {
                    label: 'ウ', title: '改行(0A)や復帰(0D)など文字として表示されない命令コード', diagId: 'ascii',
                    opts: ['制御コード', 'カラーコード', 'エラーコード', 'ハフマン符号'], ans: 0,
                    hint: '画面やプリンタの動きを「制御」するためのコード！',
                    exp: '改行・復帰・タブ・削除など機器の動作を指示するコードを<strong>制御コード</strong>といいます。'
                },
                {
                    label: 'エ', title: 'ASCIIで A=41(16) のとき大文字 E の16進コード', diagId: 'ascii',
                    opts: ['43(16)', '44(16)', '45(16)', '65(16)'], ans: 2,
                    hint: 'A=41, B=42, C=43, D=44… 次の E は？',
                    exp: 'A(41) → B(42) → C(43) → D(44) → E = <strong>45(16)</strong> です！'
                },
                {
                    label: 'オ', title: 'ASCIIと日本語(2バイト)を混在利用できるよう拡張された規格', diagId: 'unicode',
                    opts: ['Shift_JIS', 'ASCII', 'UTF-32', 'JPEG'], ans: 0,
                    hint: 'JISコードを「シフト（拡張）」させてASCIIと日本語を両立した日本定番コード！',
                    exp: 'ASCIIと日本語を混在できるようJISを拡張した文字コードが <strong>Shift_JIS（シフトJIS）</strong> です。'
                },
                {
                    label: 'カ', title: '世界中の文字体系や絵文字を統一的に扱う国際文字規格', diagId: 'unicode',
                    opts: ['Unicode', 'Shift_JIS', 'ASCII', 'EUC-JP'], ans: 0,
                    hint: '世界中の文字を「統一（Uni-）」して1つのコード体系にまとめたもの！',
                    exp: '世界中の文字を統一的に扱う文字規格が <strong>Unicode（ユニコード）</strong> です。'
                },
                {
                    label: 'キ', title: '英数字1バイト・日本語主に3バイトの可変長でWeb標準の符号化方式', diagId: 'unicode',
                    opts: ['UTF-8', 'UTF-32', 'Shift_JIS', 'ASCII'], ans: 0,
                    hint: 'HTMLの <meta charset="〇〇"> で世界標準として書かれる可変長方式！',
                    exp: 'ASCIIと互換性があり英数字1B・日本語3B・絵文字4Bの可変長で扱う <strong>UTF-8</strong> がWeb標準です。'
                }
            ]
        },
        {
            shortName: '類題2（応用）：文字化け原因・HTML指定＆テキスト容量計算編',
            badge: '6空欄 · 教科書2章・3章横断型',
            rescueSteps: [
                { head: 'STEP 1：符号化と復号', body: '文字→ビット列＝<b>エンコード</b>、ビット列→文字＝<b>デコード</b>。規格不一致で<b>文字化け</b>！' },
                { head: 'STEP 2：HTML文字コード宣言', body: '<code>&lt;head&gt;</code> 内に <code>&lt;meta charset="UTF-8"&gt;</code> を書く！' },
                { head: 'STEP 3：混在テキスト容量計算', body: '半角英数字は1B、Shift_JIS日本語は2B、UTF-8日本語は3Bでそれぞれ掛け算して足す！' }
            ],
            passageHtml: `
                <p><strong>図1</strong>のとおり、文字データを0と1のバイト列に変換する処理を <span class="ls-blank-chip" id="ls-chip-0">ア</span> といい、そのバイト列を元の文字へ戻す処理を <span class="ls-blank-chip" id="ls-chip-1">イ</span> という。UTF-8 で保存したファイルを Shift_JIS として開くと、意図しない文字の羅列になる <span class="ls-blank-chip" id="ls-chip-2">ウ</span> が発生する。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">👾 図1：文字化け発生フロー ＆ 壊れたWebページのHTMLコード図</div>
                    <div class="ls-svg-dark" style="margin-bottom:6px;">
                        <svg viewBox="0 0 520 82" role="img" aria-label="エンコードとデコード不一致による文字化け">
                            <rect x="6" y="12" width="94" height="58" rx="7" fill="#0F172A" stroke="#34D399" stroke-width="1.6"/>
                            <text x="53" y="30" fill="#6EE7B7" font-size="9.5" font-weight="900" text-anchor="middle">原文（送信）</text>
                            <text x="53" y="52" fill="#FFFFFF" font-size="13" font-weight="900" text-anchor="middle">おはよう</text>

                            <text x="138" y="25" fill="#FACC15" font-size="9" font-weight="900" text-anchor="middle">［ア］</text>
                            <text x="138" y="37" fill="#94A3B8" font-size="8.5" font-weight="800" text-anchor="middle">(UTF-8)</text>
                            <text x="138" y="57" fill="#34D399" font-size="16" font-weight="900" text-anchor="middle">▶</text>

                            <rect x="176" y="12" width="144" height="58" rx="7" fill="#1E293B" stroke="#FACC15" stroke-width="1.6"/>
                            <text x="248" y="30" fill="#FEF08A" font-size="9.5" font-weight="900" text-anchor="middle">生バイト列（12B）</text>
                            <text x="248" y="51" fill="#A5F3FC" font-family="JetBrains Mono" font-size="9.5" font-weight="800" text-anchor="middle">E3 81 8A E3 81 AF...</text>

                            <text x="364" y="25" fill="#FB7185" font-size="9" font-weight="900" text-anchor="middle">［イ］</text>
                            <text x="364" y="37" fill="#FECDD3" font-size="8.5" font-weight="800" text-anchor="middle">(Shift_JIS!)</text>
                            <text x="364" y="57" fill="#FB7185" font-size="16" font-weight="900" text-anchor="middle">▶</text>

                            <rect x="408" y="12" width="106" height="58" rx="7" fill="rgba(251,113,133,0.18)" stroke="#FB7185" stroke-width="1.8"/>
                            <text x="461" y="30" fill="#FECDD3" font-size="9.5" font-weight="900" text-anchor="middle">［ウ］発生!</text>
                            <text x="461" y="52" fill="#FB7185" font-size="12.5" font-weight="900" text-anchor="middle">縺翫・繧医≧</text>
                        </svg>
                    </div>
                    <div class="ls-fig-grid2">
                        <div class="ls-code-mock">&lt;html lang="ja"&gt;
&lt;head&gt;
  <strong style="color:#FEF08A;">［エ］  &lt;!-- ← ここにUTF-8宣言! --&gt;</strong>
&lt;/head&gt;
&lt;body&gt;&lt;h1&gt;おはよう&lt;/h1&gt;&lt;/body&gt;</div>
                        <div class="ls-browser-mock">
                            <div class="ls-browser-bar">🌐 https://detective.example/news.html</div>
                            <div class="ls-browser-body">⚠️ 縺翫・繧医≧<br><span style="font-size:0.68rem; color:#CBD5E1;">charset不一致で画面が崩壊中!</span></div>
                        </div>
                    </div>
                </div>

                <p>Webページでこれを防ぐには、<strong>図1</strong>の HTML ヘッダ部（<code>&lt;head&gt;</code> 内）に <span class="ls-blank-chip" id="ls-chip-3">エ</span> のように文字コードを明示する。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">📏 表1：テキストデータ量の計算シート（教科書3章p.9応用）</div>
                    <table class="ls-table">
                        <thead><tr><th>文書条件</th><th>文字数・内訳</th><th>1文字あたり</th><th>合計データ量</th></tr></thead>
                        <tbody>
                            <tr><td>日本語文書（10ページ）</td><td>40文字 × 40行 × 10ページ</td><td>2 B / 文字</td><td class="hl-blank">［オ］（1kB=1,000B）</td></tr>
                            <tr><td>UTF-8 混在テキスト</td><td>半角英数10字 ＋ 日本語10字</td><td>英数1B / 日本語3B</td><td class="hl-blank">［カ］</td></tr>
                        </tbody>
                    </table>
                </div>

                <p><strong>表1</strong>より、日本語1文字2Bで40字×40行×10ページの非圧縮データ量は <span class="ls-blank-chip" id="ls-chip-4">オ</span> となり、半角英数字10文字と日本語10文字を UTF-8 で保存したデータ量は <span class="ls-blank-chip" id="ls-chip-5">カ</span> である。</p>`,
            blanks: [
                {
                    label: 'ア', title: '文字データを0と1のビット列（バイト列）へ変換する処理', diagId: 'enc_dec',
                    opts: ['エンコード', 'デコード', 'サンプリング', 'コンパイル'], ans: 0,
                    hint: 'コード化（符号化）＝ En-code！',
                    exp: '文字などの情報を所定の規則でコード化（符号化）することを<strong>エンコード</strong>といいます。'
                },
                {
                    label: 'イ', title: 'ビット列（バイト列）を元の文字データへ復元する処理', diagId: 'enc_dec',
                    opts: ['エンコード', 'デコード', '量子化処理', 'シフト演算'], ans: 1,
                    hint: 'コードをほどいて元に戻す（復号）＝ De-code！',
                    exp: 'コード化されたデータを元の文字へ戻す（復号する）ことを<strong>デコード</strong>といいます。'
                },
                {
                    label: 'ウ', title: 'エンコードとデコードの文字コード不一致で起きる現象', diagId: 'enc_dec',
                    opts: ['文字化け', '桁落ち誤差', 'ジャギー現象', 'オーバーフロー'], ans: 0,
                    hint: '「おはよう」が「縺翫・繧医≧」のように化けて読めなくなる現象！',
                    exp: '想定と異なる文字コードでデコードすると<strong>文字化け</strong>が起こります。'
                },
                {
                    label: 'エ', title: 'HTMLのhead内で文字コードをUTF-8と明示するタグ（教科書2章p.31）', diagId: 'unicode',
                    opts: [
                        '<meta charset="UTF-8">',
                        '<link charset="UTF-8">',
                        '<font charset="UTF-8">',
                        '<code charset="UTF-8">'
                    ],
                    ans: 0,
                    hint: '文書のメタデータを指定するタグ <meta ...> に charset 属性を書く！',
                    exp: 'HTMLでは <code>&lt;meta charset="UTF-8"&gt;</code> でページの文字コードをブラウザへ伝えます。'
                },
                {
                    label: 'オ', title: '日本語1文字2B・40字×40行×10ページのデータ量（教科書p.9応用）', diagId: 'byte_calc',
                    opts: ['16 kB', '32 kB', '48 kB', '64 kB'], ans: 1,
                    hint: '1ページ = 40×40×2B = 3,200B = 3.2 kB。それが10ページ分で何kB？',
                    exp: '40 × 40 × 2B × 10ページ = 32,000 B ＝ <strong>32 kB</strong>！'
                },
                {
                    label: 'カ', title: '半角英数10文字(1B)＋日本語10文字(3B)のUTF-8データ量', diagId: 'byte_calc',
                    opts: ['20 B', '30 B', '40 B', '60 B'], ans: 2,
                    hint: '英数字 10×1B = 10B、日本語 10×3B = 30B。合計は？',
                    exp: '10 × 1B ＋ 10 × 3B ＝ 10 + 30 ＝ <strong>40 B</strong>！（UTF-8の可変長の特徴！）'
                }
            ]
        },
        {
            shortName: '類題3（2027予想）：UTF-8 可変長3バイト復号 ＆ コードポイント復元',
            badge: '6空欄 · 2026進研6月×2027本試トレンド直撃',
            rescueSteps: [
                { head: 'STEP 1：先頭バイトでバイト数を即判定', body: 'UTF-8は先頭バイトが <code>0...</code>＝1B、<code>110...</code>＝2B、<code>1110...</code>＝<b>3B</b>、<code>11110...</code>＝4B！' },
                { head: 'STEP 2：制御ビットを剥がして16bit連結', body: '<code>1110xxxx 10xxxxxx 10xxxxxx</code> から 4+6+6＝<b>16bit</b> を取り出す。<code>E5 A0 B1</code> → <code>0101 100000 110001</code>！' },
                { head: 'STEP 3：4bitずつ16進数へ直して完成', body: '<code>0101 1000 0011 0001</code> ＝ <code>5 8 3 1</code> → <b>U+5831</b>（漢字「報」）！' }
            ],
            passageHtml: `
                <p>UTF-8は文字の種類に応じて1〜4バイトを使い分ける可変長符号化方式であり、各バイトの先頭制御ビットを見ればバイト数が判別できる（<strong>表1・図1</strong>）。先頭が <code>1110</code> で始まる日本語の漢字は合計 <span class="ls-blank-chip" id="ls-chip-0">ア</span> バイトで構成され、制御ビットを取り除いた残り（4bit＋6bit＋6bit）の計 <span class="ls-blank-chip" id="ls-chip-1">イ</span> ビットがUnicodeのコードポイント本体となる。</p>

                <div class="ls-figure-box">
                    <div class="ls-figure-title">🧩 図1：UTF-8 3バイト列 <code>E5 A0 B1</code> のビット分解 ＆ 表1：先頭ビット規則</div>
                    <div class="ls-fig-grid2">
                        <div class="ls-fig-sub">
                            <div class="ls-fig-cap">図1：制御ビット除去 → 16bit連結 → U+XXXX</div>
                            <svg class="ls-svg-light" viewBox="0 0 264 134" aria-label="UTF-8 3バイト復号図">
                                <rect x="6" y="8" width="80" height="44" rx="5" fill="#dbeafe" stroke="#2563eb" stroke-width="1.5"/>
                                <text x="46" y="23" text-anchor="middle" font-size="8.5" font-weight="800" fill="#1e3a8a">1B目: E5(16)</text>
                                <text x="46" y="37" text-anchor="middle" font-size="8" font-weight="800" fill="#64748b">1110 <tspan fill="#dc2626">［ウ］</tspan></text>
                                <text x="46" y="48" text-anchor="middle" font-size="7" fill="#475569">下4bit抽出</text>

                                <rect x="92" y="8" width="80" height="44" rx="5" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>
                                <text x="132" y="23" text-anchor="middle" font-size="8.5" font-weight="800" fill="#92400e">2B目: A0(16)</text>
                                <text x="132" y="37" text-anchor="middle" font-size="8" font-weight="800" fill="#64748b">10 <tspan fill="#b45309">100000</tspan></text>
                                <text x="132" y="48" text-anchor="middle" font-size="7" fill="#475569">下6bit抽出</text>

                                <rect x="178" y="8" width="80" height="44" rx="5" fill="#dcfce7" stroke="#16a34a" stroke-width="1.5"/>
                                <text x="218" y="23" text-anchor="middle" font-size="8.5" font-weight="800" fill="#14532d">3B目: B1(16)</text>
                                <text x="218" y="37" text-anchor="middle" font-size="8" font-weight="800" fill="#64748b">10 <tspan fill="#15803d">110001</tspan></text>
                                <text x="218" y="48" text-anchor="middle" font-size="7" fill="#475569">下6bit抽出</text>

                                <line x1="46" y1="52" x2="88" y2="74" stroke="#2563eb" stroke-width="1.6"/>
                                <line x1="132" y1="52" x2="132" y2="74" stroke="#d97706" stroke-width="1.6"/>
                                <line x1="218" y1="52" x2="176" y2="74" stroke="#16a34a" stroke-width="1.6"/>

                                <rect x="18" y="76" width="228" height="24" rx="5" fill="#f1f5f9" stroke="#334155" stroke-width="1.4"/>
                                <text x="132" y="92" text-anchor="middle" font-size="8.5" font-weight="900" fill="#0f172a">連結16bit：0101 1000 0011 0001</text>

                                <rect x="52" y="106" width="160" height="22" rx="5" fill="#fee2e2" stroke="#dc2626" stroke-width="1.6"/>
                                <text x="132" y="120" text-anchor="middle" font-size="9" font-weight="900" fill="#991b1b">コードポイント：［オ］（報）</text>
                            </svg>
                        </div>
                        <div class="ls-fig-sub">
                            <div class="ls-fig-cap">表1：UTF-8 バイト構造テンプレート</div>
                            <table class="ls-table">
                                <thead><tr><th>バイト数</th><th>先頭〜後続ビット構造</th><th>有効bit</th></tr></thead>
                                <tbody>
                                    <tr><td>1 B (英数)</td><td><code>0xxxxxxx</code></td><td>7 bit</td></tr>
                                    <tr><td>2 B</td><td><code>110xxxxx 10xxxxxx</code></td><td>11 bit</td></tr>
                                    <tr><td class="hl-blank">［ア］ B</td><td><code>1110xxxx 10xxxxxx 10xxxxxx</code></td><td class="hl-blank">［イ］ bit</td></tr>
                                    <tr><td>4 B (絵文字)</td><td><code>11110xxx 10xxxxxx ×3</code></td><td>21 bit</td></tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <p><strong>図1</strong>の3バイトデータ <code>E5 A0 B1</code>（16進）を復号しよう。1バイト目 <code>E5</code>（2進 <code>1110 0101</code>）から取り出す下位4ビットは <span class="ls-blank-chip" id="ls-chip-2">ウ</span>、2・3バイト目 <code>A0</code>（<code>1010 0000</code>）と <code>B1</code>（<code>1011 0001</code>）から取り出す下位6ビットずつの連結は <span class="ls-blank-chip" id="ls-chip-3">エ</span> である。計16ビットを4ビットごとに16進数へ変換するとコードポイントは <span class="ls-blank-chip" id="ls-chip-4">オ</span>（文字「報」）となる。なお、半角英字2文字と漢字1文字の文字列「<code>AI報</code>」をUTF-8で保存すると合計 <span class="ls-blank-chip" id="ls-chip-5">カ</span> バイトである。</p>`,
            blanks: [
                {
                    label: 'ア', title: '先頭が 1110 で始まるUTF-8文字の合計バイト数（表1）', diagId: 'unicode',
                    opts: ['3', '2', '4', '1'], ans: 0,
                    hint: '先頭に連続する「1」の個数（1110 は1が3個）がそのままバイト数になるよ！',
                    exp: '先頭が <code>1110</code>（1が3連続）のUTF-8文字は <strong>3バイト</strong> 構成です。'
                },
                {
                    label: 'イ', title: 'UTF-8の3バイト形式でコードポイント本体に使える有効ビット総数', diagId: 'byte_calc',
                    opts: ['16', '12', '18', '24'], ans: 0,
                    hint: '1バイト目から4bit ＋ 2バイト目から6bit ＋ 3バイト目から6bit ＝ ？',
                    exp: '4 ＋ 6 ＋ 6 ＝ <strong>16ビット</strong>（4桁の16進数 U+0800〜U+FFFF を表現）です。'
                },
                {
                    label: 'ウ', title: '1バイト目 E5(16) = 1110 0101 から抽出する下位4ビット（図1）', diagId: 'unicode',
                    opts: ['0101', '1110', '1010', '0110'], ans: 0,
                    hint: '16進の 5 を4ビット2進数に直すと 4+1 = 0101 だね！',
                    exp: '<code>E5</code> の下位4ビット（5）は <strong>0101</strong> です。'
                },
                {
                    label: 'エ', title: '2バイト目 A0 と 3バイト目 B1 から抽出した下位6ビットずつの連結', diagId: 'unicode',
                    opts: ['100000 110001', '101000 101100', '000000 000001', '100001 110000'], ans: 0,
                    hint: 'A0=10100000 の先頭「10」を除くと 100000、B1=10110001 の先頭「10」を除くと 110001！',
                    exp: '各後続バイトから先頭2ビット <code>10</code> を除くと <strong>100000 110001</strong> です。'
                },
                {
                    label: 'オ', title: '連結16ビット 0101 1000 0011 0001 から復元されるUnicodeコードポイント', diagId: 'unicode',
                    opts: ['U+5831', 'U+5A31', 'U+E5A0', 'U+50B1'], ans: 0,
                    hint: '4ビットずつ16進数に：0101=5、1000=8、0011=3、0001=1！',
                    exp: '4ビットごとに16進変換すると <code>5, 8, 3, 1</code> → <strong>U+5831</strong>（漢字「報」）になります！'
                },
                {
                    label: 'カ', title: '文字列「AI報」（半角英字2文字＋漢字1文字）のUTF-8総バイト数', diagId: 'byte_calc',
                    opts: ['5', '3', '6', '9'], ans: 0,
                    hint: '半角英字は1文字1Bが2文字、漢字は1文字3Bが1文字。合計は何バイト？',
                    exp: '1B × 2 ＋ 3B × 1 ＝ <strong>5バイト</strong>（可変長UTF-8の超頻出計算）です！'
                }
            ]
        }
    ],

    // ① 脱力キャラの『盛大な勘違い答案』赤ペン添削（全3問）
    redPenCases: [
        {
            id: 'rp-garble',
            tab: '答案1：文字化けの原因',
            intro: '虚無おにぎり探偵が寝ぼけて「文字化けは通信速度が遅いせい」と報告書に書いた！間違いをタップして論破せよ！',
            student: '🍙 答案提出者：虚無おにぎり（海苔ズレ）',
            segments: [
                { text: '文字データを送信するときは文字コードを使ってエンコードするが、', isWrong: false },
                { text: '文字化けは回線が遅くてビット列が途中で遅れたときに起きる現象である！', isWrong: true },
                { text: 'HTMLでは meta charset="UTF-8" で文字コードを明示できる。', isWrong: false }
            ],
            tsukkomiPrompt: '🖍️ 文字化けの本当の犯人をビシッと指摘せよ！',
            tsukkomiOpts: [
                '文字化けはエンコードとデコードの文字コード不一致で起きるよ！',
                '文字化けはCPUのクロック周波数が低すぎるせいで起きるよ！',
                '文字化けは画像解像度を半分に落としたせいで起きる現象だよ！',
                '文字化けはASCIIコードで英大文字と小文字を混ぜると起きるよ！'
            ],
            tsukkomiAns: 0,
            exp: '文字化けの原因は<strong>エンコード（符号化）とデコード（復号）の文字コード規格の不一致</strong>です！',
            diag: { id: 'enc_dec_flip', name: 'エンコード・デコード逆転病', tip: '文字化け＝送信側と受信側の文字コード不一致！' }
        },
        {
            id: 'rp-ascii',
            tab: '答案2：ASCIIと日本語',
            intro: '虚無ナス助手が「ASCIIだけで日本語の漢字も絵文字も全部表せる」と言い張っている！間違いに赤ペンを入れろ！',
            student: '🍆 答案提出者：虚無ナス助手（コタツ待機）',
            segments: [
                { text: 'ASCIIコードは英数字や記号などを7ビット（128種類）で表す基本規格で、', isWrong: false },
                { text: 'ひらがな・漢字・絵文字もすべてASCIIコード7ビットだけで表現できる！', isWrong: true },
                { text: '現在では世界中の文字を統一的に扱えるUnicodeが広く普及している。', isWrong: false }
            ],
            tsukkomiPrompt: '🖍️ ナス助手の7ビット万能説を論破せよ！',
            tsukkomiOpts: [
                '7ビットは128種のみ！日本語や絵文字は2〜4バイトの規格が必要だよ！',
                '7ビットは128種のみ！ひらがなだけはASCIIに入り漢字だけ別規格だよ！',
                '7ビットは256種表せるので、ひらがなとカタカナまで全部入るんだよ！',
                'ASCIIは16ビット規格なので実は絵文字以外の漢字はすべて入るんだよ！'
            ],
            tsukkomiAns: 0,
            exp: 'ASCIIは7bit＝<strong>128文字のみ</strong>（英数字・記号・制御コード）！日本語や絵文字には Shift_JIS や <strong>Unicode(UTF-8)</strong> が必要です！',
            diag: { id: 'ascii_bit', name: 'ASCIIビット数＆連番ズレ病', tip: 'ASCII＝7bit(128種)のみ！多言語・絵文字はUnicode！' }
        },
        {
            id: 'rp-utf8',
            tab: '答案3：UTF-8のバイト数',
            intro: 'おにぎり探偵が「UTF-8は英数字も日本語も全部固定で1バイト」と大ウソを書いた！今すぐ添削せよ！',
            student: '🍙 答案提出者：虚無おにぎり（深夜3時）',
            segments: [
                { text: 'Unicodeの代表的な符号化方式であるUTF-8はWebの世界標準だが、', isWrong: false },
                { text: 'UTF-8は英数字も日本語も絵文字もすべて固定で1文字1バイトで表す！', isWrong: true },
                { text: 'そのためASCIIの英数字とは完全に互換性がある。', isWrong: false }
            ],
            tsukkomiPrompt: '🖍️ UTF-8の可変長バイト数を正しく訂正せよ！',
            tsukkomiOpts: [
                'UTF-8は可変長！英数字1B・日本語は主に3B・絵文字は4Bだよ！',
                'UTF-8は固定長！英数字も日本語もすべて1文字4バイトで表すよ！',
                'UTF-8は可変長！英数字2B・日本語1B・絵文字は8バイトで表すよ！',
                'UTF-8はASCIIと互換性がなく英数字も必ず3バイト以上かかるよ！'
            ],
            tsukkomiAns: 0,
            exp: '<strong>UTF-8は可変長</strong>（1〜4バイト）！ASCII英数字は1B、日本語は主に3B、絵文字は4Bで表します！',
            diag: { id: 'utf_sjis_mix', name: 'Shift_JIS・UTF-8混同病', tip: 'UTF-8＝英数1B・日本語主に3B・絵文字4Bの可変長！' }
        }
    ],

    // ⑤ 60秒スピード検定（動的ランダム生成）
    generateSpeedQ: () => {
        const pool = [
            { tag: 'ASCII基本', text: '7ビットのASCIIコードで表せる最大の文字数は？', o: ['128文字', '64文字', '256文字', '512文字'], a: 0 },
            { tag: 'ASCII連番', text: 'ASCIIで A=41(16) のとき、大文字 C の16進コードは？', o: ['43(16)', '42(16)', '44(16)', '63(16)'], a: 0 },
            { tag: 'ASCII連番', text: 'ASCIIで A=41(16) のとき、大文字 F の16進コードは？', o: ['46(16)', '45(16)', '47(16)', '48(16)'], a: 0 },
            { tag: 'ASCII制御', text: '改行(0A)や復帰(0D)など画面に表示されない命令コードを何という？', o: ['制御コード', '文字化けコード', 'カラーコード', 'パリティビット'], a: 0 },
            { tag: '規格識別', text: '世界中の文字と絵文字を統一的に扱える国際文字規格は？', o: ['Unicode', 'ASCII', 'Shift_JIS', 'EUC-JP'], a: 0 },
            { tag: '規格識別', text: 'ASCIIと日本語(2バイト)を混在できるようJISを拡張した規格は？', o: ['Shift_JIS', 'ASCII', 'UTF-32', 'RGB'], a: 0 },
            { tag: 'UTF-8', text: 'UTF-8で「半角英数字1文字」を表すときのバイト数は？', o: ['1バイト', '2バイト', '3バイト', '4バイト'], a: 0 },
            { tag: 'UTF-8', text: 'UTF-8で一般的な「日本語(ひらがな・漢字)1文字」は何バイト？', o: ['3バイト', '1バイト', '2バイト', '8バイト'], a: 0 },
            { tag: '文字化け', text: '文字データを0と1のビット列に変換することを何という？', o: ['エンコード', 'デコード', '量子化', '標本化'], a: 0 },
            { tag: '文字化け', text: '0と1のビット列を元の文字へ復元することを何という？', o: ['デコード', 'エンコード', '符号化', '圧縮化'], a: 0 },
            { tag: 'HTML指定', text: 'HTMLで文字コードをUTF-8と指定する正しいタグは？', o: ['<meta charset="UTF-8">', '<link charset="UTF-8">', '<font charset="UTF-8">', '<code charset="UTF-8">'], a: 0 },
            { tag: '容量計算', text: '1文字2バイトで40字×40行（1,600文字）のテキスト容量は？', o: ['3.2 kB', '1.6 kB', '6.4 kB', '32 kB'], a: 0 },
            { tag: '容量計算', text: 'UTF-8で半角英数5文字(1B)＋日本語5文字(3B)の合計バイト数は？', o: ['20 B', '10 B', '15 B', '30 B'], a: 0 }
        ];
        const p = pool[Math.floor(Math.random() * pool.length)];
        const correct = p.o[p.a];
        const dists = p.o.filter((_, i) => i !== p.a).sort(() => Math.random() - 0.5);
        const slot = Math.floor(Math.random() * p.o.length);
        const opts = [];
        let d = 0;
        for (let i = 0; i < p.o.length; i++) opts.push(i === slot ? correct : dists[d++]);
        return { tag: p.tag, text: p.text, opts, ans: slot };
    },

    // ⑩ 先生用『教室プロジェクター投影ライブバトル』
    projectorQuestions: [
        {
            badge: '🔎 第1問 // 文字化けの真犯人',
            q: '「おはよう」が「縺翫・繧医≧」のように文字化けしてしまう根本的な原因はどれ？',
            choices: ['A. ネット回線の通信速度が遅いから', 'B. エンコードとデコードの文字コードが違うから', 'C. パソコンの画面解像度が低いから', 'D. 半角と全角を混ぜて入力したから'],
            ans: 1,
            exp: '符号化(エンコード)と復号(デコード)で異なる文字コードを使うと<strong>文字化け</strong>が発生します！'
        },
        {
            badge: '🔎 第2問 // ASCII 16進暗号解読',
            q: 'ASCIIコードで「A = 41(16)」のとき、16進コード「44 4F 47」が表す英単語はどれ？',
            choices: ['A. CAT', 'B. DOG', 'C. BAG', 'D. EGG'],
            ans: 1,
            exp: 'A=41, B=42, C=43, <strong>D=44</strong>… O=4F, <strong>G=47</strong> より正解は <strong>DOG</strong>！'
        },
        {
            badge: '🔎 第3問 // UTF-8 の可変長バイト数',
            q: 'Web標準の「UTF-8」で、半角英数字10文字(1B)＋日本語10文字(3B)を保存すると何バイトになる？',
            choices: ['A. 20バイト', 'B. 30バイト', 'C. 40バイト', 'D. 60バイト'],
            ans: 2,
            exp: 'UTF-8は可変長！ 10×1B + 10×3B ＝ <strong>40バイト</strong>！'
        },
        {
            badge: '🔎 第4問 // 教科書p.9 テキストデータ量計算',
            q: '日本語1文字を2バイトで保存するとき、40文字×40行（1ページ）のデータ量は？（1 kB = 1,000 B）',
            choices: ['A. 1.6 kB', 'B. 3.2 kB', 'C. 6.4 kB', 'D. 32 kB'],
            ans: 1,
            exp: '40 × 40 = 1,600文字 × 2バイト = 3,200バイト ＝ <strong>3.2 kB</strong>！'
        },
        {
            badge: '🔎 第5問 // HTML文字コード宣言',
            q: 'Webページの文字化けを防ぐために、HTMLの head 内に記述する正しいタグはどれ？',
            choices: ['A. <meta charset="UTF-8">', 'B. <font charset="UTF-8">', 'C. <link charset="UTF-8">', 'D. <body charset="UTF-8">'],
            ans: 0,
            exp: '<code>&lt;meta charset="UTF-8"&gt;</code> で文字コードを宣言するのがHTML5の鉄則！'
        }
    ]
});
window.detSuite = detSuite;

// ==================== 7. グローバルボタン結線 ====================
function bindClick(id, fn) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
}

bindClick('btn-to-title', () => { sound.playClick(); switchScreen('title'); });
bindClick('btn-start-lab', () => { sound.playClick(); triggerFlash(); switchScreen('lab'); });
bindClick('btn-open-mock', () => detSuite.openMock());
bindClick('btn-title-mock', () => detSuite.openMock());
bindClick('btn-clear-mock', () => detSuite.openMock());
bindClick('btn-open-hub', () => detSuite.openHub());
bindClick('btn-title-redpen', () => detSuite.openRedPen());
bindClick('btn-clear-redpen', () => detSuite.openRedPen());
bindClick('btn-title-speed', () => detSuite.openSpeed());
bindClick('btn-clear-speed', () => detSuite.openSpeed());
bindClick('btn-title-wardrobe', () => detSuite.openWardrobe());
bindClick('btn-open-memo', () => detSuite.toggleScratchpad());
bindClick('btn-open-proj', () => detSuite.openProjector());
bindClick('btn-open-guide', openGuideModal);
bindClick('btn-clear-back', () => { sound.playClick(); switchScreen('lab'); });
bindClick('btn-toggle-bgm', () => sound.toggleBgm(document.getElementById('btn-toggle-bgm')));
bindClick('btn-toggle-se', () => sound.toggleSe(document.getElementById('btn-toggle-se')));

// 初期化
detSuite.syncVisuals();
updateHud();
renderCurrentStage();
