const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const holdCanvas = document.getElementById('hold-canvas');
const holdCtx = holdCanvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');

const ROWS = 20;
const COLS = 10;
const BLOCK_SIZE = 30; // 300px 가로 / 10칸 = 30px

ctx.scale(BLOCK_SIZE, BLOCK_SIZE);
holdCtx.scale(BLOCK_SIZE, BLOCK_SIZE);
nextCtx.scale(BLOCK_SIZE, BLOCK_SIZE);

// 고양이 이모지 테트리미노 (모양당 매칭)
const CATS = {
    0: '',
    1: '😻', // I (하늘/민트)
    2: '😼', // J (파랑)
    3: '😸', // L (오렌지)
    4: '😾', // O (노랑)
    5: '🙀', // S (초록)
    6: '😽', // T (보라)
    7: '😿', // Z (빨강)
};

const COLORS = {
    1: '#a4ebf3', // I
    2: '#aaccff', // J
    3: '#ffcc99', // L
    4: '#ffee99', // O
    5: '#ccffcc', // S
    6: '#e0ccff', // T
    7: '#ffcccc', // Z
};

// 엑스 로어(테트리미노) 형태 정의
const SHAPES = [
    [],
    [[1,1,1,1]], // I-형
    [[2,0,0], [2,2,2]], // J-형
    [[0,0,3], [3,3,3]], // L-형
    [[4,4], [4,4]], // O-형
    [[0,5,5], [5,5,0]], // S-형
    [[0,6,0], [6,6,6]], // T-형
    [[7,7,0], [0,7,7]]  // Z-형
];

let board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
let score = 0;
let lines = 0;
let level = 1;
let holdBlock = null;
let canHold = true; // 블록당 한 번만 홀드 가능
let currentBlock = null;
let nextBlock = null;

let animationId;
let dropCounter = 0;
let dropInterval = 1000;
let lastTime = 0;
let isPaused = false;
let isGameOver = false;

// 블록 클래스 (종류, 위치, 형태 캡슐화)
class Block {
    constructor(type) {
        this.type = type;
        this.shape = SHAPES[type].map(row => [...row]);
        this.x = Math.floor(COLS / 2) - Math.floor(this.shape[0].length / 2);
        this.y = 0;
    }
}

// 초기화 / 시스템 시작
function init() {
    board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    score = 0;
    lines = 0;
    level = 1;
    dropInterval = 1000;
    holdBlock = null;
    canHold = true;
    isPaused = false;
    isGameOver = false;
    updateScore();
    document.getElementById('game-over').classList.add('hidden');
    
    currentBlock = new Block(getRandomType());
    nextBlock = new Block(getRandomType());
    drawHold();
    drawNext();
    
    document.getElementById('btn-pause').disabled = false;
    document.getElementById('btn-pause').textContent = '일시정지';
    document.getElementById('btn-start').blur(); // 버튼 포커스 해제 (스페이스바 연타 방지)
    
    if (animationId) cancelAnimationFrame(animationId);
    lastTime = 0;
    dropCounter = 0;
    animationId = requestAnimationFrame(update);
}

// 1~7 중 랜덤 블록 타입 반환
function getRandomType() {
    return Math.floor(Math.random() * 7) + 1;
}

// 특정 Context에 블록을 렌더링 (Ghost 모드 지원)
function drawBlock(ctxToDraw, shape, offsetX, offsetY, scale = 1, isGhost = false) {
    shape.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value > 0) {
                // 블록 배경
                ctxToDraw.fillStyle = isGhost ? 'rgba(0,0,0,0.1)' : COLORS[value];
                ctxToDraw.fillRect(offsetX + x * scale, offsetY + y * scale, scale, scale);
                // 테두리
                ctxToDraw.strokeStyle = isGhost ? 'rgba(0,0,0,0.15)' : 'rgba(0,0,0,0.2)';
                ctxToDraw.lineWidth = 0.05 * scale;
                ctxToDraw.strokeRect(offsetX + x * scale, offsetY + y * scale, scale, scale);
                
                // 고양이 이모지
                if (!isGhost) {
                    ctxToDraw.font = `${0.75 * scale}px Arial`;
                    ctxToDraw.textAlign = 'center';
                    ctxToDraw.textBaseline = 'middle';
                    ctxToDraw.fillStyle = '#000';
                    ctxToDraw.fillText(CATS[value], offsetX + x * scale + 0.5 * scale, offsetY + y * scale + 0.55 * scale);
                }
            }
        });
    });
}

// 메인 보드 화면 그리기
function drawBoard() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // 바닥/고정된 블록
    drawBlock(ctx, board, 0, 0);

    if (currentBlock && !isGameOver) {
        // 고스트(그림자) 블록 렌더링
        let ghostY = currentBlock.y;
        while (!collide(currentBlock.shape, currentBlock.x, ghostY + 1)) {
            ghostY++;
        }
        drawBlock(ctx, currentBlock.shape, currentBlock.x, ghostY, 1, true);
        
        // 현재 블록
        drawBlock(ctx, currentBlock.shape, currentBlock.x, currentBlock.y);
    }
}

// 홀드 캔버스 그리기
function drawHold() {
    holdCtx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
    if (holdBlock) {
        const shape = SHAPES[holdBlock];
        const w = shape[0].length;
        const h = shape.length;
        const scale = 2.4 / Math.max(w, h); 
        const offsetX = (holdCanvas.width / BLOCK_SIZE - w * scale) / 2;
        const offsetY = (holdCanvas.height / BLOCK_SIZE - h * scale) / 2;
        drawBlock(holdCtx, shape, offsetX, offsetY, scale);
    }
}

// 다음 블록 캔버스 그리기
function drawNext() {
    nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
    if (nextBlock) {
        const shape = nextBlock.shape;
        const w = shape[0].length;
        const h = shape.length;
        const scale = 2.4 / Math.max(w, h);
        const offsetX = (nextCanvas.width / BLOCK_SIZE - w * scale) / 2;
        const offsetY = (nextCanvas.height / BLOCK_SIZE - h * scale) / 2;
        drawBlock(nextCtx, shape, offsetX, offsetY, scale);
    }
}

// 충돌 감지
function collide(shape, x, y) {
    for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {
            if (shape[r][c] !== 0) {
                let newX = x + c;
                let newY = y + r;
                if (newX < 0 || newX >= COLS || newY >= ROWS) {
                    return true;
                }
                if (newY >= 0 && board[newY][newX] !== 0) {
                    return true;
                }
            }
        }
    }
    return false;
}

// 현재 블록을 보드에 병합
function merge() {
    currentBlock.shape.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                if(currentBlock.y + y <= 0) { // 화면 위로 넘어갈 경우 실패
                    gameOver();
                } else if(currentBlock.y + y < ROWS) {
                    board[currentBlock.y + y][currentBlock.x + x] = value;
                }
            }
        });
    });
}

// 꽉 찬 줄 삭제 및 점수 계산
function clearLines() {
    let linesCleared = 0;
    outer: for (let r = ROWS - 1; r >= 0; r--) {
        for (let c = 0; c < COLS; c++) {
            if (board[r][c] === 0) {
                continue outer;
            }
        }
        
        // 꽉 찬 줄 지우고 앞으로 당기기
        let row = board.splice(r, 1)[0].fill(0);
        board.unshift(row);
        r++;
        linesCleared++;
    }
    
    if (linesCleared > 0) {
        lines += linesCleared;
        const baseScores = [0, 100, 300, 500, 800];
        score += baseScores[linesCleared] * level;
        level = Math.floor(lines / 10) + 1;
        // 속도 증가
        dropInterval = 1000 * Math.pow(0.85, level - 1);
        updateScore();
    }
}

function updateScore() {
    document.getElementById('score').innerText = score;
    document.getElementById('lines').innerText = lines;
    document.getElementById('level').innerText = level;
}

// 새 블록 꺼내기
function spawnNext() {
    currentBlock = nextBlock;
    nextBlock = new Block(getRandomType());
    canHold = true; // 홀드 권한 갱신
    drawNext();
    
    // 블록이 생기자마자 충돌이면 게임 오버
    if (collide(currentBlock.shape, currentBlock.x, currentBlock.y)) {
        gameOver();
    }
}

// 회전 (dir: 1 시계, -1 반시계)
function rotate(shape, dir = 1) {
    const rows = shape.length;
    const cols = shape[0].length;
    const newShape = Array.from({length: cols}, () => Array(rows).fill(0));
    
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (dir === 1) {
                newShape[c][rows - 1 - r] = shape[r][c]; // 시계방향
            } else {
                newShape[cols - 1 - c][r] = shape[r][c]; // 반시계방향
            }
        }
    }
    return newShape;
}

// 회전 전 Wall Kick 검사
function attemptRotate(dir) {
    const originalShape = currentBlock.shape;
    currentBlock.shape = rotate(originalShape, dir);
    
    // 회전 후 충돌하는 경우 (Wall Kick)
    let offset = 1;
    if (collide(currentBlock.shape, currentBlock.x, currentBlock.y)) {
        currentBlock.x += offset;
        if (collide(currentBlock.shape, currentBlock.x, currentBlock.y)) {
            currentBlock.x -= offset * 2; // 반대 방향으로 시도
            if (collide(currentBlock.shape, currentBlock.x, currentBlock.y)) {
                // 실패시 복귀
                currentBlock.x += offset;
                currentBlock.shape = originalShape;
            }
        }
    }
}

// 일반 떨어짐
function drop() {
    currentBlock.y++;
    if (collide(currentBlock.shape, currentBlock.x, currentBlock.y)) {
        currentBlock.y--;
        merge();
        if(!isGameOver) {
            clearLines();
            spawnNext();
        }
    }
    dropCounter = 0;
}

// 하드 드랍 (한번에 떨어뜨리기)
function hardDrop() {
    while (!collide(currentBlock.shape, currentBlock.x, currentBlock.y + 1)) {
        currentBlock.y++;
        score += 2; // 하드드랍 보너스 점수
    }
    updateScore();
    drop();
}

// 홀드 (보관하기)
function tryHold() {
    if (!canHold) return; // 이미 사용했으면 무시
    
    if (holdBlock === null) {
        // 비어있는 경우
        holdBlock = currentBlock.type;
        spawnNext();
    } else {
        // 이미 보관된 블록과 자리 교체
        let temp = currentBlock.type;
        currentBlock = new Block(holdBlock);
        holdBlock = temp;
        
        // 새 위치에 나왔는데 충돌할까봐 벽 검사
        let originalY = currentBlock.y;
        while(collide(currentBlock.shape, currentBlock.x, currentBlock.y)) {
            currentBlock.y--;
            if(currentBlock.y < 0) break;
        }
    }
    canHold = false;
    drawHold();
}

function gameOver() {
    isGameOver = true;
    cancelAnimationFrame(animationId);
    document.getElementById('game-over').classList.remove('hidden');
    document.getElementById('final-score').innerText = score;
    document.getElementById('btn-pause').disabled = true;
    
    // 흐리게 효과
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillRect(0, 0, COLS, ROWS);
    ctx.font = '1px Arial';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff4757';
    ctx.fillText('Game Over', COLS / 2, ROWS / 2);
}

// 게임 업데이트 루프
function update(time = 0) {
    if (isPaused || isGameOver) return;

    const deltaTime = time - lastTime;
    lastTime = time;

    dropCounter += deltaTime;
    if (dropCounter > dropInterval) {
        drop();
    }

    drawBoard();
    animationId = requestAnimationFrame(update);
}

// 일시정지, 재개
function togglePause() {
    if (isGameOver) return;
    isPaused = !isPaused;
    
    const pauseBtn = document.getElementById('btn-pause');
    if (isPaused) {
        pauseBtn.textContent = '계속하기';
        cancelAnimationFrame(animationId);
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.fillRect(0, 0, COLS, ROWS);
        ctx.font = '1px Arial';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff6b81';
        ctx.fillText('PAUSED', COLS / 2, ROWS / 2);
    } else {
        pauseBtn.textContent = '일시정지';
        lastTime = performance.now();
        update();
    }
    pauseBtn.blur();
}

// 키보드 컨트롤 처리
document.addEventListener('keydown', event => {
    if (isGameOver) return;
    
    // P: 일시정지
    if (event.key === 'p' || event.key === 'P') {
        togglePause();
        return;
    }
    
    if (isPaused) return;

    switch (event.key) {
        case 'ArrowLeft':
            currentBlock.x--;
            if (collide(currentBlock.shape, currentBlock.x, currentBlock.y)) currentBlock.x++;
            break;
        case 'ArrowRight':
            currentBlock.x++;
            if (collide(currentBlock.shape, currentBlock.x, currentBlock.y)) currentBlock.x--;
            break;
        case 'ArrowDown':
            drop();
            score += 1; // 소프트 드랍 보너스
            updateScore();
            break;
        case 'ArrowUp':
            attemptRotate(1); // 시계방향
            break;
        case 'z':
        case 'Z':
        case 'Control':
            attemptRotate(-1); // 반시계방향
            break;
        case 'x':
        case 'X':
            attemptRotate(1); // 시계방향
            break;
        case ' ': // 스페이스 (하드드랍)
            hardDrop();
            break;
        case 'c':
        case 'C':
        case 'Shift':
            tryHold();
            break;
    }
    
    // 화살표와 스페이스바의 화면 스크롤 방지
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
        event.preventDefault();
    }
    
    drawBoard();
});

// 버튼 바인딩
document.getElementById('btn-start').addEventListener('click', () => {
    init();
    document.getElementById('btn-start').textContent = '다시 시작';
});

document.getElementById('btn-restart').addEventListener('click', () => {
    init();
});

document.getElementById('btn-pause').addEventListener('click', togglePause);

// 최초 진입 시 빈 보드 그리기
drawBoard();
ctx.font = '2px Arial';
ctx.textAlign = 'center';
ctx.fillStyle = '#ffb6c1';
ctx.fillText('🐾', COLS/2, ROWS/2);
